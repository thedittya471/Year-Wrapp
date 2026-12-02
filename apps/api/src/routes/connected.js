import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { validateWrap } from "@wrap/contracts";
import { GITHUB_CONNECTED_LIMITS } from "../config.js";
import { createGithubClient, GithubError } from "../github/client.js";
import { collectConnectedWrap } from "../wrap/connected.js";
import { computeWindow, parseLookup } from "../wrap/window.js";

const random = () => randomBytes(32).toString("base64url");
const MINUTE = 60_000;
const SCOPES = ["repo", "read:org"];

function seal(data, key, purpose) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(purpose));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function read(req, name, key, now) {
  const value = req.get("cookie")?.split(/;\s*/).find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!value || !/^[A-Za-z0-9_-]{38,3800}$/.test(value)) return null;
  try {
    const bytes = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]));
    return data.expiresAt > now ? data : null;
  } catch {
    return null;
  }
}

export function connectedRouter({ config, clock, fetch = globalThis.fetch, limiters }) {
  const router = Router();
  const github = config.githubOAuth;
  const prefix = github.secure ? "__Host-" : "";
  const pendingName = `${prefix}wrap_oauth_pending`;
  const sessionName = `${prefix}wrap_oauth_session`;
  const previousSessionName = `${prefix}wrap_oauth_calendar_session`;
  const cookie = { httpOnly: true, secure: github.secure, sameSite: "lax", path: "/" };
  const now = () => clock().getTime();
  const session = (req) => read(req, sessionName, github.key, now()) ?? read(req, previousSessionName, github.key, now());
  function clearSession(res) {
    res.clearCookie(sessionName, cookie);
    res.clearCookie(previousSessionName, cookie);
  }
  const client = (token, signal) => createGithubClient({
    token, fetch, clock: now, signal, fullScan: Boolean(signal),
    limits: signal ? { ...config.github, ...GITHUB_CONNECTED_LIMITS } : config.github,
  }).lookup();
  const home = (result) => new URL(`/?github=${result}`, config.frontendOrigins[0]).href;
  const error = (res, status, code, message) => res.status(status).json({ error: { code, message } });

  router.use(["/api/github", "/api/me"], (_req, res, next) => {
    res.set({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" });
    next();
  });
  function throttle(req, res, next) {
    for (const [name, key] of [["perIp", req.ip], ["global", "*"]]) {
      const hit = limiters[name].hit(key);
      if (!hit.ok) {
        res.set("Retry-After", String(Math.max(1, Math.ceil((Date.parse(hit.retryAt) - now()) / 1000))));
        return error(res, 429, "RATE_LIMITED", "Too many requests. Please try again shortly.");
      }
    }
    next();
  }

  router.get("/api/github/session", (req, res) => {
    const user = session(req);
    res.json({ username: user?.login ?? null, releasedYears: config.releasedYears });
  });

  router.get("/api/github/connect", throttle, (req, res) => {
    const state = random();
    const verifier = random();
    const maxAge = 10 * MINUTE;
    res.cookie(pendingName, seal({ state, verifier, expiresAt: now() + maxAge }, github.key, pendingName), { ...cookie, maxAge });
    const authorize = new URL("https://github.com/login/oauth/authorize");
    authorize.search = new URLSearchParams({
      client_id: github.clientId, redirect_uri: github.callbackUrl, state, scope: SCOPES.join(" "),
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
    });
    res.redirect(authorize.href);
  });

  router.get("/api/github/callback", throttle, async (req, res) => {
    const pending = read(req, pendingName, github.key, now());
    res.clearCookie(pendingName, cookie);
    const { state, code } = req.query;
    if (!pending || state !== pending.state || typeof code !== "string" || !code || code.length > 512) return res.redirect(home("error"));
    try {
      const response = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(config.github.requestTimeoutMs),
        headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: github.clientId, client_secret: github.clientSecret,
          code, code_verifier: pending.verifier, redirect_uri: github.callbackUrl }),
      });
      if (!response.ok) return res.redirect(home("error"));
      const { access_token: token, expires_in: expires, scope } = await response.json();
      if (typeof token !== "string" || !token || token.length > 1024) return res.redirect(home("error"));
      const granted = typeof scope === "string" ? scope.split(/[,\s]+/) : [];
      if (!SCOPES.every((required) => granted.includes(required))) return res.redirect(home("permissions"));
      const user = await client(token).rest("/user");
      if (typeof user.node_id !== "string" || !parseLookup({ username: user.login }, config.releasedYears).value) return res.redirect(home("error"));
      const maxAge = Math.min(Number.isFinite(expires) ? expires * 1000 : 60 * MINUTE, 8 * 60 * MINUTE);
      if (maxAge <= 0) return res.redirect(home("error"));
      res.clearCookie(previousSessionName, cookie);
      res.cookie(sessionName, seal({ token, id: user.node_id, login: user.login, expiresAt: now() + maxAge }, github.key, sessionName),
        { ...cookie, maxAge });
      return res.redirect(home("connected"));
    } catch {
      return res.redirect(home("error"));
    }
  });

  router.post("/api/github/disconnect", (req, res) => {
    if (!config.frontendOrigins.includes(req.get("origin"))) return res.sendStatus(403);
    clearSession(res);
    res.sendStatus(204);
  });

  router.get("/api/me/wrap", throttle, async (req, res) => {
    const signedIn = session(req);
    if (!signedIn) return error(res, 401, "GITHUB_CONNECT_REQUIRED", "Connect GitHub to see your activity.");
    const parsed = parseLookup({ username: signedIn.login, year: req.query.year }, config.releasedYears);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const { year } = parsed.value;
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const userSession = client(signedIn.token, controller.signal);
      const user = await userSession.rest("/user");
      if (user.node_id !== signedIn.id) {
        clearSession(res);
        return error(res, 401, "GITHUB_CONNECT_REQUIRED", "Reconnect your GitHub account.");
      }
      const date = clock();
      const out = await collectConnectedWrap({
        userSession, publicSession: client(config.githubToken, controller.signal), user, year, window: computeWindow(year, date), viewedAt: date.toISOString(),
        maxRepos: GITHUB_CONNECTED_LIMITS.maxRepos, releasedYears: config.releasedYears,
      });
      if (!out) return error(res, 400, "YEAR_BEFORE_ACCOUNT", "Your GitHub account did not exist that year.");
      if (!validateWrap(out.wrap).ok || (out.shareWrap && !validateWrap(out.shareWrap).ok)) {
        return error(res, 500, "INTERNAL_ERROR", "Something went wrong building this recap.");
      }
      return res.json(out);
    } catch (err) {
      if (controller.signal.aborted) return;
      controller.abort();
      if (!(err instanceof GithubError)) throw err;
      if (err.kind === "auth") {
        clearSession(res);
        return error(res, 401, "GITHUB_CONNECT_REQUIRED", "Your GitHub session expired. Reconnect to continue.");
      }
      if (err.retryAt) res.set("Retry-After", String(Math.max(1, Math.ceil((Date.parse(err.retryAt) - now()) / 1000))));
      return res.status(503).json({ error: {
        code: "UPSTREAM_UNAVAILABLE",
        message: err.kind === "budget"
          ? "GitHub activity collection ran out of time or reached a collection limit. Try again shortly."
          : "Wrapped couldn’t finish collecting GitHub activity. Try again shortly.",
        ...(err.retryAt && { retryAt: err.retryAt }),
      } });
    }
  });
  return router;
}
