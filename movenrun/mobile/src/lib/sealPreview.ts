/**
 * Loops, as the player sees them: while moving, and on the summary.
 *
 * This is **guidance, not authority.** It exists so the mechanic is
 * understandable in the moment: your trail is still open, a loop just closed,
 * going back to your start would close one. It never promises that ground is
 * claimed, banked or kept.
 *
 * ## One answer
 *
 * There is no geometry here. The live line, the summary sentence and the local
 * capture all ask `@movenrun/shared/enclosedLoop` whether the route enclosed
 * ground, over the same accepted fixes and the same pauses. Walking up and
 * down one street, a short stroll to a bench and standing still do not.
 *
 * The server keeps its own older check (`@movenrun/shared/sealing`), which
 * asks a looser question and decides nothing the player is shown.
 *
 * ## What it deliberately does not do
 *
 * It does not capture, own, defend or claim anything, and it never says
 * "captured", "owned", "solid" or "shade" — none of those mechanics exists. It
 * does not hurry the player: there is no countdown, no warning, no red state and
 * no penalty language, because an unsealed route is an ordinary route and
 * nobody should be moving unsafely to close one.
 */
import { createLoopWatch, evaluateEnclosedLoop } from "@movenrun/shared/enclosedLoop";
import { createCanonicalEvidence, type EvidenceStatus, type CanonicalEvidence } from "@movenrun/shared/evidence";
import {
  sealingRulesFor,
  type PauseSource,
  type SealingRules,
} from "@movenrun/shared/sealing";
import type { PauseInterval, SessionMetadata } from "@movenrun/shared/session";

import type { TrackPoint } from "./geo";

/** What the player is told about their trail right now. */
export interface SealPreview {
  /** Loops closed so far in this session. */
  sealedLoops: number;
  /** Whether going back to the start from here would close a loop. */
  nearStart: boolean;
}

export const EMPTY_PREVIEW: SealPreview = { sealedLoops: 0, nearStart: false };

export interface SealPreviewTracker {
  /**
   * Extend the previewed route by one accepted fix.
   *
   * Returns true exactly on the fix that closed a loop, so the caller can mark
   * the moment once. It never returns true twice for the same closure.
   */
  push(point: TrackPoint): boolean;
  readonly preview: SealPreview;
  snapshot(): TrackPoint[];
  clear(): void;
  readonly evidenceStatus: EvidenceStatus;
  readonly distanceMeters: number;
  readonly evidenceStats: CanonicalEvidence<TrackPoint>["stats"];
}

/**
 * Start previewing a session, or return null if this build cannot.
 *
 * Null for an unknown rules version, which is the same fail-closed answer the
 * server gives: a session captured under rules this build does not have is not
 * one it should be drawing conclusions about, even soft ones.
 */
export function createSealPreview(
  rulesVersion: number,
  pauses: PauseSource = [],
): SealPreviewTracker | null {
  const rules = sealingRulesFor(rulesVersion);
  if (rules === null) return null;
  return tracker(rules, pauses);
}

function tracker(rules: SealingRules, pauses: PauseSource): SealPreviewTracker {
  const evidence = createCanonicalEvidence<TrackPoint>(rules, pauses);
  const loops = createLoopWatch(pauses);

  return {
    push(point: TrackPoint): boolean {
      if (!evidence.push(point).represented) return false;
      return loops.grew(evidence.snapshot());
    },
    get preview(): SealPreview {
      return { sealedLoops: loops.loops, nearStart: loops.homeCloses };
    },
    snapshot: () => evidence.snapshot(),
    clear() { evidence.clear(); loops.clear(); },
    get evidenceStatus() { return evidence.status; },
    get distanceMeters() { return evidence.distanceMeters; },
    get evidenceStats() { return evidence.stats; },
  };
}

/* ── words ────────────────────────────────────────────────────────────────── */

/**
 * One short line, readable at a glance in daylight while moving.
 *
 * Every string here describes the *route*. None of them claims territory,
 * reward or ownership, and none of them is a warning: "Open route" is a
 * statement of fact about a trail that is still in play, not a problem to fix.
 */
export function sealPreviewLabel(preview: SealPreview): string {
  const loops = preview.sealedLoops;
  if (loops === 0) return preview.nearStart ? "Close the loop at your start" : "Open route";
  return loops === 1 ? "1 loop closed" : `${loops} loops closed`;
}

/**
 * What a screen reader should say, or null when there is nothing new to say.
 *
 * Announced on the transitions that mean something — a loop closing, and coming
 * back into range of the start — and silent on every fix in between. A live
 * region that spoke on every GPS update would make the screen unusable.
 */
export function sealPreviewAnnouncement(
  previous: SealPreview,
  next: SealPreview,
): string | null {
  if (next.sealedLoops > previous.sealedLoops) {
    return next.sealedLoops === 1 ? "Loop closed" : `${next.sealedLoops} loops closed`;
  }
  if (next.nearStart && !previous.nearStart) return "Near your start. Walk back to it to close the loop.";
  return null;
}

/* ── the finished route ───────────────────────────────────────────────────── */

/**
 * What the summary screen says about a route that has ended.
 *
 * Deliberately no shapes: a screen that held them here would be one more place
 * a loop's location could end up.
 */
export interface FinishedSeal {
  sealed: boolean;
  /** Loops that enclosed ground. */
  loops: number;
  /** The route came back on itself, but GPS was too weak to see a loop in it. */
  weakSignal: boolean;
}

export const UNSEALED: FinishedSeal = { sealed: false, loops: 0, weakSignal: false };

/**
 * Evaluate a finished route once, locally.
 *
 * Null when the session carries no provenance, or a rules version this build
 * cannot interpret — the same fail-closed answer the server gives, and for the
 * same reason. Null is not "did not seal": callers that gate on sealing must
 * treat it as *unknown* and do nothing, never as permission.
 *
 * Held ground is not evaluated here at all. The app's zone list is local
 * preview state that no server has agreed to, and feeding it in would turn a
 * guess into the thing that decides whether a route sealed.
 */
export function sealFinishedRoute(finished: {
  points: readonly TrackPoint[];
  session?: SessionMetadata;
}): FinishedSeal | null {
  if (!finished.session || sealingRulesFor(finished.session.rulesVersion) === null) return null;
  const result = evaluateEnclosedLoop(finished.points, finished.session.pauses);
  return { sealed: result.enclosed, loops: result.loops.length, weakSignal: result.weakSignal };
}

/**
 * One neutral sentence for the summary.
 *
 * An unsealed route gets a plain statement of fact, never a failure: the
 * session is valid, the movement counted, and the route simply stayed open.
 * There is no red state and no "you missed it" here by design.
 */
export function finishedSealLabel(seal: FinishedSeal | null): string {
  if (seal === null) return "Route not evaluated";
  if (!seal.sealed) {
    return seal.weakSignal
      ? "Open route: GPS was too weak to see a loop"
      : "Open route: this one stayed open";
  }
  return seal.loops === 1 ? "1 loop closed" : `${seal.loops} loops closed`;
}
