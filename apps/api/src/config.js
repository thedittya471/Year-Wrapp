import { parseReleasedYears } from "./wrap/window.js";
import { parseArchetypeThresholds } from "./wrap/archetypes.js";

// Per-lookup GitHub budget. Provisional until measured in task 2.10.
export const GITHUB_LIMITS = { maxRequests: 60, maxPages: 5, maxRepos: 32, deadlineMs: 24000, requestTimeoutMs: 8000 };
export const ARCHETYPE_LOOKUP_LIMITS = { maxRequests: 180, deadlineMs: 8000 };

// Cache and throttle bounds. Provisional until measured in task 2.10.
export const CACHE_LIMITS = { max: 500, ttlMs: 6 * 3600_000, incompleteTtlMs: 5 * 60_000 };
export const THROTTLE_LIMITS = { perIpPerMinute: 30, globalPerMinute: 300 };

// Reads and validates configuration. Error messages name the setting, never its value.
export function loadConfig(env = process.env, now = new Date()) {
  const problems = [];
  const port = env.PORT === undefined || env.PORT === "" ? 3001 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) problems.push("PORT must be an integer from 0 to 65535");

  // Comma-separated allowlist: the deployed frontend, plus the local dev origin in development.
  const frontendOrigins = (env.FRONTEND_ORIGIN ?? "").split(",").map((o) => o.trim());
  const validOrigin = (o) => { try { return new URL(o).origin !== "null" && new URL(o).origin === o; } catch { return false; } };
  if (!frontendOrigins.length || !frontendOrigins.every(validOrigin)) {
    problems.push("FRONTEND_ORIGIN must be an origin such as http://localhost:3000 (comma-separate several)");
  }

  let releasedYears;
  try {
    releasedYears = parseReleasedYears(env.RELEASED_YEARS ?? "2026", now);
  } catch (err) {
    problems.push(err.message);
  }

  const githubToken = env.GITHUB_TOKEN;
  if (!githubToken) problems.push("GITHUB_TOKEN is required");
  let archetypeThresholds;
  try {
    archetypeThresholds = parseArchetypeThresholds(env.ARCHETYPE_THRESHOLDS);
  } catch {
    problems.push("ARCHETYPE_THRESHOLDS must be a JSON object with valid archetype threshold overrides");
  }

  if (problems.length) throw new Error(`Invalid configuration: ${problems.join("; ")}`);
  return { port, trustProxy: env.TRUST_PROXY === "1" ? 1 : false, frontendOrigins, githubToken, releasedYears, archetypeThresholds,
    github: GITHUB_LIMITS, cache: CACHE_LIMITS, throttle: THROTTLE_LIMITS };
}
