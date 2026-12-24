import type { RequestHandler } from "express";

/**
 * The movement upload kill switch, as middleware.
 *
 * An admin can pause new run uploads (the `movement_uploads_paused` flag).
 * The flag is read at most once every `cacheMs`. If it cannot be read, the
 * switch's state is unknown, and an unknown safety control is treated as
 * engaged: uploads are refused with 503 until a read succeeds. That costs the
 * player nothing: the phone keeps the run, marks it waiting and retries later,
 * and an upload would need the same database a failed flag read just could
 * not reach. Before this, a failed read kept the last answer, which starts as
 * "not paused", so a pause could be missed for as long as reads failed.
 *
 * Only POST is gated. Reading one's own history stays available.
 */
export function createMovementPauseGate(
  readPaused: () => Promise<boolean>,
  opts: { now?: () => number; cacheMs?: number } = {},
): RequestHandler {
  const now = opts.now ?? Date.now;
  const cacheMs = opts.cacheMs ?? 5_000;
  let cache: { state: "paused" | "open" | "unknown"; at: number } | null = null;

  const current = async (): Promise<"paused" | "open" | "unknown"> => {
    if (cache && now() - cache.at < cacheMs) return cache.state;
    let state: "paused" | "open" | "unknown";
    try {
      state = (await readPaused()) ? "paused" : "open";
    } catch {
      state = "unknown";
    }
    cache = { state, at: now() };
    return state;
  };

  return (req, res, next) => {
    if (req.method !== "POST") { next(); return; }
    current().then((state) => {
      if (state === "paused") { res.status(503).json({ error: { code: "movement_paused" } }); return; }
      if (state === "unknown") { res.status(503).json({ error: { code: "movement_unavailable" } }); return; }
      next();
    }, next);
  };
}
