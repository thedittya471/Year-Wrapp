import { parseReleasedYears } from "./wrap/window.js";

// Per-lookup GitHub budget. Provisional until measured in task 2.10.
export const GITHUB_LIMITS = { maxRequests: 60, maxPages: 5, maxRepos: 32, deadlineMs: 24000, requestTimeoutMs: 8000 };

// Connected scans follow all available pages within a separate request and time budget.
export const GITHUB_CONNECTED_LIMITS = { maxRequests: 600, maxPages: Infinity, maxRepos: Infinity, deadlineMs: 90_000 };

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

  const oauthSettings = ["GITHUB_OAUTH_CLIENT_ID", "GITHUB_OAUTH_CLIENT_SECRET", "GITHUB_OAUTH_CALLBACK_URL"];
  let githubOAuth;
  if (oauthSettings.some((name) => env[name])) {
    for (const name of oauthSettings) if (!env[name]) problems.push(`${name} is required for GitHub OAuth connections`);
    let callback;
    try { callback = new URL(env.GITHUB_OAUTH_CALLBACK_URL); } catch { /* reported below */ }
    if (!callback || callback.pathname !== "/api/github/callback" || callback.search || callback.hash ||
        callback.username || callback.password || (callback.protocol !== "https:" &&
        !(callback.protocol === "http:" && callback.hostname === "localhost"))) {
      problems.push("GITHUB_OAUTH_CALLBACK_URL must be the HTTPS API callback URL (HTTP is allowed on localhost)");
    }
    if (!/^[a-f0-9]{64}$/i.test(env.WRAP_SESSION_KEY ?? "")) problems.push("WRAP_SESSION_KEY must be 32 bytes encoded as hex");
    if (callback?.protocol === "https:" && !frontendOrigins.every((origin) => origin.startsWith("https://"))) {
      problems.push("FRONTEND_ORIGIN must use HTTPS with a production GitHub OAuth callback");
    }
    githubOAuth = { clientId: env.GITHUB_OAUTH_CLIENT_ID, clientSecret: env.GITHUB_OAUTH_CLIENT_SECRET,
      callbackUrl: env.GITHUB_OAUTH_CALLBACK_URL, key: Buffer.from(env.WRAP_SESSION_KEY ?? "", "hex"), secure: callback?.protocol === "https:" };
  }

  if (problems.length) throw new Error(`Invalid configuration: ${problems.join("; ")}`);
  return { port, trustProxy: env.TRUST_PROXY === "1" ? 1 : false, frontendOrigins, githubToken, githubOAuth, releasedYears, github: GITHUB_LIMITS, cache: CACHE_LIMITS, throttle: THROTTLE_LIMITS };
}
