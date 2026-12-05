import { validateWrap } from "@wrap/contracts";
import { collectCollaboration } from "../github/collaboration.js";
import { collectArchetypeSnapshot } from "../github/archetype-evidence.js";
import { GithubError } from "../github/client.js";
import { collectProjects } from "../github/projects.js";
import { collectProjectExtras } from "../github/project-extras.js";
import { discover, ProfileError } from "../github/discover.js";
import { describeArchetype } from "./catalog.js";
import { UNDEFINED_ARCHETYPE } from "./archetypes.js";
import { summarizeActivity } from "./analytics.js";
import { buildSnapshot, isComplete, RULES_VERSION, SCOPE_VERSION } from "./snapshot.js";
import { collectRecap } from "./recap.js";
import { selectStory } from "./select-story.js";
import { beforeAccount } from "./window.js";

const err = (status, code, message, extra = {}) => ({ status, body: { error: { code, message, ...extra } } });
const UNAVAILABLE = (retryAt) => err(503, "UPSTREAM_UNAVAILABLE", "GitHub isn't responding right now. Please try again shortly.", retryAt ? { retryAt } : {});
const yearBeforeAccount = (year) => ({ response: err(400, "YEAR_BEFORE_ACCOUNT",
  `This account didn't exist yet in ${year}.`, { field: "year" }) });
const dayBefore = (iso) => new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);
const label = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function serializeWrap(snapshot, window, { viewedAt, timeZone, thresholds, archetypeSnapshot = snapshot } = {}) {
  const story = window.empty
    ? { route: "quiet", defaultCardId: null, cards: [], receipts: [], scenes: [{ id: "s1", visual: "calendar", text: `${snapshot.year} has only just started. Check back tomorrow for your first day.`, receiptIds: [] }] }
    : selectStory(snapshot, viewedAt);
  const asOf = dayBefore(window.end);
  const complete = isComplete(snapshot);
  const activity = summarizeActivity(snapshot, timeZone);
  return {
    username: snapshot.profile.login, year: snapshot.year, asOf,
    coverage: complete
      ? { state: "complete", label: `Public activity through ${label(`${asOf}T00:00:00Z`)} (UTC)` }
      : { state: "partial", label: "Some public activity could not be fully checked" },
    route: story.route, scenes: story.scenes,
    activity,
    archetypes: describeArchetype(archetypeSnapshot, archetypeSnapshot === snapshot ? activity : summarizeActivity(archetypeSnapshot, timeZone), { timeZone, thresholds }),
    cards: story.cards.map(({ id, title, proof, receiptIds }) => ({ id, title, proof, receiptIds })),
    defaultCardId: story.defaultCardId, receipts: story.receipts,
  };
}

async function collectPublicSnapshot(session, { username, year, window, maxRepos, timeZone, extras = true }) {
  const discovery = await discover(session, { username, window });
  if (beforeAccount(window, discovery.profile.createdAt)) return null;

  const guard = (p) => p.catch((e) => {
    if (!(e instanceof GithubError) || ["auth", "rate_limited"].includes(e.kind)) throw e;
    return { failed: e.reason };
  });
  const [projects, collaboration] = await Promise.all([
    guard(collectProjects(session, { ...discovery, window, maxRepos, timeZone })),
    guard(collectCollaboration(session, { ...discovery, window })),
  ]);
  const snapshot = buildSnapshot({ year, window, collectedAt: new Date().toISOString(), discovery, projects, collaboration });
  if (extras && !window.empty) await collectProjectExtras(session, snapshot);
  return snapshot;
}

/**
 * Orchestrates storage, coalescing, collection, selection. Returns { status, body, log }.
 * A stored wrap is served while it is current; otherwise GitHub builds a new one, which replaces the stored record.
 * Whenever GitHub cannot be reached, the stored wrap is served instead of an error.
 * deps: { github, store, config, log, clock }; store is createMongoStore() or createMemoryStore().
 */
