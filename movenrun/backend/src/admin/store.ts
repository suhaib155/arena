/**
 * Everything the admin panel reads or writes, behind one interface, so the
 * service and its access rules can be tested without a database
 * (memoryStore.ts) and run against PostgreSQL in production (drizzleStore.ts).
 *
 * The store does data work only. Who may call what is decided in service.ts.
 */
import type { AdminRole } from "./permissions.js";
import type { StoredAuditEntry } from "./auditChain.js";

export interface MemberRecord {
  userId: string;
  role: AdminRole;
  totpSecretSealed: string | null;
  totpEnabledAt: Date | null;
  totpLastStep: number | null;
  failedAttempts: number;
  lockedUntil: Date | null;
  addedBy: string | null;
  createdAt: Date;
  disabledAt: Date | null;
}

export interface AdminSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  state: "pending" | "active";
  playerSecurityVersion: number;
  createdAt: Date;
  expiresAt: Date;
  lastSeenAt: Date;
  stepUpAt: Date | null;
  revokedAt: Date | null;
}

export interface PlayerState {
  status: "active" | "disabled";
  securityVersion: number;
}

export interface ModerationRecord {
  state: "suspended" | "banned";
  reason: string;
  until: Date | null;
  setBy: string;
  setAt: Date;
}

export interface PlayerSummary {
  userId: string;
  status: "active" | "disabled";
  createdAt: Date;
  email: string | null;
  providers: string[];
  moderation: ModerationRecord | null;
  adminRole: AdminRole | null;
}

export interface PlayerDetail extends PlayerSummary {
  activeSessions: number;
  lastSeenAt: Date | null;
  runs: { total: number; verified: number; rejected: number; flagged: number };
  consent: ConsentRecord | null;
}

export interface ConsentRecord {
  userId: string;
  documentVersion: string;
  ageConfirmed: boolean;
  motionSensors: boolean;
  acceptedAt: Date;
  updatedAt: Date;
}

export interface RunRecord {
  id: string;
  userId: string;
  status: "verified" | "rejected";
  distanceMeters: number | null;
  durationSeconds: number | null;
  confidence: number | null;
  riskFlags: string[];
  rejectionReasons: string[];
  movementMode: string | null;
  startTime: number;
  endTime: number;
  createdAt: Date;
  review: { decision: "approved" | "voided"; reason: string; reviewedBy: string; reviewedAt: Date } | null;
}

export interface RunFilter {
  flaggedOnly: boolean;
  unreviewedOnly: boolean;
  userId: string | null;
  limit: number;
}

export interface DashboardCounts {
  players: number;
  activePlayers: number;
  suspended: number;
  banned: number;
  runsLast24h: number;
  flaggedRunsToReview: number;
  admins: number;
  consentsCurrentVersion: number;
}

export type FlagKey = "movement_uploads_paused";
export const FLAG_KEYS: readonly FlagKey[] = ["movement_uploads_paused"];

export interface FlagRecord {
  key: FlagKey;
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: Date;
}

export interface CapacityRecord {
  maxAccounts: number;
  maxNewPerHour: number;
}

export interface NewAuditEntry {
  at: Date;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  reason: string | null;
  outcome: "ok" | "denied" | "failed";
  metadata: Record<string, string | number | boolean | null> | null;
}

/** Thrown by the store when an owner change would leave no active owner. */
export class LastOwnerError extends Error {
  constructor() { super("last owner"); }
}

