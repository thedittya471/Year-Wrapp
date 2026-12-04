import { Router } from "express";
import { parseTimeZone } from "../wrap/analytics.js";
import { parseLookup, computeWindow } from "../wrap/window.js";
import { visitorLocation } from "../wrap/visitor-location.js";

const send = (res, status, error) => {
  if (error.retryAt) res.set("Retry-After", String(Math.max(1, Math.ceil((Date.parse(error.retryAt) - Date.now()) / 1000))));
  return res.status(status).json({ error });
};

// limiters run first, before validation or any cache or GitHub work.
export function wrapRouter({ config, clock, getWrap, limiters, profileStats, log }) {
  const router = Router();
  router.get("/api/stats", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    if (!profileStats) return res.sendStatus(204);
    try {
      const { total, today, last7Days, last30Days, locations } = await profileStats.totals();
      return res.json({ total, today, last7Days, last30Days, locations });
    } catch {
      log({ event: "profile_stats_unavailable", operation: "read" });
      return res.sendStatus(503);
    }
  });

  router.get("/api/wrap", async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try {
      for (const [name, key] of [["perIp", req.ip], ["global", "*"]]) {
        const hit = limiters[name].hit(key);
        if (!hit.ok) return send(res, 429, { code: "RATE_LIMITED", message: "Too many requests. Please try again shortly.", retryAt: hit.retryAt });
      }
      const parsed = parseLookup(req.query, config.releasedYears);
      if (parsed.error) return send(res, 400, parsed.error);
      const { username, year } = parsed.value;
      const timeZone = parseTimeZone(req.query.tz);
      if (timeZone === false) return send(res, 400, { code: "INVALID_TIMEZONE", message: "Choose a valid time zone." });
      const now = new Date(clock());
      const out = await getWrap({ recap: req.query.view === "recap", timeZone, username, year, window: computeWindow(year, now), viewedAt: now.toISOString(), releasedYears: config.releasedYears });
      if (out.status !== 200) return send(res, out.status, out.body.error);
      if (profileStats && req.method === "GET" && typeof out.accountId === "string") {
        try {
          await profileStats.record(out.accountId, out.body.username, new Date(clock()), visitorLocation(req, config.geoProvider));
        } catch {
          log({ event: "profile_stats_unavailable", operation: "record" });
        }
      }
      return res.json(out.body);
    } catch (err) {
      next(err);
    }
  });
  return router;
}
