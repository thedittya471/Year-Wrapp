import { createGithubClient, GithubError } from "../github/client.js";
import { collectConnected } from "../github/connected.js";
import { parseTimeZone } from "../wrap/analytics.js";
import { createLimiter } from "../wrap/cache.js";
import { collectPublicSnapshot, serializeWrap } from "../wrap/service.js";
import { buildSnapshot } from "../wrap/snapshot.js";
import { selectStory } from "../wrap/select-story.js";
import { beforeAccount, computeWindow, parseLookup } from "../wrap/window.js";

export function connectedWrap({ auth, config, clock, fetch }) {
  const limit = createLimiter({ limit: 12, maxKeys: 1, clock: () => +clock() });
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    const fail = (status, code, message) => res.status(status).json({ error: { code, message } });
    if (req.get("origin") !== config.connected.frontendOrigin) return fail(403, "ORIGIN_NOT_ALLOWED", "Open the wrap from its website.");
    const current = auth.session(req);
    if (!current) return fail(401, "GITHUB_CONNECT_REQUIRED", "Connect GitHub to see your private wrap.");
    if (Object.keys(req.query).some((key) => !["year", "tz"].includes(key))) return fail(400, "INVALID_YEAR", "Choose a released year.");
    const timeZone = parseTimeZone(req.query.tz);
    if (timeZone === false) return fail(400, "INVALID_TIMEZONE", "Choose a valid time zone.");
    const parsed = parseLookup({ username: current.profile.login, year: req.query.year }, config.releasedYears);
    if (parsed.error) return res.status(400).json(parsed.error);
    const { username, year } = parsed.value;
    const window = computeWindow(year, clock());
    if (beforeAccount(window, current.profile.createdAt)) return fail(400, "YEAR_BEFORE_ACCOUNT", "Your GitHub account did not exist in this edition.");
    const budget = limit.hit("connected");
    if (!budget.ok) return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Try again shortly.", retryAt: budget.retryAt } });
    const lookup = (token) => createGithubClient({ token, limits: config.github, fetch }).lookup();
    try {
      const [connected, publicSnapshot] = await Promise.all([
        collectConnected(lookup(current.token), { profile: current.profile, window }),
        collectPublicSnapshot(lookup(config.githubToken), { username, year, window, maxRepos: config.github.maxRepos })
          .catch((error) => { if (!(error instanceof GithubError)) throw error; return null; }),
      ]);
      if (auth.session(req) !== current) return fail(401, "GITHUB_CONNECT_REQUIRED", "Connect GitHub to see your private wrap.");
      const publicEvidence = publicSnapshot?.profile.id === current.profile.id ? publicSnapshot : null;
      const snapshot = buildSnapshot({
        year, window, collectedAt: clock().toISOString(),
        discovery: {
          profile: current.profile, restricted: publicEvidence?.restricted, calendar: publicEvidence?.calendar,
          repos: [...(publicEvidence?.repos ?? []), ...connected.repos],
          coverage: [...(publicEvidence?.coverage ?? [])],
        },
        projects: {
          artifacts: [...(publicEvidence?.artifacts ?? []), ...connected.projects.artifacts],
          activities: [...(publicEvidence?.activities ?? []), ...connected.projects.activities],
          origins: [...(publicEvidence?.origins ?? []), ...connected.projects.origins], coverage: [],
        },
        collaboration: { ...connected.collaboration, coverage: [] },
      });
      snapshot.coverage.push(connected.coverage);
      // A separate public request supplies downloadable share cards.
      const story = selectStory(snapshot);
      const wrap = serializeWrap(snapshot, { ...story, cards: [], defaultCardId: null }, window, timeZone);
      wrap.coverage.label = `Public and authorized activity through ${wrap.asOf} (UTC)`;
      return res.json({ ...wrap, releasedYears: config.releasedYears, scope: "connected", authorizedRepoCount: connected.authorizedCount });
    } catch (error) {
      if (!(error instanceof GithubError)) throw error;
      if (error.kind === "auth") {
        auth.clear(req, res);
        return fail(401, "GITHUB_CONNECT_REQUIRED", "Reconnect GitHub to refresh access.");
      }
      if (error.retryAt) return res.status(503).json({ error: { code: "UPSTREAM_UNAVAILABLE", message: "GitHub is temporarily unavailable.", retryAt: error.retryAt } });
      return fail(503, "UPSTREAM_UNAVAILABLE", "GitHub is temporarily unavailable.");
    }
  };
}
