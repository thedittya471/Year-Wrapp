// Input validation and the recap window. UTC only, so results never depend on the host timezone.

const HANDLE = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/;

export function parseReleasedYears(raw, now = new Date()) {
  const parts = String(raw ?? "").split(",").map((s) => s.trim());
  if (!parts.length || parts.some((p) => !/^\d{4}$/.test(p))) {
    throw new Error("RELEASED_YEARS must be a comma-separated list of 4-digit years");
  }
  const years = [...new Set(parts.map(Number))].sort((a, b) => a - b);
  if (years.some((y) => y > now.getUTCFullYear())) throw new Error("RELEASED_YEARS must not include a future year");
  return years;
}

const fail = (code, field, message) => ({ error: { code, message, field } });

/** query: Express req.query. Returns { value: { username, year } } or { error } (400 body fields). */
export function parseLookup(query, releasedYears) {
  const { username: rawName, year: rawYear } = query;
  if (typeof rawName !== "string") return fail("INVALID_USERNAME", "username", "Enter one GitHub username.");
  const username = rawName.trim().replace(/^@/, "").toLowerCase();
  if (!HANDLE.test(username)) return fail("INVALID_USERNAME", "username", "That doesn't look like a GitHub username.");

  let year;
  if (rawYear === undefined) {
    year = releasedYears[releasedYears.length - 1];
  } else {
    if (typeof rawYear !== "string" || !/^\d{4}$/.test(rawYear.trim())) {
      return fail("INVALID_YEAR", "year", "Year must be a 4-digit year.");
    }
    year = Number(rawYear.trim());
    if (!releasedYears.includes(year)) return fail("YEAR_UNAVAILABLE", "year", `A ${year} recap isn't available.`);
  }
  return { value: { username, year } };
}

// Every edition covers January 1 through November 30: the wrap is final from December 1.
export const wrapCutoff = (year) => Date.UTC(year, 11, 1);

/** Half-open UTC interval [Jan 1, Dec 1). Before December 1 it ends at the start of today. */
export function computeWindow(year, now) {
  const start = Date.UTC(year, 0, 1);
  const cutoff = wrapCutoff(year);
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const end = Math.min(cutoff, today);
  return {
    start: new Date(start).toISOString(),
    end: new Date(Math.max(start, end)).toISOString(),
    current: end < cutoff,
    empty: end <= start, // January 1 of the current year: nothing has completed yet
  };
}

export const inWindow = (w, iso) => iso >= w.start && iso < w.end;

/** True when the account did not exist yet by the end of the window. */
export const beforeAccount = (w, createdAt) => !w.empty && createdAt >= w.end;
