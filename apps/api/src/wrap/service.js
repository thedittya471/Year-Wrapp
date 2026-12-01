import { validateWrap } from "@wrap/contracts";
import { collectCollaboration } from "../github/collaboration.js";
import { GithubError } from "../github/client.js";
import { collectProjects } from "../github/projects.js";
import { collectProjectExtras } from "../github/project-extras.js";
import { discover, ProfileError } from "../github/discover.js";
import { describeArchetype } from "./catalog.js";
import { summarizeActivity } from "./analytics.js";
import { buildSnapshot, isComplete, RULES_VERSION, SCOPE_VERSION } from "./snapshot.js";
import { selectStory } from "./select-story.js";
import { beforeAccount } from "./window.js";

const err = (status, code, message, extra = {}) => ({ status, body: { error: { code, message, ...extra } } });
const UNAVAILABLE = (retryAt) => err(503, "UPSTREAM_UNAVAILABLE", "GitHub isn't responding right now. Please try again shortly.", retryAt ? { retryAt } : {});
const dayBefore = (iso) => new Date(Date.parse(iso) - 86_400_000).toISOString().slice(0, 10);
const label = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// Public wrap without releasedYears (added per response so it always reflects current configuration).
function serializeWrap(snapshot, story, window, timeZone) {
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
    archetypes: describeArchetype(snapshot, activity),
    cards: story.cards.map(({ id, title, proof, receiptIds }) => ({ id, title, proof, receiptIds })),
    defaultCardId: story.defaultCardId, receipts: story.receipts,
  };
}

/**
 * Orchestrates cache, coalescing, collection, selection. Returns { status, body, log }.
 * deps: { github, cache, config, log }
 */
export function createWrapService({ github, cache, config, log = () => {} }) {
  const inflight = new Map();
  const entryKey = (id, year, window, timeZone, viewingMonth) => [id, year, timeZone, window.end.slice(0, 10), viewingMonth, SCOPE_VERSION, RULES_VERSION].join("|");
  const ok = (entry, extra) => ({ status: 200, body: { ...entry.wrap, releasedYears: config.releasedYears }, ...extra });

  async function collect({ username, year, window, timeZone, viewedAt }) {
    const session = github.lookup();
    const discovery = await discover(session, { username, window });
    if (beforeAccount(window, discovery.profile.createdAt)) {
      return { response: err(400, "YEAR_BEFORE_ACCOUNT", `This account didn't exist yet in ${year}.`, { field: "year" }) };
    }
    const guard = (p) => p.catch((e) => {
      if (!(e instanceof GithubError) || ["auth", "rate_limited"].includes(e.kind)) throw e; // shared failure: not an empty year
      return { failed: e.reason };
    });
    const input = { profile: discovery.profile, repos: discovery.repos, candidates: discovery.candidates, ownedRepoIds: discovery.ownedRepoIds, window, maxRepos: config.github.maxRepos };
    const [projects, collaboration] = await Promise.all([
      guard(collectProjects(session, input)),
      guard(collectCollaboration(session, { profile: discovery.profile, window, repos: discovery.repos })),
    ]);
    const snapshot = buildSnapshot({ year, window, collectedAt: new Date().toISOString(), discovery, projects, collaboration });
    if (!window.empty) await collectProjectExtras(session, snapshot);
    const story = window.empty
      ? { route: "quiet", defaultCardId: null, cards: [], receipts: [], scenes: [{ id: "s1", visual: "calendar", text: `${year} has only just started. Check back tomorrow for your first day.`, receiptIds: [] }] }
      : selectStory(snapshot, viewedAt);
    const wrap = serializeWrap(snapshot, story, window, timeZone);
    const check = validateWrap({ ...wrap, releasedYears: [year] });
    if (!check.ok) { log({ event: "invalid_wrap", problems: check.errors.length }); return { response: err(500, "INTERNAL_ERROR", "Something went wrong building this recap.") }; }
    return { id: snapshot.profile.id, login: snapshot.profile.login, entry: { wrap, complete: isComplete(snapshot) }, stats: session.stats(),
      reasons: snapshot.coverage.filter((c) => c.state !== "complete").map((c) => `${c.source}:${c.reason ?? c.state}`) };
  }

  async function getWrap({ username, year, window, timeZone, viewedAt = window.end }) {
    const started = Date.now();
    const viewingMonth = viewedAt.slice(0, 7);
    const aliasId = cache.userId(username);
    const hit = aliasId && cache.get(entryKey(aliasId, year, window, timeZone, viewingMonth));
    if (hit && !hit.stale) { log({ event: "wrap", cache: "hit", year, ms: Date.now() - started }); return ok(hit.value, { cache: "hit" }); }

    const key = entryKey(username, year, window, timeZone, viewingMonth);
    let work = inflight.get(key);
    const coalesced = Boolean(work);
    if (!work) {
      work = collect({ username, year, window, timeZone, viewedAt }).finally(() => inflight.delete(key));
      inflight.set(key, work);
    }

    const staleId = cache.userId(username, { allowStale: true });
    const stale = staleId ? cache.get(entryKey(staleId, year, window, timeZone, viewingMonth)) : null;
    try {
      const out = await work;
      if (out.response) return out.response; // 400 pre-account etc.: never cached
      const k = entryKey(out.id, year, window, timeZone, viewingMonth);
      const existing = cache.get(k);
      cache.setUserId(username, out.id, config.cache.ttlMs);
      cache.setUserId(out.login.toLowerCase(), out.id, config.cache.ttlMs);
      let entry = out.entry;
      if (!entry.complete && existing?.value.complete) entry = existing.value; // an incomplete refresh never replaces a complete entry
      else cache.set(k, entry, entry.complete ? config.cache.ttlMs : config.cache.incompleteTtlMs);
      log({ event: "wrap", cache: coalesced ? "coalesced" : "miss", year, ms: Date.now() - started, upstreamCalls: out.stats.requests, complete: entry.complete, reasons: out.reasons });
      return ok({ wrap: entry.wrap }, { cache: coalesced ? "coalesced" : "miss" });
    } catch (e) {
      let response;
      if (e instanceof ProfileError) {
        response = e.code === "USER_NOT_FOUND"
          ? err(404, "USER_NOT_FOUND", "We couldn't find that GitHub user.", { field: "username" })
          : err(400, "ORGANIZATION_HANDLE", "That's an organization. Enter a personal GitHub username.", { field: "username" });
      } else if (e instanceof GithubError) {
        if (stale) { log({ event: "wrap", cache: "stale", kind: e.kind, year }); return ok({ wrap: stale.value.wrap }, { cache: "stale" }); }
        response = UNAVAILABLE(e.retryAt);
        log({ event: "wrap", kind: e.kind, year, ms: Date.now() - started });
      } else throw e;
      return response;
    }
  }
  return { getWrap };
}
