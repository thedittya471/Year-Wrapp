import { parseReleasedYears } from "./wrap/window.js";
import { parseArchetypeThresholds } from "./wrap/archetypes.js";

// Per-lookup GitHub budget. Provisional until measured in task 2.10.
export const GITHUB_LIMITS = { maxRequests: 60, maxPages: 5, maxRepos: 32, deadlineMs: 24000, requestTimeoutMs: 8000 };

// Cache and throttle bounds. Provisional until measured in task 2.10.
export const CACHE_LIMITS = { max: 500, ttlMs: 6 * 3600_000, incompleteTtlMs: 5 * 60_000 };
export const THROTTLE_LIMITS = { perIpPerMinute: 30, globalPerMinute: 300 };

// Reads configuration leniently: nothing here throws. Bad or missing values fall back to defaults.
export function loadConfig(env = process.env, now = new Date()) {
  const portNum = env.PORT === undefined || env.PORT === "" ? 3001 : Number(env.PORT);
  const port = Number.isInteger(portNum) && portNum >= 0 && portNum <= 65535 ? portNum : 3001;

  // Comma-separated allowlist. Trailing slashes are dropped so they match the browser's Origin header.
  const frontendOrigins = (env.FRONTEND_ORIGIN ?? "").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);

  let releasedYears;
  try {
    releasedYears = parseReleasedYears(env.RELEASED_YEARS ?? "2026", now);
  } catch {
    releasedYears = [now.getUTCFullYear()];
  }

  const githubToken = env.GITHUB_TOKEN ?? "";
  let archetypeThresholds;
  try {
    archetypeThresholds = parseArchetypeThresholds(env.ARCHETYPE_THRESHOLDS);
  } catch {
    archetypeThresholds = parseArchetypeThresholds(undefined);
  }

  return { port, trustProxy: env.TRUST_PROXY === "1" ? 1 : false, frontendOrigins, githubToken, releasedYears, archetypeThresholds,
    github: GITHUB_LIMITS, cache: CACHE_LIMITS, throttle: THROTTLE_LIMITS };
}
