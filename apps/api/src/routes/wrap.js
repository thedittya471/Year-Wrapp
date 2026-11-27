import { Router } from "express";
import { parseLookup, computeWindow } from "../wrap/window.js";

const send = (res, status, error) => {
  if (error.retryAt) res.set("Retry-After", String(Math.max(1, Math.ceil((Date.parse(error.retryAt) - Date.now()) / 1000))));
  return res.status(status).json({ error });
};

// limiters run first, before validation or any cache or GitHub work.
export function wrapRouter({ config, clock, getWrap, limiters }) {
  const router = Router();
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
      const out = await getWrap({ username, year, window: computeWindow(year, clock()), releasedYears: config.releasedYears });
      return out.status === 200 ? res.json(out.body) : send(res, out.status, out.body.error);
    } catch (err) {
      next(err);
    }
  });
  return router;
}
