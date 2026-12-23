/**
 * Turn a capture that has ended into the session the summary reads.
 *
 * Used in two places that must agree: Finish, and the copy kept on the phone
 * while a walk is still running (`lib/walkDraft.ts`), which is the session this
 * walk would be if it ended at that moment. One builder means a walk brought
 * back after the app closed is the same kind of thing as one that was finished.
 */
import type { EvidenceStatus } from "@movenrun/shared/evidence";
import type { FinishedSession } from "@/services/moveSession";
import type { TrackerMode } from "@/services/moveTracker";
import type { TrackPoint } from "./geo";
import { activeMsSoFar, sessionMetadata, type SessionLifecycle } from "./sessionLifecycle";
import { toMotion } from "./stepCount";
import { recordGap, type TrackingGap } from "./trackPoints";

export interface CaptureAtEnd {
  /** Already through `finish()`. Anything else yields null. */
  lifecycle: SessionLifecycle;
  mode: TrackerMode;
  points: TrackPoint[];
  evidenceStatus: EvidenceStatus;
  distanceM: number;
  gaps: readonly TrackingGap[];
  /** Interruptions still open when the capture ended; each closes at the end. */
  openGapStarts: readonly (number | null)[];
  steps: number | null;
  displaySeed: TrackPoint | null;
}

export function finishedSessionFrom(capture: CaptureAtEnd): FinishedSession | null {
  const metadata = sessionMetadata(capture.lifecycle);
  const id = capture.lifecycle.clientSessionId;
  /* Both are non-null once finished; metadata is null only for a session that
     has not ended or never started. */
  if (!metadata || id === null) return null;
  const gaps = capture.gaps.map((gap) => ({ ...gap }));
  for (const startedAt of capture.openGapStarts) {
    if (startedAt !== null) recordGap(gaps, startedAt, metadata.finishedAt);
  }
  const motion = toMotion(capture.steps);
  return {
    clientSessionId: id,
    mode: capture.mode,
    session: metadata,
    points: capture.points,
    evidenceStatus: capture.evidenceStatus,
    distanceM: capture.distanceM,
    /* The same active-capture time the clock showed: elapsed minus paused. */
    durationMs: activeMsSoFar(capture.lifecycle, metadata.finishedAt),
    finishedAt: metadata.finishedAt,
    gaps,
    /* Copied, not aliased, and display-only: see `FinishedSession.displaySeed`. */
    displaySeed: capture.displaySeed === null ? null : { ...capture.displaySeed },
    ...(motion ? { motion } : {}),
  };
}
