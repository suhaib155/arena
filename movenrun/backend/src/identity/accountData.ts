/**
 * Account data access: the person's right to know what MovenRun holds about
 * them and who it was shared with.
 *
 * India's Digital Personal Data Protection Act, 2023 (section 11) lets a Data
 * Principal ask for a summary of the personal data processed about them, the
 * processing done, and the identities of every Data Fiduciary and Data
 * Processor it was shared with. Most of the Act's day-to-day duties are
 * scheduled to apply from 13 May 2027; this endpoint is built ahead of that.
 * The same report also serves access requests under other laws.
 *
 * What the report contains, for the signed-in account only:
 *  - the account row (id, status, created);
 *  - each sign-in method, with the email address held for it;
 *  - sign-in sessions (device label and times; never a token or its hash);
 *  - wallets linked to the account (none are created in Play v1; a wallet
 *    sign-in's address is held by the sign-in provider, see heldElsewhere);
 *  - verified movement session summaries, including the map cells crossed;
 *  - security events (type and time; the internal metadata is not exposed,
 *    it is already redacted and only meaningful to operators);
 *  - the providers that process this data for MovenRun, and where;
 *  - data MovenRun holds that is not in this database (the phone, the
 *    sign-in provider), so the report does not imply it is everything.
 *
 * What it never contains: refresh-token hashes, security versions, user-agent
 * hashes, the sign-in provider's internal user id, audit metadata, or another
 * account's rows. Every query is keyed by the user id resolved from the bearer session.
 *
 * Read-only. No migration, no new table.
 */