export function createWrapService({ github, store, config, log = () => {}, clock = Date.now }) {
  const inflight = new Map();
  let blockedUntil = 0; // GitHub said "rate limited": skip upstream until its retry time instead of hammering it.
  // One stored wrap per username, year, view, and time zone (timing archetypes depend on the time zone).
  const slotKey = (username, year, timeZone, recap) => [username, year, recap ? "recap" : "story", timeZone].join("|");
  const ok = (entry, extra) => ({ status: 200, body: { ...entry.wrap, releasedYears: config.releasedYears }, ...extra });
  // Why a stored wrap needs rebuilding, or null while it is current: a day has completed since its data ends
  // (finished years never change), the collection or rules changed, or it is incomplete and due a retry.
  const refreshReason = (saved, window) => saved.asOf < dayBefore(window.end) ? "new_day"
    : saved.scopeVersion !== SCOPE_VERSION || saved.rulesVersion !== RULES_VERSION ? "new_rules"
      : !saved.complete && clock() - saved.updatedAt >= (config.store?.incompleteRetryMs ?? 0) ? "incomplete" : null;

  async function collect({ username, year, window, timeZone, viewedAt, recap }) {
    const sessions = [];
    const lookup = (limits) => {
      const session = github.lookup(limits);
      sessions.push(session);
      return session;
    };
    const session = lookup();
    const stats = () => ({ requests: sessions.reduce((total, item) => total + item.stats().requests, 0) });
    const thresholds = config.archetypeThresholds;
    const inputs = { username, year, window, timeZone, maxRepos: config.github.maxRepos };
    // Archetypes come from GraphQL only (a few points); a failure leaves archetypes undefined, never the whole wrap.
    const archetypeSnapshot = () => window.empty ? null
      : collectArchetypeSnapshot(lookup(), { username, window, timeZone, maxRepos: config.github.maxRepos, maxPages: config.github.maxPages, thresholds })
        .catch((error) => {
          if (!(error instanceof GithubError)) throw error;
          return null;
        });
    if (recap) {
      const [result, snapshot] = await Promise.all([collectRecap(session, inputs), archetypeSnapshot()]);
      if (!result) return yearBeforeAccount(year);
      const { id, login, wrap } = result;
      if (snapshot) {
        const activity = summarizeActivity(snapshot, timeZone);
        const { activeDays, activeWeeks, repositories, counts, topRepos, cadence, firstCommit } = activity;
        wrap.activity = { activeDays, activeWeeks, repositories, counts, topRepos, cadence, firstCommit };
        wrap.archetypes = describeArchetype(snapshot, activity, { timeZone, thresholds });
      } else {
        wrap.archetypes = { main: UNDEFINED_ARCHETYPE };
      }
      if (!validateWrap({ ...wrap, releasedYears: [year] }).ok) throw new GithubError("bad_response");
      const reasons = wrap.summary.calendarSource === "api" ? ["calendar:public_profile_unavailable"]
        : wrap.summary.previousCalendar === null ? ["calendar:previous_year_unavailable"] : [];
      if (!window.empty && (!snapshot || !isComplete(snapshot))) reasons.push("archetypes:partial");
      return { id, login, entry: { wrap, complete: reasons.length === 0 }, stats: stats(), reasons };
    }
    const [snapshot, archetypes] = await Promise.all([collectPublicSnapshot(session, inputs), archetypeSnapshot()]);
    if (!snapshot) return yearBeforeAccount(year);
    const wrap = serializeWrap(snapshot, window, { viewedAt, timeZone, thresholds, archetypeSnapshot: archetypes ?? snapshot });
    const check = validateWrap({ ...wrap, releasedYears: [year] });
    if (!check.ok) { log({ event: "invalid_wrap", problems: check.errors.length }); return { response: err(500, "INTERNAL_ERROR", "Something went wrong building this recap.") }; }
    return { id: snapshot.profile.id, login: snapshot.profile.login, entry: { wrap, complete: isComplete(snapshot) }, stats: stats(),
      reasons: snapshot.coverage.filter((c) => c.state !== "complete").map((c) => `${c.source}:${c.reason ?? c.state}`) };
  }

  // limit(): optional upstream budget check, spent only when a lookup actually needs GitHub (not on stored wraps or coalesced waits).
  async function getWrap({ username, year, window, timeZone, viewedAt = window.end, recap = false, limit }) {
    const started = Date.now();
    const slot = slotKey(username, year, timeZone, recap);
    const saved = await store.get(slot);
    const refresh = saved && refreshReason(saved, window);
    const stored = (fallback) => {
      log({ event: "wrap", source: "store", year, ms: Date.now() - started, ...(fallback && { refresh, fallback }) });
      return ok(saved, { source: "store" });
    };
    if (saved && !refresh) return stored();

    let work = inflight.get(slot);
    const coalesced = Boolean(work);
    if (!work) {
      const blocked = Date.now() < blockedUntil;
      const gate = blocked ? null : ((await limit?.()) ?? { ok: true });
      if (blocked || !gate.ok) {
        if (saved) return stored(blocked ? "breaker" : "throttled");
        return blocked ? UNAVAILABLE(new Date(blockedUntil).toISOString())
          : err(429, "RATE_LIMITED", "Too many requests. Please try again shortly.", { retryAt: gate.retryAt });
      }
      work = collect({ username, year, window, timeZone, viewedAt, recap }).then(async (out) => {
        if (!out.response) await store.save(slot, out.entry, { userId: out.id, login: out.login, year, view: recap ? "recap" : "story", timeZone,
          scopeVersion: SCOPE_VERSION, rulesVersion: RULES_VERSION }); // 400 pre-account etc. is never stored
        return out;
      }).finally(() => inflight.delete(slot));
      inflight.set(slot, work);
    }

    try {
      const out = await work;
      if (out.response) return out.response;
      log({ event: "wrap", source: coalesced ? "coalesced" : "github", ...(refresh && { refresh }), year, ms: Date.now() - started,
        upstreamCalls: out.stats.requests, complete: out.entry.complete, reasons: out.reasons });
      return ok(out.entry, { source: coalesced ? "coalesced" : "github" });
    } catch (e) {
      if (e instanceof ProfileError) {
        return e.code === "USER_NOT_FOUND"
          ? err(404, "USER_NOT_FOUND", "We couldn't find that GitHub user.", { field: "username" })
          : err(400, "ORGANIZATION_HANDLE", "That's an organization. Enter a personal GitHub username.", { field: "username" });
      }
      if (!(e instanceof GithubError)) throw e;
      if (e.kind === "rate_limited") blockedUntil = Math.max(blockedUntil, e.retryAt ? Date.parse(e.retryAt) : Date.now() + 60_000);
      if (saved) return stored(e.kind);
      log({ event: "wrap", kind: e.kind, year, ms: Date.now() - started });
      return UNAVAILABLE(e.retryAt);
    }
  }
  return { getWrap };
}
