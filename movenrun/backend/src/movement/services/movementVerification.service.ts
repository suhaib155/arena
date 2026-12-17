/**
 * Movement verification — the only writer of movement_verifications.
 *
 * The trust boundary in one place: `userId` is supplied by the caller from a
 * verified bearer session and is never read from the request body. Everything
 * the client sends is an observation; everything persisted or returned is
 * server-derived.
 */
import { verifyMovement, type VerifyMovementDeps } from "../domain/verification.js";
import { toSealSummary, type MovementObservation, type MovementVerificationResult } from "../domain/types.js";
import { ANTI_CHEAT_REJECTIONS } from "../domain/antiCheat.js";
import { sameSessionMetadata, type SessionMetadata } from "@movenrun/shared/session";

import {
  MovementCrossCheckConflictError,
  MovementDailyLimitError,
  MovementSessionConflictError,
  MovementSessionMetadataConflictError,
  type MovementVerificationRecord,
  type MovementVerificationRepository,
} from "../repositories/interfaces.js";

/**
 * New verifications one user may store in any 24 hours. Every row keeps its
 * traversed cells for as long as the account exists, so without a bound a
 * single scripted account could fill the free database in hours. Far above
 * what a person records in a day; retries of stored sessions do not count.
 */
export const MAX_NEW_VERIFICATIONS_PER_DAY = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SubmitMovementInput {
  /** From the verified session. NOT from the body. */
  userId: string;
  /** Stable id the client minted for this completed session. */
  clientSessionId: string;
  observation: MovementObservation;
}

export interface SubmitMovementOutcome {
  record: MovementVerificationRecord;
  /** True when this call performed the verification; false when an existing
   *  result was returned unchanged. Lets the HTTP layer answer 201 vs 200
   *  without the client having to care. */
  created: boolean;
}

export interface MovementVerificationDeps extends VerifyMovementDeps {
  repository: MovementVerificationRepository;
  generateId: () => string;
}

export class MovementVerificationService {
  constructor(private readonly deps: MovementVerificationDeps) {}

  /**
   * Verify a completed session, exactly once per (user, clientSessionId).
   *
   * Three paths, and the third is the one that matters:
   *  1. Already stored → return it unchanged. A retry of an acknowledged
   *     submission is not a new submission.
   *  2. Not stored → verify, insert, return.
   *  3. Not stored, but a concurrent request inserted first → the insert
   *     raises MovementSessionConflictError and we re-read the winner's row.
   *     Both callers get the SAME authoritative result, which is what makes
   *     this idempotent under concurrency rather than merely on sequential
   *     retry. The database constraint is the arbiter; nothing here relies on
   *     process-local state, so it holds across restarts and replicas.
   */
  async submit(input: SubmitMovementInput): Promise<SubmitMovementOutcome> {
    const existing = await this.deps.repository.findByUserSession(
      input.userId,
      input.clientSessionId,
    );
    if (existing) {
      assertMetadataMatches(existing, input.observation.session);
      return { record: existing, created: false };
    }

    // A cheap early refusal before the verification work. It is not the
    // bound: concurrent requests can all read the same count, so the insert
    // below re-checks it atomically (see the repository's create).
    const since = new Date(this.deps.now() - DAY_MS);
    const recent = await this.deps.repository.countCreatedSince(input.userId, since);
    if (recent >= MAX_NEW_VERIFICATIONS_PER_DAY) throw new MovementDailyLimitError();

    const result = await this.crossCheck(
      input.userId,
      input.observation,
      verifyMovement(input.observation, this.deps),
    );

    const toRow = (r: MovementVerificationResult) => ({
      id: this.deps.generateId(),
      userId: input.userId,
      clientSessionId: input.clientSessionId,
      status: r.status,
      distanceMeters: r.distanceMeters,
      durationSeconds: r.durationSeconds,
      traversedHexIds: r.traversedHexIds,
      confidence: r.confidence,
      rejectionReasons: r.rejectionReasons,
      startTime: input.observation.startTime,
      endTime: input.observation.endTime,
      ...sessionColumns(input.observation.session),
      ...sealColumns(r),
      riskFlags: r.riskFlags,
      routeFingerprint: r.routeFingerprint,
    });
    const admission = { since, max: MAX_NEW_VERIFICATIONS_PER_DAY };

    try {
      let record: MovementVerificationRecord;
      try {
        record = await this.deps.repository.create(toRow(result), admission);
      } catch (err) {
        /* A concurrent upload stored an overlapping run on this account, or
           the same route on any account, between the early check above and
           this insert. The repository saw it under its locks; store this one
           as the same refusal the early check would have given. A rejected
           row is never rechecked, so this second attempt cannot loop. */
        if (!(err instanceof MovementCrossCheckConflictError)) throw err;
        const reason = err.kind === "overlap" ? ANTI_CHEAT_REJECTIONS.overlappingRun : ANTI_CHEAT_REJECTIONS.replayedRoute;
        record = await this.deps.repository.create(toRow(demote(result, reason)), admission);
      }
      return { record, created: true };
    } catch (err) {
      if (!(err instanceof MovementSessionConflictError)) throw err;
      const winner = await this.deps.repository.findByUserSession(
        input.userId,
        input.clientSessionId,
      );
      // The constraint fired, so a row exists; a missing one here would mean
      // the store is lying about its own invariant, and failing closed is
      // safer than inventing a second verification.
      if (!winner) throw err;
      /* The concurrent winner is subject to the same rule as a sequential
         retry: whoever got there first defined this session's provenance, and
         a loser carrying different metadata is refused rather than silently
         handed a record that describes a different session. */
      assertMetadataMatches(winner, input.observation.session);
      return { record: winner, created: false };
    }
  }

