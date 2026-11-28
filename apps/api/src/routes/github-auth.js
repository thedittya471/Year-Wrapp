import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { createLimiter } from "../wrap/cache.js";

const random = () => randomBytes(32).toString("base64url");
const SESSION = "wrap_session";
const FLOW = "wrap_oauth";
const FLOW_MS = 300_000;
const SESSION_MS = 3_600_000;

function cookie(req, name) {
  return req.headers.cookie?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

export function githubAuth({ config, clock, fetch = globalThis.fetch }) {
  const router = Router();
  const flows = new Map();
  const sessions = new Map();
  const limits = createLimiter({ limit: 100, maxKeys: 1, clock });
  const options = { httpOnly: true, sameSite: "lax", secure: config.secure, path: "/api" };
  function read(store, id) {
    const value = store.get(id);
    if (value?.expiresAt > clock()) return value;
    store.delete(id);
  }
  function write(store, id, value) {
    for (const [key, item] of store) if (item.expiresAt <= clock()) store.delete(key);
    if (store.size >= 500) store.delete(store.keys().next().value);
    store.set(id, value);
  }
  const session = (req) => read(sessions, cookie(req, SESSION));
  const clear = (req, res) => {
    sessions.delete(cookie(req, SESSION));
    res.clearCookie(SESSION, options);
  };
  const returnToWeb = (res, status) => {
    const url = new URL(config.frontendOrigin);
    if (status) url.searchParams.set("github", status);
    return res.redirect(303, url.toString());
  };

  async function request(url, init = {}) {
    const response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("GitHub authorization failed");
    return response.json();
  }

  router.use((req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    next();
  });

  router.get("/start", (req, res) => {
    if (!limits.hit("authorization").ok) return res.sendStatus(429);
    const verifier = random();
    const state = random();
    const id = random();
    flows.delete(cookie(req, FLOW));
    write(flows, id, { state, verifier, expiresAt: clock() + FLOW_MS });
    res.cookie(FLOW, id, { ...options, maxAge: FLOW_MS });
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: config.clientId, redirect_uri: config.callbackUrl, state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
    });
    return res.redirect(303, url.toString());
  });

  router.get("/callback", async (req, res) => {
    const id = cookie(req, FLOW);
    const flow = read(flows, id);
    if (!flow || flow.state !== req.query.state) return returnToWeb(res, "invalid");
    flows.delete(id);
    res.clearCookie(FLOW, options);
    if (req.query.error || typeof req.query.code !== "string" || !req.query.code || req.query.code.length > 512) return returnToWeb(res, "cancelled");
    try {
      const body = await request("https://github.com/login/oauth/access_token", {
        method: "POST", headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret,
          redirect_uri: config.callbackUrl, code: req.query.code, code_verifier: flow.verifier }),
      });
      if (typeof body.access_token !== "string" || !body.access_token) throw new Error();
      const user = await request("https://api.github.com/user", { headers: { accept: "application/vnd.github+json", authorization: `Bearer ${body.access_token}` } });
      if (typeof user.node_id !== "string" || typeof user.login !== "string" || !Number.isFinite(Date.parse(user.created_at))) throw new Error();
      const maxAge = Math.min(SESSION_MS, Number.isFinite(body.expires_in) ? 1000 * body.expires_in : SESSION_MS);
      if (maxAge <= 0) throw new Error();
      const sessionId = random();
      sessions.delete(cookie(req, SESSION));
      write(sessions, sessionId, {
        token: body.access_token, expiresAt: clock() + maxAge,
        profile: { id: user.node_id, login: user.login, createdAt: user.created_at },
      });
      res.cookie(SESSION, sessionId, { ...options, maxAge });
      return returnToWeb(res, "connected");
    } catch {
      return returnToWeb(res, "failed");
    }
  });

  router.get("/session", (req, res) => {
    const current = session(req);
    res.json(current ? {
      enabled: true, username: current.profile.login, expiresAt: current.expiresAt, installUrl: `https://github.com/apps/${config.slug}/installations/new`,
    } : { enabled: true, username: null });
  });

  router.post("/disconnect", (req, res) => {
    if (req.get("origin") !== config.frontendOrigin) return res.sendStatus(403);
    clear(req, res);
    return res.sendStatus(204);
  });
  return { router, session, clear };
}
