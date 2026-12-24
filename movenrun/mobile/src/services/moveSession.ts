/**
 * In-memory hand-off for a finished movement session, so the summary screen
 * can read the full route without serializing it through router params.
 * This hand-off is not persisted. Until the player saves or leaves, one bounded
 * copy of the walk is kept beside it in case the app closes (`walkDraftStore.ts`),
 * and releasing the hand-off deletes that copy. Saving a session stores derived
 * stats only (distance/time → XP record) via the existing game store.
 */
import { SESSION_XP_PER_DAY } from "@/lib/sessionXpDay";
import type { SessionMetadata } from "@movenrun/shared/session";
import type { EvidenceStatus } from "@movenrun/shared/evidence";

import { distanceDiagnostics } from "@/lib/distanceDiagnostics";
import type { TrackPoint } from "@/lib/geo";
import type { TrackingGap } from "@/lib/trackPoints";
import type { TrackerMode } from "./moveTracker";
import type { MotionSummary } from "@/lib/stepCount";
import { INITIAL_VERIFICATION, type VerificationState } from "@/lib/movementVerification";
import { discardWalkDraft } from "./walkDraftStore";
import { onVerificationPrivacyReset, captureVerificationScope, isVerificationScopeCurrent, type VerificationScope } from "./verificationPrivacy";

export interface FinishedSession {
  /**
   * This session's stable identity, minted once when the session begins and
   * never regenerated — not on re-render, not when the summary is reopened,
   * and above all not when a network attempt fails. The backend's idempotency
   * is keyed on (authenticated user, clientSessionId), so a fresh id per
   * attempt would turn every retry into a second verification.
   */
  clientSessionId: string;
  /**
   * Where the observations came from: real foreground GPS, or the synthesized
   * demo route.
   *
   * NOT the movement mode. This says whether the evidence is real; `session.mode`
   * says how the player was moving. They are different axes and were nearly
   * given the same name — a demo session and an on-foot session are not
   * alternatives to each other.
   */
  mode: TrackerMode;
  /**
   * The immutable provenance stamped at Start and closed at Finish: movement
   * mode, rules version, lifecycle start/finish and the pause intervals.
   *
   * Optional only for the sake of older call sites and fixtures that predate
   * the session model; every session the app produces now carries one, and the
   * request builder sends the legacy shape when it is absent rather than
   * inventing values.
   */
  session?: SessionMetadata;
  points: TrackPoint[];
  evidenceStatus?: EvidenceStatus;
  distanceM: number;
  /**
   * Active capture time in milliseconds: elapsed wall clock minus time paused.
   *
   * This is what the screen's clock showed. It is deliberately NOT the
   * duration the server reports — that is measured from accepted observations
   * under the verification rules and legitimately differs. When `session` is
   * present this equals `activeMs(session)`, and a test asserts it rather than
   * assuming.
   */
  durationMs: number;
  /** When the user ended capture. Mirrors `session.finishedAt` when present. */
  finishedAt: number;
  /** Spans where the app was backgrounded and no fixes arrived, so the summary
   *  can say the distance is incomplete instead of presenting it as the truth.
   *  Optional: older callers and demo sessions simply have none. */
  gaps?: TrackingGap[];
  /**
   * Where the player was standing when the session ended — for drawing, and
   * for nothing else.
   *
   * A session can finish with a real position and no route: stand still for
   * thirty seconds and every fix is correctly rejected as movement, so `points`
   * is empty while the app knows the ground the player is on to within a few
   * metres. Without this the summary had no coordinate at all and opened at
   * world scale, which reads as a map of nowhere rather than as "you did not
   * move far enough to draw a line".
   *
   * It is the same display channel the live map uses (see
   * `lib/acquiredForegroundWatch.ts`) and carries the same prohibition: never
   * distance, never a route point, never a seal, never territory, and never
   * submitted. `toSubmission` names the fields it sends, so this one cannot
   * reach the wire even by accident, and a test pins that.
   */
  displaySeed?: TrackPoint | null;
  /**
   * The phone's step count for the session, when the player allowed motion
   * access and the phone has a step sensor. One total, nothing else. Absent
   * otherwise, and absence is never held against a run.
   */
  motion?: MotionSummary;
  /** The app closed during this walk, so it ends at the last moment written to
   *  the phone rather than at a Finish. The summary says so. */
  cutShort?: boolean;
}

