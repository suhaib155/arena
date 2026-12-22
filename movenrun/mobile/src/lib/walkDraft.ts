/**
 * The copy of a walk kept on the phone until the player saves or discards it.
 *
 * A walk used to exist only in memory. When Android closed the app during a
 * walk, or on the summary before Save, everything was gone. This module defines
 * the one copy that survives that: what is in it, how it is read back, how long
 * it may exist and who may see it.
 *
 * Pure: no storage, no React, no clock of its own.
 *
 * ## What is kept, and for how long
 *
 * It holds precise coordinates, so every bound here is a privacy rule:
 *
 *   - one walk at a time, and only once it is long enough to be saved at all;
 *   - {@link MAX_DRAFT_AGE_MS} after it was last written it is deleted, the next
 *     time the app is opened (nothing runs while the app is closed);
 *   - it is shown only to the player it belongs to ({@link draftVerdict});
 *   - it never leaves the phone by itself. Sending a route still takes Save.
 *
 * A copy read back is never repaired. Any doubt about it and it is dropped.
 */
import { activeMs } from "@movenrun/shared/session";
import type { FinishedSession } from "@/services/moveSession";
import type { TrackPoint } from "./geo";
import { CLIENT_SESSION_ID_RE } from "./movementVerification";
import { MAX_PERSISTED_POINTS, parseSessionMetadata } from "./pendingVerification";
import { isSaveable } from "./saveRule";
import { sanitizeSteps } from "./stepCount";
import type { TrackingGap } from "./trackPoints";

export const WALK_DRAFT_VERSION = 1;
export const MAX_DRAFT_AGE_MS = 24 * 60 * 60 * 1000;
/** How often a running walk is written, so at most this much of it is lost. */
export const DRAFT_INTERVAL_MS = 30_000;
const MAX_DRAFT_GAPS = 10_000;

/**
 * Whose walk this is.
 *
 * `unconfirmed`: a sign-in is stored on this phone but the service could not be
 * reached, so the app could not say who was walking. It goes to that stored
 * sign-in once it is confirmed, and is deleted if it turns out to be over or if
 * someone signs in afresh instead, because then the two cannot be matched.
 */
export type WalkOwner =
  | { kind: "account"; userId: string }
  | { kind: "guest" }
  | { kind: "unconfirmed" };

export interface WalkDraft {
  owner: WalkOwner;
  /** Wall-clock time of the write. Used for the age limit only. */
  storedAt: number;
  /** True when the player pressed Finish; false when the walk was still running. */
  finished: boolean;
  session: FinishedSession;
}

/** The facts about sign-in this module needs, and nothing more. */
export interface Viewer {
  status: string;
  userId: string | null;
  /** The first check of a stored sign-in has an answer. */
  restoreSettled: boolean;
}

export function walkOwner(viewer: Pick<Viewer, "status" | "userId">): WalkOwner {
  if (viewer.status === "signedIn" && viewer.userId) return { kind: "account", userId: viewer.userId };
  if (viewer.status === "signedOut") return { kind: "guest" };
  return { kind: "unconfirmed" };
}

/**
 * `offer` it, `erase` it because it belongs to someone who is not here, or
 * `wait` because the app does not know yet who is here.
 *
 * A guest's walk is not handed to an account that signs in later, and an
 * account's walk is not shown after it signed out: the same rule the retry
 * queue and the live session already follow. While the service cannot be
 * reached the stored sign-in still stands, so its player gets the walk back.
 */
export function draftVerdict(owner: WalkOwner, viewer: Viewer): "offer" | "erase" | "wait" {
  if (viewer.status === "signedIn" && viewer.userId) {
    if (owner.kind === "unconfirmed") return "offer";
    return owner.kind === "account" && owner.userId === viewer.userId ? "offer" : "erase";
  }
  if (viewer.status === "signedOut") return owner.kind === "guest" ? "offer" : "erase";
  return viewer.status === "unknown" && viewer.restoreSettled ? "offer" : "wait";
}

/** Either side of the limit, so a phone clock set back cannot keep it alive. */
export function isDraftExpired(draft: Pick<WalkDraft, "storedAt">, now: number): boolean {
  return Math.abs(now - draft.storedAt) > MAX_DRAFT_AGE_MS;
}

/**
 * Only a walk that Save would accept is ever written: real GPS, long enough,
 * and with a route. Anything shorter could not be kept by the player anyway, so
 * its coordinates have no reason to reach storage.
 */
export function isWorthKeeping(session: Pick<FinishedSession, "mode" | "distanceM" | "durationMs" | "points">): boolean {
  return session.mode === "gps" && session.points.length >= 2 &&
    session.points.length <= MAX_PERSISTED_POINTS && isSaveable(session.distanceM, session.durationMs);
}

/* ── writing ──────────────────────────────────────────────────────────────── */

