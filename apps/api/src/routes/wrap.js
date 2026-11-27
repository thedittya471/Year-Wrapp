import { Router } from "express";
import { computeWindow, parseLookup } from "../wrap/window.js";

const send = (res, status, error) => res.status(status).json({ error });

export function wrapRouter({ config, clock = () => new Date(), getWrap }) {
  const router = Router();
  router.get("/api/wrap", async (req, res) => {
    const parsed = parseLookup(req.query, config.releasedYears);
    if (parsed.error) return send(res, 400, parsed.error);
    if (!getWrap) return send(res, 503, { code: "UPSTREAM_UNAVAILABLE", message: "Lookups are not available right now." });
    const { username, year } = parsed.value;
    const window = computeWindow(year, clock());
    res.json(await getWrap({ username, year, window, releasedYears: config.releasedYears }));
  });
  return router;
}