export interface AdminStore {
  // ---- members and two-step sign-in ----
  getMember(userId: string): Promise<MemberRecord | null>;
  getPlayerState(userId: string): Promise<PlayerState | null>;
  /** Store a new, not yet confirmed secret (replaces any earlier unconfirmed one). */
  savePendingTotp(userId: string, sealed: string): Promise<void>;
  /**
   * Record a good code for `step`. Atomic: false if a code for this step or a
   * later one was already used (a replay). `enable` turns two-step sign-in on.
   * Clears failed attempts.
   */
  acceptTotpStep(userId: string, step: number, now: Date, enable: boolean): Promise<boolean>;
  /**
   * Count a wrong code and return the new count. When it reaches `lockAt` the
   * member is locked until `lockUntil` and the count starts again.
   */
  recordTotpFailure(userId: string, lockAt: number, lockUntil: Date): Promise<number>;
  clearTotpFailures(userId: string): Promise<void>;
  replaceRecoveryCodes(userId: string, hashes: string[]): Promise<void>;
  /** Spend a recovery code once. False if unknown or already used. */
  useRecoveryCode(userId: string, hash: string, now: Date): Promise<boolean>;
  countUnusedRecoveryCodes(userId: string): Promise<number>;

  // ---- admin sessions ----
  createSession(session: AdminSessionRecord): Promise<void>;
  findSessionByTokenHash(hash: string): Promise<AdminSessionRecord | null>;
  activateSession(id: string, newTokenHash: string, now: Date, expiresAt: Date): Promise<void>;
  touchSession(id: string, now: Date): Promise<void>;
  setStepUp(id: string, now: Date): Promise<void>;
  revokeSession(id: string, now: Date): Promise<void>;
  revokeMemberSessions(userId: string, now: Date): Promise<number>;

  // ---- audit log (append only) ----
  appendAudit(entry: NewAuditEntry): Promise<StoredAuditEntry>;
  listAudit(opts: { limit: number; beforeSeq: number | null; targetId: string | null }): Promise<StoredAuditEntry[]>;
  allAudit(): Promise<StoredAuditEntry[]>;

  // ---- players ----
  dashboard(now: Date, currentLegalVersion: string): Promise<DashboardCounts>;
  searchPlayers(query: string, limit: number): Promise<PlayerSummary[]>;
  getPlayer(userId: string, currentLegalVersion: string): Promise<PlayerDetail | null>;
  /** Suspend or ban: records why, disables the account and signs it out everywhere. */
  setModeration(userId: string, record: ModerationRecord, now: Date): Promise<boolean>;
  /** Lift a suspension or ban: the player can sign in again. */
  clearModeration(userId: string, now: Date): Promise<boolean>;
  /** Sign the player out on every device (security version bump + session revoke). */
  revokePlayerSessions(userId: string, now: Date): Promise<number>;
  /** Everything held about the player, for a DPDP access request. */
  exportPlayer(userId: string): Promise<Record<string, unknown> | null>;
  liftExpiredSuspensions(now: Date): Promise<number>;

  // ---- runs and anti-cheat review ----
  listRuns(filter: RunFilter): Promise<RunRecord[]>;
  getRun(id: string): Promise<RunRecord | null>;
  /** One review per run. Null if the run is missing, "reviewed" if already reviewed. */
  reviewRun(id: string, decision: "approved" | "voided", reason: string, by: string, now: Date): Promise<RunRecord | null | "reviewed">;

  // ---- consent records ----
  listConsents(userId: string | null, limit: number): Promise<ConsentRecord[]>;

  // ---- admin members ----
  listMembers(): Promise<MemberRecord[]>;
  /** Add or change a member's role. Throws LastOwnerError if it would leave no owner. */
  upsertMember(userId: string, role: AdminRole, addedBy: string, now: Date): Promise<"added" | "changed" | "no_player">;
  /** Remove a member and end their sessions. Throws LastOwnerError for the last owner. */
  disableMember(userId: string, now: Date): Promise<boolean>;
  /** Wipe a member's two-step secret and recovery codes; they enrol again at next sign-in. */
  resetMemberTotp(userId: string, now: Date): Promise<boolean>;

  // ---- kill switches and capacity ----
  listFlags(): Promise<FlagRecord[]>;
  setFlag(key: FlagKey, enabled: boolean, by: string, now: Date): Promise<FlagRecord>;
  getCapacity(): Promise<CapacityRecord | null>;
  setCapacity(value: CapacityRecord, now: Date): Promise<CapacityRecord>;
}