let last: FinishedSession | null = null;
const sessionScopes = new WeakMap<FinishedSession, VerificationScope>();

/** A screen retaining the old object after sign-out cannot enrol it again. */
export function isSessionPrivacyCurrent(session: FinishedSession): boolean {
  const scope = sessionScopes.get(session);
  return scope === undefined || isVerificationScopeCurrent(scope);
}

/**
 * Verification state for the session in `last`, held beside it rather than in
 * the game store.
 *
 * The game store is where *completion* lives — XP, history, local zones — and
 * putting verification there would invite the two to be read as one fact. This
 * is also why it is not persisted: Task 3 makes one attempt for a session the
 * user is looking at. Durable retry across restarts is a later, separate
 * design (it needs account scoping and a retention bound), and pretending to
 * have it here would leave GPS observations sitting in storage with no policy.
 */
let lastVerification: VerificationState = INITIAL_VERIFICATION;
const verificationListeners = new Set<() => void>();

export function subscribeVerification(listener: () => void): () => void {
  verificationListeners.add(listener);
  return () => { verificationListeners.delete(listener); };
}

function publishVerification(): void {
  for (const listener of verificationListeners) listener();
}

export function setLastSession(session: FinishedSession): void {
  sessionScopes.set(session, captureVerificationScope(null));
  last = session;
  lastVerification = INITIAL_VERIFICATION;
  publishVerification();
}

export function getLastSession(): FinishedSession | null {
  return last;
}

/** What saving a walk did. */
export interface SavedResult {
  xpBanked: number;
  outcome: "captured" | "defended" | "saved";
  defendedCount: number;
}
const savedResults = new WeakMap<FinishedSession, SavedResult>();

/**
 * A saved walk stays open for review: its summary can be opened again from the
 * place it captured. It must not be saveable a second time there.
 */
export function markSessionSaved(session: FinishedSession, result: SavedResult): void {
  savedResults.set(session, result);
}

export function savedResultOf(session: FinishedSession | null): SavedResult | null {
  return session ? savedResults.get(session) ?? null : null;
}

/** Verification state for the session currently held, or `local` when none. */
export function getVerificationState(): VerificationState {
  return last ? lastVerification : INITIAL_VERIFICATION;
}

/**
 * Record a transition. Ignored when it names a session that is no longer the
 * one held, so a response arriving after the user has started a new session
 * can never label the new one with the old one's verdict.
 */
export function setVerificationState(clientSessionId: string, state: VerificationState): void {
  if (!last || last.clientSessionId !== clientSessionId) return;
  lastVerification = state;
  publishVerification();
}

export function clearLastSession(): void {
  distanceDiagnostics.reset();
  // A mounted screen can still hold the handed-off object after a privacy
  // reset. Clear its geometry as well as the module's reference.
  if (last) {
    void discardWalkDraft(last.clientSessionId);
    last.points.length = 0;
    if (last.gaps) last.gaps.length = 0;
    /* The display seed is a coordinate like any other and goes with them. */
    last.displaySeed = null;
  }
  last = null;
  lastVerification = INITIAL_VERIFICATION;
  publishVerification();
}

onVerificationPrivacyReset(clearLastSession);

/**
 * XP preview for a session: 60 XP per km + 3 XP per minute, floored at 25 and
 * capped at the day's limit so long sessions can't be farmed for unbounded XP.
 * Display math only: awarding goes through the store, which also counts what
 * earlier walks today have earned.
 */
export function sessionXp(distanceM: number, durationMs: number): number {
  const km = distanceM / 1000;
  const minutes = durationMs / 60_000;
  const xp = Math.round(km * 60 + minutes * 3);
  return Math.max(25, Math.min(SESSION_XP_PER_DAY, xp));
}

export { isSaveable } from "@/lib/saveRule";
