// Test-only launcher: the real Express app via its factory, with a fixture-backed upstream.
// :3101 allows the web origin (the app under test). :3102 allows a different origin, to prove CORS is enforced.
import { createServer } from "node:http";
import { createApp } from "../../apps/api/src/app.js";
import { CACHE_LIMITS, GITHUB_LIMITS } from "../../apps/api/src/config.js";
import { createFakeGithub } from "./fake-github.js";

const WEB = process.env.E2E_WEB_ORIGIN ?? "http://localhost:3100";
const clock = () => new Date("2026-11-28T12:00:00Z");
const fake = createFakeGithub();

function api(allowed) {
  const config = { frontendOrigins: [allowed], githubToken: "test-token", releasedYears: [2025, 2026], github: GITHUB_LIMITS, cache: CACHE_LIMITS,
    throttle: { perIpPerMinute: 10_000, globalPerMinute: 10_000 } };
  const app = createApp({ config, clock, fetch: fake.fetch, log: () => {} });
  return createServer((req, res) => {
    const m = /^\/__test\/outage\/([01])$/.exec(req.url);
    if (req.method === "POST" && m) { // test-only switch, lives in this launcher and not in the production app
      fake.state.outage = m[1] === "1";
      res.setHeader("content-type", "application/json").end(JSON.stringify({ outage: fake.state.outage }));
    } else app(req, res);
  });
}

api(WEB).listen(Number(process.env.E2E_API_PORT ?? 3101), () => console.log("e2e api ready"));
api("http://localhost:9").listen(Number(process.env.E2E_API_PORT_WRONG_ORIGIN ?? 3102));