import { desc, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { authIdentities, authSessions, securityAuditEvents, users, wallets } from "../db/identity.schema.js";
import { movementVerifications } from "../db/movement.schema.js";
import { DATA_PROCESSORS, DATA_HELD_ELSEWHERE, PRIVACY_CONTACT, type DataProcessor } from "./privacy/processors.js";

/** The most rows of one kind a report lists. A larger history is flagged, never silently cut. */
export const ACCOUNT_DATA_ROW_LIMIT = 2000;

export interface AccountDataSignInMethod {
  provider: string;
  email: string | null;
  createdAt: string;
  lastAuthenticatedAt: string | null;
}

export interface AccountDataSession {
  deviceLabel: string | null;
  status: string;
  issuedAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
}

export interface AccountDataMovementSession {
  clientSessionId: string;
  status: string;
  distanceMeters: number | null;
  durationSeconds: number | null;
  movementMode: string | null;
  startTime: string;
  endTime: string;
  pausedMs: number | null;
  mapCellsCrossed: string[];
  sealed: boolean | null;
  createdAt: string;
}

export interface AccountDataWallet {
  address: string | null;
  walletType: string;
  ownershipStatus: string;
  createdAt: string;
}

export interface AccountDataSecurityEvent {
  eventType: string;
  createdAt: string;
}

/** Raw rows for one account, as the store returns them. */
export interface AccountDataRows {
  account: { id: string; status: string; createdAt: Date } | null;
  signInMethods: { provider: string; normalizedEmail: string | null; createdAt: Date; lastAuthenticatedAt: Date | null }[];
  sessions: { deviceLabel: string | null; status: string; issuedAt: Date; lastUsedAt: Date | null; expiresAt: Date; revokedAt: Date | null }[];
  wallets: { addressChecksum: string | null; addressCanonical: string | null; walletType: string; ownershipStatus: string; createdAt: Date }[];
  movementSessions: {
    clientSessionId: string;
    status: string;
    distanceMeters: number | null;
    durationSeconds: number | null;
    movementMode: string | null;
    startTime: number;
    endTime: number;
    pausedMs: number | null;
    traversedHexIds: string[] | null;
    sealed: boolean | null;
    createdAt: Date;
  }[];
  securityEvents: { eventType: string; createdAt: Date }[];
}

export interface AccountDataStore {
  /** Every row held for `userId`, newest first, at most ACCOUNT_DATA_ROW_LIMIT + 1 of each kind. */
  collect(userId: string): Promise<AccountDataRows>;
}

export interface AccountDataReport {
  generatedAt: string;
  account: { id: string; status: string; createdAt: string };
  signInMethods: AccountDataSignInMethod[];
  sessions: AccountDataSession[];
  wallets: AccountDataWallet[];
  movementSessions: AccountDataMovementSession[];
  securityEvents: AccountDataSecurityEvent[];
  /** True for a list that had more than ACCOUNT_DATA_ROW_LIMIT rows; email the privacy contact for the rest. */
  truncated: { sessions: boolean; movementSessions: boolean; securityEvents: boolean };
  sharedWith: readonly DataProcessor[];
  heldElsewhere: readonly string[];
  contact: typeof PRIVACY_CONTACT;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function cap<T>(rows: T[]): { rows: T[]; truncated: boolean } {
  return rows.length > ACCOUNT_DATA_ROW_LIMIT
    ? { rows: rows.slice(0, ACCOUNT_DATA_ROW_LIMIT), truncated: true }
    : { rows, truncated: false };
}

/** Shape the rows into the public report. Returns null when the account no longer exists. */
export function buildAccountDataReport(rows: AccountDataRows, now: Date = new Date()): AccountDataReport | null {
  if (!rows.account) return null;
  const sessions = cap(rows.sessions);
  const movement = cap(rows.movementSessions);
  const events = cap(rows.securityEvents);
  return {
    generatedAt: now.toISOString(),
    account: { id: rows.account.id, status: rows.account.status, createdAt: rows.account.createdAt.toISOString() },
    signInMethods: rows.signInMethods.map((m) => ({
      provider: m.provider,
      email: m.normalizedEmail,
      createdAt: m.createdAt.toISOString(),
      lastAuthenticatedAt: iso(m.lastAuthenticatedAt),
    })),
    sessions: sessions.rows.map((s) => ({
      deviceLabel: s.deviceLabel,
      status: s.status,
      issuedAt: s.issuedAt.toISOString(),
      lastUsedAt: iso(s.lastUsedAt),
      expiresAt: s.expiresAt.toISOString(),
      revokedAt: iso(s.revokedAt),
    })),
    wallets: rows.wallets.map((w) => ({
      address: w.addressChecksum ?? w.addressCanonical,
      walletType: w.walletType,
      ownershipStatus: w.ownershipStatus,
      createdAt: w.createdAt.toISOString(),
    })),
    movementSessions: movement.rows.map((m) => ({
      clientSessionId: m.clientSessionId,
      status: m.status,
      distanceMeters: m.distanceMeters,
      durationSeconds: m.durationSeconds,
      movementMode: m.movementMode,
      startTime: new Date(m.startTime).toISOString(),
      endTime: new Date(m.endTime).toISOString(),
      pausedMs: m.pausedMs,
      mapCellsCrossed: m.traversedHexIds ?? [],
      sealed: m.sealed,
      createdAt: m.createdAt.toISOString(),
    })),
    securityEvents: events.rows.map((e) => ({ eventType: e.eventType, createdAt: e.createdAt.toISOString() })),
    truncated: { sessions: sessions.truncated, movementSessions: movement.truncated, securityEvents: events.truncated },
    sharedWith: DATA_PROCESSORS,
    heldElsewhere: DATA_HELD_ELSEWHERE,
    contact: PRIVACY_CONTACT,
  };
}

export function createDrizzleAccountDataStore(db: Db): AccountDataStore {
  const limit = ACCOUNT_DATA_ROW_LIMIT + 1;
  return {
    async collect(userId) {
      // One snapshot: a deletion or sign-in committing mid-report cannot leave
      // it half old, half new.
      return db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: users.id, status: users.status, createdAt: users.createdAt })
        .from(users)
        .where(eq(users.id, userId));
      if (!account) return { account: null, signInMethods: [], sessions: [], wallets: [], movementSessions: [], securityEvents: [] };
      const signInMethods = await tx
        .select({
          provider: authIdentities.provider,
          normalizedEmail: authIdentities.normalizedEmail,
          createdAt: authIdentities.createdAt,
          lastAuthenticatedAt: authIdentities.lastAuthenticatedAt,
        })
        .from(authIdentities)
        .where(eq(authIdentities.userId, userId))
        .orderBy(authIdentities.createdAt);
      const sessions = await tx
        .select({
          deviceLabel: authSessions.deviceLabel,
          status: authSessions.status,
          issuedAt: authSessions.issuedAt,
          lastUsedAt: authSessions.lastUsedAt,
          expiresAt: authSessions.expiresAt,
          revokedAt: authSessions.revokedAt,
        })
        .from(authSessions)
        .where(eq(authSessions.userId, userId))
        .orderBy(desc(authSessions.issuedAt))
        .limit(limit);
      const walletRows = await tx
        .select({
          addressChecksum: wallets.addressChecksum,
          addressCanonical: wallets.addressCanonical,
          walletType: wallets.walletType,
          ownershipStatus: wallets.ownershipStatus,
          createdAt: wallets.createdAt,
        })
        .from(wallets)
        .where(eq(wallets.userId, userId))
        .orderBy(wallets.createdAt);
      const movementSessions = await tx
        .select({
          clientSessionId: movementVerifications.clientSessionId,
          status: movementVerifications.status,
          distanceMeters: movementVerifications.distanceMeters,
          durationSeconds: movementVerifications.durationSeconds,
          movementMode: movementVerifications.movementMode,
          startTime: movementVerifications.startTime,
          endTime: movementVerifications.endTime,
          pausedMs: movementVerifications.pausedMs,
          traversedHexIds: movementVerifications.traversedHexIds,
          sealed: movementVerifications.sealed,
          createdAt: movementVerifications.createdAt,
        })
        .from(movementVerifications)
        .where(eq(movementVerifications.userId, userId))
        .orderBy(desc(movementVerifications.createdAt))
        .limit(limit);
      const securityEvents = await tx
        .select({ eventType: securityAuditEvents.eventType, createdAt: securityAuditEvents.createdAt })
        .from(securityAuditEvents)
        .where(eq(securityAuditEvents.userId, userId))
        .orderBy(desc(securityAuditEvents.createdAt))
        .limit(limit);
      return { account, signInMethods, sessions, wallets: walletRows, movementSessions, securityEvents };
      }, { isolationLevel: "repeatable read", accessMode: "read only" });
    },
  };
}