const BREAK = 1, MOCKED = 2;

/** Every field is picked, never spread: the stored shape is this list. A point
 *  is a short row, because a long walk has thousands of them. */
export function serializeWalkDraft(draft: WalkDraft): string {
  const s = draft.session;
  return JSON.stringify({
    version: WALK_DRAFT_VERSION,
    owner: draft.owner.kind === "account" ? { kind: "account", userId: draft.owner.userId } : { kind: draft.owner.kind },
    storedAt: draft.storedAt,
    finished: draft.finished,
    clientSessionId: s.clientSessionId,
    session: s.session,
    evidenceStatus: s.evidenceStatus ?? "capacity_limited",
    distanceM: s.distanceM,
    gaps: (s.gaps ?? []).map((g) => [g.startedAt, g.endedAt]),
    steps: s.motion?.steps ?? null,
    points: s.points.map((p) => [p.latitude, p.longitude, p.timestamp, p.accuracy, p.speed ?? null,
      (p.breakBefore ? BREAK : 0) | (p.mocked ? MOCKED : 0)]),
  });
}

/* ── reading ──────────────────────────────────────────────────────────────── */

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function parsePoint(value: unknown): TrackPoint | null {
  if (!Array.isArray(value) || value.length !== 6) return null;
  const [latitude, longitude, timestamp, accuracy, speed, flags] = value as unknown[];
  if (!finite(latitude) || Math.abs(latitude) > 90) return null;
  if (!finite(longitude) || Math.abs(longitude) > 180) return null;
  if (!finite(timestamp) || timestamp <= 0) return null;
  if (accuracy !== null && (!finite(accuracy) || accuracy < 0)) return null;
  if (speed !== null && !finite(speed)) return null;
  if (!finite(flags) || !Number.isInteger(flags) || flags < 0 || flags > (BREAK | MOCKED)) return null;
  return { latitude, longitude, timestamp, accuracy, ...(speed === null ? {} : { speed }),
    ...(flags & BREAK ? { breakBefore: true } : {}), ...(flags & MOCKED ? { mocked: true } : {}) };
}

function parseOwner(value: unknown): WalkOwner | null {
  const o = value as { kind?: unknown; userId?: unknown } | null;
  if (typeof o !== "object" || o === null) return null;
  if (o.kind === "guest" || o.kind === "unconfirmed") return { kind: o.kind };
  return o.kind === "account" && typeof o.userId === "string" && o.userId.length > 0
    ? { kind: "account", userId: o.userId } : null;
}

export function parseWalkDraft(text: string | null): WalkDraft | null {
  if (!text) return null;
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (typeof raw !== "object" || raw === null || raw.version !== WALK_DRAFT_VERSION) return null;
  const owner = parseOwner(raw.owner);
  const metadata = parseSessionMetadata(raw.session);
  if (!owner || !metadata || !finite(raw.storedAt) || typeof raw.finished !== "boolean") return null;
  if (typeof raw.clientSessionId !== "string" || !CLIENT_SESSION_ID_RE.test(raw.clientSessionId)) return null;
  if (raw.evidenceStatus !== "complete" && raw.evidenceStatus !== "capacity_limited") return null;
  if (!finite(raw.distanceM) || raw.distanceM < 0) return null;
  const steps = raw.steps === null ? null : sanitizeSteps(raw.steps);
  if (raw.steps !== null && steps === null) return null;

  if (!Array.isArray(raw.points) || raw.points.length > MAX_PERSISTED_POINTS) return null;
  const points: TrackPoint[] = [];
  for (const candidate of raw.points) {
    const point = parsePoint(candidate);
    if (!point || point.timestamp <= (points[points.length - 1]?.timestamp ?? 0)) return null;
    points.push(point);
  }
  if (!Array.isArray(raw.gaps) || raw.gaps.length > MAX_DRAFT_GAPS) return null;
  const gaps: TrackingGap[] = [];
  for (const candidate of raw.gaps) {
    if (!Array.isArray(candidate) || !finite(candidate[0]) || !finite(candidate[1]) || candidate[1] < candidate[0]) return null;
    gaps.push({ startedAt: candidate[0], endedAt: candidate[1] });
  }

  const session: FinishedSession = {
    clientSessionId: raw.clientSessionId,
    mode: "gps",
    session: metadata,
    points,
    evidenceStatus: raw.evidenceStatus,
    distanceM: raw.distanceM,
    durationMs: activeMs(metadata),
    finishedAt: metadata.finishedAt,
    gaps,
    displaySeed: null,
    ...(steps === null ? {} : { motion: { steps } }),
    ...(raw.finished ? {} : { cutShort: true }),
  };
  return isWorthKeeping(session) ? { owner, storedAt: raw.storedAt, finished: raw.finished, session } : null;
}
