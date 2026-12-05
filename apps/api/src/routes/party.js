import express, { Router } from "express";
import { parseTimeZone } from "../wrap/analytics.js";
import { computeWindow, parseLookup } from "../wrap/window.js";
import { normalizePartyCode, publicPartyView, sanitizePartyName } from "../party/store.js";

const send = (res, status, error) => {
  if (error.retryAt) res.set("Retry-After", String(Math.max(1, Math.ceil((Date.parse(error.retryAt) - Date.now()) / 1000))));
  return res.status(status).json({ error });
};

async function checkLimits(limiters, keys, req, res) {
  for (const [name, key] of keys) {
    const limiter = limiters?.[name];
    if (!limiter) continue;
    const hit = await limiter.hit(key);
    if (!hit.ok) {
      send(res, 429, { code: "RATE_LIMITED", message: "Too many requests. Please try again shortly.", retryAt: hit.retryAt });
      return false;
    }
  }
  return true;
}

export function partyRouter({ config, clock, getWrap, limiters, store }) {
  const router = Router();
  const lookupKeys = (req) => [["perIp", req.ip]]; // the global GitHub budget is spent inside getWrap, only on cache misses
  const trafficKeys = (req) => [["partyPerIp", req.ip], ["partyGlobal", "*"]];
  router.use("/api/parties", express.json({ limit: "32kb" }));
  router.use("/api/parties", (err, req, res, next) => {
    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      return send(res, 400, { code: "INTERNAL_ERROR", message: "Invalid JSON body." });
    }
    return next(err);
  });

  function validateMemberInput({ username, year, tz }, res) {
    const parsed = parseLookup({ username, ...(year !== undefined && { year: String(year) }) }, config.releasedYears);
    if (parsed.error) { send(res, 400, parsed.error); return null; }
    const timeZone = parseTimeZone(tz);
    if (timeZone === false) { send(res, 400, { code: "INVALID_TIMEZONE", message: "Choose a valid time zone." }); return null; }
    return { username: parsed.value.username, year: parsed.value.year, timeZone };
  }

  async function lookupMember({ username, year, timeZone }, res) {
    const now = new Date(clock());
    const out = await getWrap({
      recap: true,
      timeZone,
      username,
      year,
      window: computeWindow(year, now),
      viewedAt: now.toISOString(),
      releasedYears: config.releasedYears,
      limit: () => limiters?.global?.hit("*") ?? { ok: true },
    });
    if (out.status !== 200) {
      send(res, out.status, out.body.error);
      return null;
    }
    return { wrap: out.body, year };
  }

  function loadParty(req, res) {
    const code = normalizePartyCode(req.params.code);
    if (!code) {
      send(res, 400, { code: "INVALID_PARTY_CODE", field: "code", message: "Enter a valid party code." });
      return null;
    }
    const party = store.get(code);
    if (!party) {
      send(res, 404, { code: "PARTY_NOT_FOUND", field: "code", message: "We couldn't find a party with that code." });
      return null;
    }
    return party;
  }

  router.post("/api/parties", async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
      const { username, partyName, year, tz } = req.body ?? {};
      const input = validateMemberInput({ username, year, tz }, res);
      if (!input) return;
      if (!(await checkLimits(limiters, lookupKeys(req), req, res))) return;
      const resolved = await lookupMember(input, res);
      if (!resolved) return;
      const cleanName = sanitizePartyName(partyName, resolved.wrap.summary.name);
      if (!cleanName) return send(res, 400, { code: "INVALID_PARTY_NAME", field: "partyName", message: "Party name must be 48 characters or fewer." });
      const created = store.create({ partyName: cleanName, year: resolved.year, wrap: resolved.wrap });
      if (!created) return send(res, 429, { code: "RATE_LIMITED", message: "Too many parties are running right now. Please try again shortly." });
      const { party, member, hostToken } = created;
      return res.status(201).json({ party: publicPartyView(party), memberId: member.id, memberToken: member.token, hostToken });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/api/parties/:code", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    return res.json({ party: publicPartyView(party) });
  });

  router.get("/api/parties/:code/events", async (req, res) => {
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const unsubscribe = store.subscribe(party, res);
    if (!unsubscribe) return send(res, 429, { code: "RATE_LIMITED", message: "Too many viewers right now. Please try again shortly." });
    req.socket?.setNoDelay?.(true);
    res.set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();
    res.write(`retry: 3000\nevent: party\ndata: ${JSON.stringify(publicPartyView(party))}\n\n`);
    const keepalive = setInterval(() => {
      try { res.write(": ping\n\n"); } catch { unsubscribe(); }
    }, 20_000);
    keepalive.unref?.();
    req.on("close", () => {
      clearInterval(keepalive);
      unsubscribe();
    });
  });

  router.post("/api/parties/:code/join", async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
      const party = loadParty(req, res);
      if (!party) return;
      const { username, tz } = req.body ?? {};
      const input = validateMemberInput({ username, year: party.year, tz }, res);
      if (!input) return;
      const precheck = store.canJoin(party, input.username);
      if (precheck.error) {
        return send(res, precheck.error.status, {
          code: precheck.error.code,
          message: precheck.error.message,
          ...(precheck.error.field && { field: precheck.error.field }),
        });
      }
      if (!(await checkLimits(limiters, lookupKeys(req), req, res))) return;
      const resolved = await lookupMember(input, res);
      if (!resolved) return;
      const out = store.join(party, resolved.wrap);
      if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message, ...(out.error.field && { field: out.error.field }) });
      return res.json({ party: publicPartyView(party), memberId: out.member.id, memberToken: out.member.token });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/api/parties/:code/start", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const out = store.start(party, req.body?.hostToken);
    if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message });
    return res.json({ party: publicPartyView(party) });
  });

  router.post("/api/parties/:code/slide", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const out = store.setSlide(party, req.body?.hostToken, req.body?.slideIndex);
    if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message });
    return res.json({ party: publicPartyView(party) });
  });

  router.post("/api/parties/:code/vote", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const out = store.vote(party, req.body?.memberToken, req.body?.slideId, req.body?.targetUsername);
    if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message });
    return res.json({ party: publicPartyView(party) });
  });

  router.post("/api/parties/:code/reveal", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const out = store.reveal(party, req.body?.hostToken, req.body?.slideId);
    if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message });
    return res.json({ party: publicPartyView(party) });
  });

  router.post("/api/parties/:code/restart", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const out = store.restart(party, req.body?.hostToken);
    if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message });
    return res.json({ party: publicPartyView(party) });
  });

  router.post("/api/parties/:code/pause", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!(await checkLimits(limiters, trafficKeys(req), req, res))) return;
    const party = loadParty(req, res);
    if (!party) return;
    const out = store.togglePause(party, req.body?.hostToken);
    if (out.error) return send(res, out.error.status, { code: out.error.code, message: out.error.message });
    return res.json({ party: publicPartyView(party) });
  });

  return router;
}