  /**
   * Checks that need other stored runs, so they cannot live in the pure
   * verifier. Only a run that passed everything else is looked at; a run that
   * is already rejected stays rejected for its own reasons.
   *
   *  - Overlap: one person cannot do two runs at the same time. A second
   *    verified run on this account covering the same minutes is a duplicate
   *    upload or a second phone, and is refused.
   *  - Replay: the exact same route (same points, timestamps ignored) was
   *    already verified, on this or any other account. A real recording is
   *    never repeated to the centimetre, so this is a copied file.
   *
   * The refusal reason is generic and names no other account.
   */
  private async crossCheck(
    userId: string,
    observation: MovementObservation,
    result: MovementVerificationResult,
  ): Promise<MovementVerificationResult> {
    if (result.status !== "verified") return result;
    const overlap = await this.deps.repository.findOverlappingVerified(
      userId,
      observation.startTime,
      observation.endTime,
    );
    if (overlap) return demote(result, ANTI_CHEAT_REJECTIONS.overlappingRun);
    if (result.routeFingerprint) {
      const replay = await this.deps.repository.findVerifiedByRouteFingerprint(result.routeFingerprint);
      if (replay) return demote(result, ANTI_CHEAT_REJECTIONS.replayedRoute);
    }
    return result;
  }

  /** Owner-scoped read. A user can only ever fetch their own verification. */
  async get(userId: string, clientSessionId: string): Promise<MovementVerificationRecord | null> {
    return this.deps.repository.findByUserSession(userId, clientSessionId);
  }

  /** The user's own verified history, newest first, so a reinstalled app can
   *  show what the account already holds. */
  async list(userId: string, limit: number): Promise<MovementVerificationRecord[]> {
    return this.deps.repository.listByUser(userId, limit);
  }
}

/** Turn a verified result into a rejection, the same shape the verifier
 *  itself returns for a refused run: no cells, no seal, low confidence. */
function demote(result: MovementVerificationResult, reason: string): MovementVerificationResult {
  return {
    ...result,
    status: "rejected",
    distanceMeters: null,
    traversedHexIds: [],
    confidence: Math.min(result.confidence ?? 0, 0.2),
    rejectionReasons: [reason],
    sealEvaluation: null,
    riskFlags: [],
  };
}

