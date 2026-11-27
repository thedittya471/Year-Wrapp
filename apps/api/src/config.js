import { parseReleasedYears } from "./wrap/window.js";

// Per-lookup GitHub budget. Provisional until measured in task 2.10.
export const GITHUB_LIMITS = { maxRequests: 60, maxPages: 5, maxRepos: 20, deadlineMs: 20000, requestTimeoutMs: 8000 };

// Reads and validates configuration. Error messages name the setting, never its value.
export function loadConfig(env = process.env, now = new Date()) {
  const problems = [];
  const port = env.PORT === undefined || env.PORT === "" ? 3001 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) problems.push("PORT must be an integer from 0 to 65535");

  let frontendOrigin;
  try {
    const u = new URL(env.FRONTEND_ORIGIN ?? "");
    if (u.origin === "null" || u.origin !== (env.FRONTEND_ORIGIN ?? "").replace(/\/$/, "")) throw new Error();
    frontendOrigin = u.origin;
  } catch {
    problems.push("FRONTEND_ORIGIN must be an origin such as http://localhost:3000");
  }

  let releasedYears;
  try {
    releasedYears = parseReleasedYears(env.RELEASED_YEARS ?? "2026", now);
  } catch (err) {
    problems.push(err.message);
  }

  const githubToken = env.GITHUB_TOKEN;
  if (!githubToken) problems.push("GITHUB_TOKEN is required");

  if (problems.length) throw new Error(`Invalid configuration: ${problems.join("; ")}`);
  return { port, frontendOrigin, githubToken, releasedYears };
}
