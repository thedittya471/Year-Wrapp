// Public contract for GET /api/wrap?username=<handle>[&year=<released year>].
// 200 -> Wrap (below). Any error status -> { error: { code, message, field?, retryAt? } }.
// Validators allow extra fields so a newer backend never breaks an open frontend.
// Pure ES module, no imports: works in Node and the browser.

// Known values. The validator accepts any non-empty string for route and visual so that a newer
// backend can add kinds without breaking an already-open frontend (clients fall back to plain text).
export const ROUTES = ["builder", "open-source", "quiet"];
export const VISUALS = ["calendar", "repo", "pr", "desk"];
export const COVERAGE_STATES = ["complete", "partial"];
export const ERROR_CODES = [
  "INVALID_USERNAME", // 400, field: username
  "INVALID_TIMEZONE",
  "INVALID_YEAR", // 400, field: year
  "YEAR_UNAVAILABLE", // 400, field: year
  "YEAR_BEFORE_ACCOUNT", // 400, field: year (account did not exist yet)
  "ORGANIZATION_HANDLE", // 400, field: username
  "GITHUB_CONNECT_REQUIRED", // 401 for signed-in recaps
  "USER_NOT_FOUND", // 404, field: username
  "RATE_LIMITED", // 429, retryAt when known
  "UPSTREAM_UNAVAILABLE", // 503, retryAt when known
  "INTERNAL_ERROR", // 500
  "INVALID_PARTY_CODE",
  "INVALID_PARTY_NAME",
  "PARTY_NOT_FOUND",
  "PARTY_FULL",
  "PARTY_ALREADY_STARTED",
  "ALREADY_JOINED",
  "HOST_ONLY",
  "INVALID_MEMBER",
  "INVALID_SLIDE",
  "POLL_CLOSED",
  "INVALID_TARGET",
];
export { PARTY_SLIDE_TYPES, PARTY_STATUSES, validateParty } from "./party.js";

const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.length > 0;