/**
 * Flatten session metadata into the columns the record stores.
 *
 * A submission without metadata writes NULLs, which is what "legacy" is: not a
 * sentinel version number, not today's mode, just the absence of a fact nobody
 * recorded.
 */
function sessionColumns(session: SessionMetadata | undefined): {
  movementMode: MovementVerificationRecord["movementMode"];
  rulesVersion: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  pausedMs: number | null;
} {
  if (!session) {
    return {
      movementMode: null,
      rulesVersion: null,
      startedAt: null,
      finishedAt: null,
      pausedMs: null,
    };
  }
  let paused = 0;
  for (const pause of session.pauses) paused += Math.max(0, pause.endedAt - pause.startedAt);
  return {
    movementMode: session.mode,
    rulesVersion: session.rulesVersion,
    startedAt: session.startedAt,
    finishedAt: session.finishedAt,
    pausedMs: paused,
  };
}

/**
 * Flatten the transient seal evaluation into the three columns the row keeps.
 *
 * The evaluation that arrives here carries the route slice each closure covers.
 * None of that is written: what is stored is whether the route closed, how, and
 * how many times. The slices existed to be handed to territory logic, which
 * does not exist yet, and keeping them would mean holding a record of where a
 * player's loops closed for no live reader.
 *
 * All three NULL when the engine did not run — a rejected session, or one with
 * no provenance to interpret. `sealed = false` is the different, positive
 * statement that the route was evaluated and stayed open.
 */
function sealColumns(result: MovementVerificationResult): {
  sealed: MovementVerificationRecord["sealed"];
  sealMethods: MovementVerificationRecord["sealMethods"];
  sealEventCount: number | null;
} {
  const summary = toSealSummary(result.sealEvaluation);
  if (!summary) return { sealed: null, sealMethods: null, sealEventCount: null };
  return {
    sealed: summary.sealed,
    sealMethods: summary.methods,
    sealEventCount: summary.eventCount,
  };
}

/**
 * Immutable metadata cannot be rewritten under a session id that already has
 * some.
 *
 * The risk this closes: attempt one stores `mode=A, rulesVersion=X`; attempt
 * two reuses the id with `mode=B, rulesVersion=Y`. Overwriting would let a
 * client restate what a past session was, and silently returning the stored
 * row would tell the client its new payload was accepted when it was not.
 * Neither is safe once gameplay reads this provenance, so a genuine
 * disagreement fails closed.
 *
 * Two cases deliberately do NOT conflict, because they are absence rather than
 * contradiction:
 *  - a legacy submission (no metadata) replaying against a stored row that has
 *    some — an older build retrying a session a newer one already submitted;
 *  - a submission with metadata against a stored legacy row — the row predates
 *    the model and cannot be retroactively stamped.
 * In both, the stored row stands unchanged.
 */
function assertMetadataMatches(
  existing: MovementVerificationRecord,
  incoming: SessionMetadata | undefined,
): void {
  if (!incoming) return;
  if (existing.movementMode === null || existing.rulesVersion === null) return;
  if (existing.startedAt === null || existing.finishedAt === null) return;

  const stored: SessionMetadata = {
    mode: existing.movementMode,
    rulesVersion: existing.rulesVersion,
    startedAt: existing.startedAt,
    finishedAt: existing.finishedAt,
    /* Pauses are stored as a total rather than as intervals, so the comparison
       is on that total. Reconstructing a single synthetic interval on both
       sides compares the one fact the row actually holds, and does not pretend
       to compare a list the database never kept. */
    pauses: [{ startedAt: 0, endedAt: existing.pausedMs ?? 0 }],
  };
  let incomingPaused = 0;
  for (const pause of incoming.pauses) {
    incomingPaused += Math.max(0, pause.endedAt - pause.startedAt);
  }
  const comparable: SessionMetadata = {
    ...incoming,
    pauses: [{ startedAt: 0, endedAt: incomingPaused }],
  };
  if (!sameSessionMetadata(stored, comparable)) {
    throw new MovementSessionMetadataConflictError();
  }
}
