// Test-only launcher: the real Express app via its factory, with a fixture-backed upstream.
// :3101 allows the web origin (the app under test). :3102 allows a different origin, to prove CORS is enforced.
import { createServer } from "node:http";
import { createApp } from "../../apps/api/src/app.js";
import { CACHE_LIMITS, GITHUB_LIMITS } from "../../apps/api/src/config.js";
import { parseLookup } from "../../apps/api/src/wrap/window.js";
import { createFakeGithub, demoDateFor } from "./fake-github.js";

const WEB = process.env.E2E_WEB_ORIGIN ?? "http://localhost:3100";
const fake = createFakeGithub();
const demoMode = process.env.WRAP_DEMO_MODE === "1";
const demoHandles = new Set([
  "meera-builds", "sept-builder", "sept-upstream", "october-first-pr",
  "great-october", "roast-october", "dry-october", "october-builder",
  "first-pr", "one-upstream", "closed-pr", "december-closer", "january-empty", "december-empty",
  "quiet-dev", "one-commit", "last-save", "week-by-week", "one-frame", "comeback",
  "starter-readme", "side-quests", "release-ready", "issue-scout", "review-buddy", "lights-on",
  "partial-dev", "ghost-dev", "spider-return",
]);

function api(allowed) {
  const config = { frontendOrigins: [allowed], githubToken: "test-token", releasedYears: [2025, 2026], github: GITHUB_LIMITS, cache: CACHE_LIMITS,
    throttle: { perIpPerMinute: 10_000, globalPerMinute: 10_000 } };
  const apps = new Map();
  return createServer((req, res) => {
    const m = /^\/__test\/outage\/([01])$/.exec(req.url);
    if (req.method === "POST" && m) { // test-only switch, lives in this launcher and not in the production app
      fake.state.outage = m[1] === "1";
      res.setHeader("content-type", "application/json").end(JSON.stringify({ outage: fake.state.outage }));
    } else {
      const { pathname, searchParams } = new URL(req.url, "http://localhost");
      const [name, ...extraNames] = searchParams.getAll("username");
      const username = parseLookup({ username: name }, config.releasedYears).value?.username;
      if (demoMode && /^(GET|HEAD)$/.test(req.method) && /^\/api\/wrap\/?$/i.test(pathname) &&
          username && !extraNames.length && !demoHandles.has(username)) {
        if (req.headers.origin === allowed) res.setHeader("Access-Control-Allow-Origin", allowed);
        res.writeHead(404, { "Content-Type": "application/json", "Cache-Control": "no-store", Vary: "Origin" });
        return res.end(JSON.stringify({ error: { code: "USER_NOT_FOUND", field: "username",
          message: "Try meera-builds here, or use the live app at localhost:3000 for real GitHub activity." } }));
      }
      const date = process.env.DEMO_WRAP_DATE ?? demoDateFor(username);
      if (!apps.has(date)) apps.set(date, createApp({
        config, clock: () => new Date(date), fetch: createFakeGithub(fake.state, date).fetch, log: () => {},
      }));
      apps.get(date)(req, res);
    }
  });
}

api(WEB).listen(Number(process.env.E2E_API_PORT ?? 3101), () => console.log("e2e api ready"));
api("http://localhost:9").listen(Number(process.env.E2E_API_PORT_WRONG_ORIGIN ?? 3102));