export function isDate(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function isDateTime(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
}

function isHttpsUrl(v) {
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

function uniqueIds(list, name, errors) {
  const ids = new Set();
  for (const item of list) {
    if (!isObj(item) || !isStr(item.id)) {
      errors.push(`${name} needs a string id`);
    } else if (ids.has(item.id)) {
      errors.push(`duplicate ${name} id: ${item.id}`);
    } else ids.add(item.id);
  }
  return ids;
}

function checkRefs(ids, label, receiptIds, errors) {
  if (!Array.isArray(ids) || !ids.every(isStr)) return errors.push(`${label} receiptIds must be strings`);
  for (const id of ids) if (!receiptIds.has(id)) errors.push(`${label} references missing receipt: ${id}`);
}

/** Returns { ok, errors }. */
export function validateWrap(w) {
  const errors = [];
  if (!isObj(w)) return { ok: false, errors: ["wrap must be an object"] };
  if (!isStr(w.username)) errors.push("username required");
  if (!Number.isInteger(w.year)) errors.push("year must be an integer");
  if (!Array.isArray(w.releasedYears) || !w.releasedYears.length || !w.releasedYears.every(Number.isInteger)) {
    errors.push("releasedYears must be a non-empty integer array");
  } else if (!w.releasedYears.includes(w.year)) errors.push("year must be in releasedYears");
  if (!isDate(w.asOf)) errors.push("asOf must be a valid YYYY-MM-DD date");
  if (!isObj(w.coverage) || !COVERAGE_STATES.includes(w.coverage.state) || !isStr(w.coverage.label)) {
    errors.push("coverage needs state (complete|partial) and label");
  }
  if (!isStr(w.route)) errors.push("route required");
  if (w.summary !== undefined) {
    const s = w.summary;
    const count = (value) => Number.isSafeInteger(value) && value >= 0;
    const counts = (values, length) => Array.isArray(values) && values.length === length && values.every(count);
    const calendar = (value) => isObj(value) && [value.contributions, value.streak].every(count) &&
      counts(value.months, 12) && counts(value.weekdays, 7) &&
      (value.activeDays === undefined || (count(value.activeDays) && value.activeDays >= value.streak && value.activeDays <= 366));
    const percent = (value) => Number.isFinite(value) && value >= 0 && value <= 100;
    if (!isObj(s) || !isStr(s.name) || !isStr(s.avatarUrl) || !isHttpsUrl(s.avatarUrl) ||
        !calendar(s) || !count(s.stars) ||
        (s.streak > 0 ? !isDate(s.streakStart) || !isDate(s.streakEnd) : s.streakStart !== null || s.streakEnd !== null) ||
        !["public", "api"].includes(s.calendarSource) || !percent(s.otherPercent) ||
        (s.previousCalendar !== undefined && (!count(s.activeDays) ||
          (s.previousCalendar !== null && (!calendar(s.previousCalendar) || !count(s.previousCalendar.activeDays))))) ||
        !Array.isArray(s.languages) || s.languages.length > 5 ||
        !s.languages.every((language) => isObj(language) && isStr(language.name) && percent(language.percent))) {
      errors.push("invalid recap summary");
    }
  }
  if (w.activity !== undefined) {
    const a = w.activity;
    const count = (value) => Number.isSafeInteger(value) && value >= 0;
    if (!isObj(a) || !count(a.activeDays) || !count(a.repositories) || !isObj(a.counts) || !Object.values(a.counts).every(count)) {
      errors.push("activity needs non-negative counts");
    } else {
      const list = (items, field) => Array.isArray(items) && items.length <= 5 && items.every((item) => isObj(item) && isStr(item.name) && count(item[field]));
      if (a.activeWeeks !== undefined && !count(a.activeWeeks)) errors.push("active weeks must be a count");
      if (a.topRepos !== undefined && !list(a.topRepos, "activeDays")) errors.push("invalid top projects");
      if (a.languages !== undefined && !list(a.languages, "repositories")) errors.push("invalid languages");
      if (a.languageCount !== undefined && (!count(a.languageCount) || a.languageCount > a.repositories ||
          (Array.isArray(a.languages) && a.languageCount < a.languages.length))) errors.push("invalid language count");
      for (const [milestone, label] of [[a.firstCommit, "first commit"], [a.firstRelease, "first release"]]) {
        if (milestone !== undefined && (!isObj(milestone) || !isDate(milestone.date) || !isStr(milestone.repo) ||
            typeof milestone.title !== "string" || !isHttpsUrl(milestone.url))) errors.push(`invalid ${label}`);
      }
      if (a.calendar !== undefined && (!isObj(a.calendar) || !count(a.calendar.contributions) ||
          (a.calendar.restrictedContributions !== undefined && !count(a.calendar.restrictedContributions)))) errors.push("invalid calendar counts");
      if (a.rhythm !== undefined && (!isObj(a.rhythm) || !isStr(a.rhythm.timeZone) ||
          !count(a.rhythm.commitDays) || !count(a.rhythm.nightDays) || a.rhythm.nightDays > a.rhythm.commitDays)) errors.push("invalid rhythm");
      const c = a.cadence;
      if (c !== undefined && (!isObj(c) ||
          !count(c.longestStreak) || c.longestStreak < 1 || c.longestStreak > a.activeDays ||
          !count(c.busiestMonth) || c.busiestMonth < 1 || c.busiestMonth > 12 ||
          !count(c.busiestMonthDays) || c.busiestMonthDays < 1 || c.busiestMonthDays > Math.min(31, a.activeDays) ||
          (c.monthlyActiveDays !== undefined && (!Array.isArray(c.monthlyActiveDays) || c.monthlyActiveDays.length !== 12 ||
            !c.monthlyActiveDays.every((days) => count(days) && days <= 31) ||
            c.monthlyActiveDays.reduce((sum, days) => sum + days, 0) !== a.activeDays ||
            c.monthlyActiveDays[c.busiestMonth - 1] !== Math.max(...c.monthlyActiveDays) ||
            c.monthlyActiveDays[c.busiestMonth - 1] !== c.busiestMonthDays)))) {
        errors.push("invalid activity cadence");
      }
    }
  }

  if (w.archetypes !== undefined) {
    const { archetypes } = w;
    const isBadge = (entry) => isObj(entry) && isStr(entry.title) && isStr(entry.proof) &&
      (entry.tagline === undefined || isStr(entry.tagline)) && (entry.description === undefined || isStr(entry.description)) &&
      (entry.confidence === undefined || (Number.isInteger(entry.confidence) && entry.confidence >= 0 && entry.confidence <= 100));
    if (!isObj(archetypes) || ["main", "bonus", "tier"].some((key) => archetypes[key] !== undefined && !isBadge(archetypes[key])) ||
        (archetypes.additional !== undefined && (!Array.isArray(archetypes.additional) ||
          archetypes.additional.length > 4 - Number(Boolean(archetypes.bonus)) - Number(Boolean(archetypes.tier)) ||
          !archetypes.additional.every(isBadge)))) {
      errors.push("invalid archetypes");
    }
  }

  const receipts = Array.isArray(w.receipts) ? w.receipts : (errors.push("receipts must be an array"), []);
  const receiptIds = uniqueIds(receipts, "receipt", errors);
  for (const r of receipts) {
    if (!isObj(r)) continue;
    if (!isStr(r.title)) errors.push(`receipt ${r.id} needs a title`);
    if (!isHttpsUrl(r.url)) errors.push(`receipt ${r.id} needs an https url`);
    if (!isDate(r.date)) errors.push(`receipt ${r.id} needs a valid date`);
  }

  const scenes = Array.isArray(w.scenes) ? w.scenes : (errors.push("scenes must be an array"), []);
  if (!scenes.length) errors.push("scenes must not be empty");
  uniqueIds(scenes, "scene", errors);
  for (const s of scenes) {
    if (!isObj(s)) continue;
    if (!isStr(s.text)) errors.push(`scene ${s.id} needs text`);
    if (s.caption !== undefined && !isStr(s.caption)) errors.push(`scene ${s.id} needs a valid caption`);
    if (s.action !== undefined && (!isObj(s.action) || !isStr(s.action.label) || !isHttpsUrl(s.action.url))) {
      errors.push(`scene ${s.id} needs an action label and https url`);
    }
    if (s.programs !== undefined && (!Array.isArray(s.programs) || s.programs.length > 4 ||
        !s.programs.every((entry) => isObj(entry) && isStr(entry.label) && isHttpsUrl(entry.url)))) {
      errors.push(`scene ${s.id} needs valid program links`);
    }
    if (s.octoberRun !== undefined) {
      const { kind, days, novemberDays } = s.octoberRun ?? {};
      if (!["invite", "dry", "great", "roast"].includes(kind) ||
          !Array.isArray(days) || (kind === "roast" || kind === "great" ? days.length < 16 : days.length !== 0) ||
          !days.every((day, i) => Number.isInteger(day) && day >= 1 && day <= 31 && (i === 0 || day > days[i - 1])) ||
          (kind === "roast" && (!Number.isInteger(novemberDays) || novemberDays < 14 || novemberDays > 30))) {
        errors.push(`scene ${s.id} needs a valid October story`);
      }
    }
    if (!isStr(s.visual)) errors.push(`scene ${s.id} needs a visual`);
    checkRefs(s.receiptIds, `scene ${s.id}`, receiptIds, errors);
  }

  const cards = Array.isArray(w.cards) ? w.cards : (errors.push("cards must be an array"), []);
  const cardIds = uniqueIds(cards, "card", errors);
  for (const c of cards) {
    if (!isObj(c)) continue;
    if (!isStr(c.title) || !isStr(c.proof)) errors.push(`card ${c.id} needs title and proof`);
    checkRefs(c.receiptIds, `card ${c.id}`, receiptIds, errors);
  }
  if (cards.length === 0) {
    if (w.defaultCardId !== null) errors.push("defaultCardId must be null when there are no cards");
  } else if (!cardIds.has(w.defaultCardId)) errors.push("defaultCardId must name an existing card");

  return { ok: errors.length === 0, errors };
}

/** Returns { ok, errors }. */
export function validateError(e) {
  const errors = [];
  const err = isObj(e) ? e.error : null;
  if (!isObj(err)) return { ok: false, errors: ["body must be { error: {...} }"] };
  if (!ERROR_CODES.includes(err.code)) errors.push("unknown error code");
  if (!isStr(err.message)) errors.push("message required");
  if (err.field !== undefined && !["username", "year", "code", "partyName"].includes(err.field)) errors.push("field must be username, year, code, or partyName");
  if (err.retryAt !== undefined && !isDateTime(err.retryAt)) errors.push("retryAt must be an ISO date-time");
  return { ok: errors.length === 0, errors };
}
