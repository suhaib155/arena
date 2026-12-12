/**
 * PostgreSQL AdminStore. Each change that has to be all-or-nothing (a ban
 * with its sign-out, a role change with the last-owner check, an audit entry
 * with its place in the hash chain) runs in one transaction with row locks.
 */
import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Db } from "../db/client.js";
import { accountCapacity, authIdentities, authSessions, legalConsents, securityAuditEvents, users, wallets } from "../db/identity.schema.js";
import { movementVerifications } from "../db/movement.schema.js";
import { adminAuditLog, adminFlags, adminMembers, adminRecoveryCodes, adminSessions, runReviews, userModeration } from "../db/admin.schema.js";
import { AUDIT_GENESIS_HASH, auditEntryHash, type StoredAuditEntry } from "./auditChain.js";
import { isAdminRole, type AdminRole } from "./permissions.js";
import {
  FLAG_KEYS, LastOwnerError,
  type AdminSessionRecord, type AdminStore, type ConsentRecord, type FlagKey, type FlagRecord, type MemberRecord,
  type ModerationRecord, type PlayerSummary, type RunRecord,
} from "./store.js";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Exec = Db | Tx;

/** Fixed key for the advisory lock that serialises audit appends. */
const AUDIT_LOCK_KEY = 7_204_311;

function toMember(row: typeof adminMembers.$inferSelect): MemberRecord {
  return {
    userId: row.userId,
    role: isAdminRole(row.role) ? row.role : "viewer",
    totpSecretSealed: row.totpSecretSealed,
    totpEnabledAt: row.totpEnabledAt,
    totpLastStep: row.totpLastStep,
    failedAttempts: row.failedAttempts,
    lockedUntil: row.lockedUntil,
    addedBy: row.addedBy,
    createdAt: row.createdAt,
    disabledAt: row.disabledAt,
  };
}

function toAudit(row: typeof adminAuditLog.$inferSelect): StoredAuditEntry {
  return {
    seq: Number(row.seq), at: row.occurredAt, actorUserId: row.actorUserId, actorRole: row.actorRole, action: row.action,
    targetType: row.targetType, targetId: row.targetId, reason: row.reason, outcome: row.outcome, metadata: row.metadata ?? null,
    prevHash: row.prevHash, entryHash: row.entryHash,
  };
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function createDrizzleAdminStore(db: Db): AdminStore {
  async function summaries(exec: Exec, ids: string[]): Promise<PlayerSummary[]> {
    if (ids.length === 0) return [];
    const userRows = await exec.select().from(users).where(inArray(users.id, ids));
    const idRows = await exec.select({ userId: authIdentities.userId, provider: authIdentities.provider, email: authIdentities.normalizedEmail })
      .from(authIdentities).where(and(inArray(authIdentities.userId, ids), isNull(authIdentities.revokedAt)));
    const modRows = await exec.select().from(userModeration).where(inArray(userModeration.userId, ids));
    const memberRows = await exec.select({ userId: adminMembers.userId, role: adminMembers.role }).from(adminMembers)
      .where(and(inArray(adminMembers.userId, ids), isNull(adminMembers.disabledAt)));
    const order = new Map(ids.map((id, i) => [id, i]));
    return userRows
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      .map((u) => {
        const mine = idRows.filter((r) => r.userId === u.id);
        const mod = modRows.find((r) => r.userId === u.id);
        const member = memberRows.find((r) => r.userId === u.id);
        return {
          userId: u.id,
          status: u.status,
          createdAt: u.createdAt,
          email: mine.find((r) => r.email)?.email ?? null,
          providers: [...new Set(mine.map((r) => r.provider))],
          moderation: mod ? { state: mod.state, reason: mod.reason, until: mod.until, setBy: mod.setBy, setAt: mod.setAt } : null,
          adminRole: member && isAdminRole(member.role) ? member.role : null,
        };
      });
  }

  /** Disable + security version bump + end every player session, in `tx`. */
  async function signOutEverywhere(tx: Tx, userId: string, now: Date, disable: boolean): Promise<number> {
    await tx.update(users).set({
      securityVersion: sql`${users.securityVersion} + 1`,
      updatedAt: now,
      ...(disable ? { status: "disabled" as const, disabledAt: now } : {}),
    }).where(eq(users.id, userId));
    const revoked = await tx.update(authSessions)
      .set({ status: "revoked", revokedAt: now, revocationReason: "security_version_bump" })
      .where(and(eq(authSessions.userId, userId), eq(authSessions.status, "active"), isNull(authSessions.revokedAt)))
      .returning({ id: authSessions.id });
    return revoked.length;
  }

  async function lockOwners(tx: Tx) {
    return tx.select({ userId: adminMembers.userId }).from(adminMembers)
      .where(and(eq(adminMembers.role, "owner"), isNull(adminMembers.disabledAt))).for("update");
  }

  async function runsWhere(exec: Exec, where: ReturnType<typeof and> | undefined, limit: number): Promise<RunRecord[]> {
    const rows = await exec.select({ run: movementVerifications, review: runReviews }).from(movementVerifications)
      .leftJoin(runReviews, eq(runReviews.verificationId, movementVerifications.id))
      .where(where).orderBy(desc(movementVerifications.createdAt)).limit(limit);
    return rows.map(({ run, review }) => ({
      id: run.id, userId: run.userId, status: run.status, distanceMeters: run.distanceMeters, durationSeconds: run.durationSeconds,
      confidence: run.confidence, riskFlags: run.riskFlags ?? [], rejectionReasons: run.rejectionReasons ?? [], movementMode: run.movementMode ?? null,
      startTime: run.startTime, endTime: run.endTime, createdAt: run.createdAt,
      review: review ? { decision: review.decision, reason: review.reason, reviewedBy: review.reviewedBy, reviewedAt: review.reviewedAt } : null,
    }));
  }

  return {
    async getMember(userId) {
      const [row] = await db.select().from(adminMembers).where(eq(adminMembers.userId, userId)).limit(1);
      return row ? toMember(row) : null;
    },
    async getPlayerState(userId) {
      const [row] = await db.select({ status: users.status, securityVersion: users.securityVersion }).from(users).where(eq(users.id, userId)).limit(1);
      return row ?? null;
    },
    async savePendingTotp(userId, sealed) {
      await db.update(adminMembers).set({ totpSecretSealed: sealed, totpLastStep: null, updatedAt: new Date() })
        .where(and(eq(adminMembers.userId, userId), isNull(adminMembers.totpEnabledAt)));
    },
    async acceptTotpStep(userId, step, now, enable) {
      const rows = await db.update(adminMembers)
        .set({ totpLastStep: step, failedAttempts: 0, updatedAt: now, ...(enable ? { totpEnabledAt: now } : {}) })
        .where(and(eq(adminMembers.userId, userId), sql`(${adminMembers.totpLastStep} IS NULL OR ${adminMembers.totpLastStep} < ${step})`))
        .returning({ userId: adminMembers.userId });
      return rows.length === 1;
    },
    async recordTotpFailure(userId, lockAt, lockUntil) {
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ n: adminMembers.failedAttempts }).from(adminMembers).where(eq(adminMembers.userId, userId)).for("update");
        if (!row) return 0;
        const count = row.n + 1;
        await tx.update(adminMembers)
          .set(count >= lockAt ? { failedAttempts: 0, lockedUntil: lockUntil, updatedAt: new Date() } : { failedAttempts: count, updatedAt: new Date() })
          .where(eq(adminMembers.userId, userId));
        return count;
      });
    },
    async clearTotpFailures(userId) {
      await db.update(adminMembers).set({ failedAttempts: 0 }).where(eq(adminMembers.userId, userId));
    },
    async replaceRecoveryCodes(userId, hashes) {
      await db.transaction(async (tx) => {
        await tx.delete(adminRecoveryCodes).where(eq(adminRecoveryCodes.userId, userId));
        if (hashes.length) await tx.insert(adminRecoveryCodes).values(hashes.map((codeHash) => ({ id: randomUUID(), userId, codeHash })));
      });
    },
    async useRecoveryCode(userId, hash, now) {
      const rows = await db.update(adminRecoveryCodes).set({ usedAt: now })
        .where(and(eq(adminRecoveryCodes.userId, userId), eq(adminRecoveryCodes.codeHash, hash), isNull(adminRecoveryCodes.usedAt)))
        .returning({ id: adminRecoveryCodes.id });
      return rows.length === 1;
    },
    async countUnusedRecoveryCodes(userId) {
      const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(adminRecoveryCodes)
        .where(and(eq(adminRecoveryCodes.userId, userId), isNull(adminRecoveryCodes.usedAt)));
      return row?.n ?? 0;
    },

    async createSession(s: AdminSessionRecord) {
      await db.insert(adminSessions).values(s);
    },
    async findSessionByTokenHash(hash) {
      const [row] = await db.select().from(adminSessions).where(eq(adminSessions.tokenHash, hash)).limit(1);
      return row ?? null;
    },
    async activateSession(id, newTokenHash, now, expiresAt) {
      await db.update(adminSessions).set({ state: "active", tokenHash: newTokenHash, lastSeenAt: now, stepUpAt: now, expiresAt })
        .where(and(eq(adminSessions.id, id), eq(adminSessions.state, "pending"), isNull(adminSessions.revokedAt)));
    },
    async touchSession(id, now) {
      await db.update(adminSessions).set({ lastSeenAt: now }).where(eq(adminSessions.id, id));
    },
    async setStepUp(id, now) {
      await db.update(adminSessions).set({ stepUpAt: now }).where(eq(adminSessions.id, id));
    },
    async revokeSession(id, now) {
      await db.update(adminSessions).set({ revokedAt: now }).where(and(eq(adminSessions.id, id), isNull(adminSessions.revokedAt)));
    },
    async revokeMemberSessions(userId, now) {
      const rows = await db.update(adminSessions).set({ revokedAt: now })
        .where(and(eq(adminSessions.userId, userId), isNull(adminSessions.revokedAt))).returning({ id: adminSessions.id });
      return rows.length;
    },

    async appendAudit(e) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`);
        const [last] = await tx.select({ seq: adminAuditLog.seq, entryHash: adminAuditLog.entryHash }).from(adminAuditLog).orderBy(desc(adminAuditLog.seq)).limit(1);
        const content = {
          seq: (last ? Number(last.seq) : 0) + 1, at: e.at.toISOString(), actorUserId: e.actorUserId, actorRole: e.actorRole, action: e.action,
          targetType: e.targetType, targetId: e.targetId, reason: e.reason, outcome: e.outcome, metadata: e.metadata,
        };
        const prevHash = last?.entryHash ?? AUDIT_GENESIS_HASH;
        const entryHash = auditEntryHash(prevHash, content);
        await tx.insert(adminAuditLog).values({
          seq: content.seq, occurredAt: content.at, actorUserId: content.actorUserId, actorRole: content.actorRole, action: content.action,
          targetType: content.targetType, targetId: content.targetId, reason: content.reason, outcome: content.outcome, metadata: content.metadata,
          prevHash, entryHash,
        });
        return { ...content, prevHash, entryHash };
      });
    },
    async listAudit({ limit, beforeSeq, targetId }) {
      const rows = await db.select().from(adminAuditLog)
        .where(and(beforeSeq === null ? undefined : lt(adminAuditLog.seq, beforeSeq), targetId === null ? undefined : eq(adminAuditLog.targetId, targetId)))
        .orderBy(desc(adminAuditLog.seq)).limit(limit);
      return rows.map(toAudit);
    },
    async allAudit() {
      return (await db.select().from(adminAuditLog).orderBy(adminAuditLog.seq)).map(toAudit);
    },

    async dashboard(now, version) {
      const one = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
      const count = sql<number>`count(*)::int`;
      const dayAgo = new Date(now.getTime() - 86_400_000);
      return {
        players: await one(db.select({ n: count }).from(users)),
        activePlayers: await one(db.select({ n: count }).from(users).where(eq(users.status, "active"))),
        suspended: await one(db.select({ n: count }).from(userModeration).where(eq(userModeration.state, "suspended"))),
        banned: await one(db.select({ n: count }).from(userModeration).where(eq(userModeration.state, "banned"))),
        runsLast24h: await one(db.select({ n: count }).from(movementVerifications).where(sql`${movementVerifications.createdAt} >= ${dayAgo}`)),
        flaggedRunsToReview: await one(db.select({ n: count }).from(movementVerifications)
          .leftJoin(runReviews, eq(runReviews.verificationId, movementVerifications.id))
          .where(and(eq(movementVerifications.status, "verified"), sql`cardinality(${movementVerifications.riskFlags}) > 0`, isNull(runReviews.verificationId)))),
        admins: await one(db.select({ n: count }).from(adminMembers).where(isNull(adminMembers.disabledAt))),
        consentsCurrentVersion: await one(db.select({ n: count }).from(legalConsents).where(eq(legalConsents.documentVersion, version))),
      };
    },
    async searchPlayers(query, limit) {
      const q = query.trim().toLowerCase().slice(0, 120);
      let ids: string[];
      if (!q) {
        ids = (await db.select({ id: users.id }).from(users).orderBy(desc(users.createdAt)).limit(limit)).map((r) => r.id);
      } else {
        const like = `%${escapeLike(q)}%`;
        const result = await db.execute<{ id: string }>(sql`
          SELECT id FROM (
            SELECT ${users.id} AS id FROM ${users} WHERE ${users.id} LIKE ${`${escapeLike(q)}%`}
            UNION SELECT ${authIdentities.userId} FROM ${authIdentities} WHERE ${authIdentities.normalizedEmail} LIKE ${like} AND ${authIdentities.revokedAt} IS NULL
            UNION SELECT ${wallets.userId} FROM ${wallets} WHERE ${wallets.addressCanonical} = ${q}
          ) found LIMIT ${limit}`);
        ids = result.rows.map((r) => r.id);
      }
      return summaries(db, ids);
    },
    async getPlayer(userId, version) {
      const [summary] = await summaries(db, [userId]);
      if (!summary) return null;
      const now = new Date();
      const [sessions] = await db.select({ n: sql<number>`count(*)::int`, last: sql<Date | null>`max(${authSessions.lastUsedAt})` }).from(authSessions)
        .where(and(eq(authSessions.userId, userId), eq(authSessions.status, "active"), isNull(authSessions.revokedAt), sql`${authSessions.expiresAt} > ${now}`));
      const [runs] = await db.select({
        total: sql<number>`count(*)::int`,
        verified: sql<number>`count(*) FILTER (WHERE ${movementVerifications.status} = 'verified')::int`,
        rejected: sql<number>`count(*) FILTER (WHERE ${movementVerifications.status} = 'rejected')::int`,
        flagged: sql<number>`count(*) FILTER (WHERE cardinality(${movementVerifications.riskFlags}) > 0)::int`,
      }).from(movementVerifications).where(eq(movementVerifications.userId, userId));
      const [consent] = await db.select().from(legalConsents).where(and(eq(legalConsents.userId, userId), eq(legalConsents.documentVersion, version))).limit(1);
      return {
        ...summary,
        activeSessions: sessions?.n ?? 0,
        lastSeenAt: sessions?.last ? new Date(sessions.last) : null,
        runs: { total: runs?.total ?? 0, verified: runs?.verified ?? 0, rejected: runs?.rejected ?? 0, flagged: runs?.flagged ?? 0 },
        consent: consent ? { userId, documentVersion: consent.documentVersion, ageConfirmed: consent.ageConfirmed, motionSensors: consent.motionSensors, acceptedAt: consent.acceptedAt, updatedAt: consent.updatedAt } : null,
      };
    },
    async setModeration(userId, record: ModerationRecord, now) {
      return db.transaction(async (tx) => {
        const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
        if (!u) return false;
        await tx.insert(userModeration).values({ userId, ...record })
          .onConflictDoUpdate({ target: userModeration.userId, set: { state: record.state, reason: record.reason, until: record.until, setBy: record.setBy, setAt: record.setAt } });
        await signOutEverywhere(tx, userId, now, true);
        return true;
      });
    },
    async clearModeration(userId, now) {
      return db.transaction(async (tx) => {
        const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
        if (!u) return false;
        await tx.delete(userModeration).where(eq(userModeration.userId, userId));
        await tx.update(users).set({ status: "active", disabledAt: null, updatedAt: now }).where(eq(users.id, userId));
        return true;
      });
    },
    async revokePlayerSessions(userId, now) {
      return db.transaction(async (tx) => {
        const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
        if (!u) return 0;
        return signOutEverywhere(tx, userId, now, false);
      });
    },
    async exportPlayer(userId) {
      const [account] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!account) return null;
      return {
        account,
        signInMethods: await db.select({
          provider: authIdentities.provider, email: authIdentities.normalizedEmail, verificationStatus: authIdentities.verificationStatus,
          createdAt: authIdentities.createdAt, lastAuthenticatedAt: authIdentities.lastAuthenticatedAt, revokedAt: authIdentities.revokedAt,
        }).from(authIdentities).where(eq(authIdentities.userId, userId)),
        // Device list only: no token hashes.
        devices: await db.select({
          deviceLabel: authSessions.deviceLabel, status: authSessions.status, issuedAt: authSessions.issuedAt, expiresAt: authSessions.expiresAt,
          lastUsedAt: authSessions.lastUsedAt, revokedAt: authSessions.revokedAt,
        }).from(authSessions).where(eq(authSessions.userId, userId)),
        wallets: await db.select({ address: wallets.addressChecksum, walletType: wallets.walletType, createdAt: wallets.createdAt, revokedAt: wallets.revokedAt })
          .from(wallets).where(eq(wallets.userId, userId)),
        consents: await db.select({
          documentVersion: legalConsents.documentVersion, ageConfirmed: legalConsents.ageConfirmed, motionSensors: legalConsents.motionSensors,
          acceptedAt: legalConsents.acceptedAt, updatedAt: legalConsents.updatedAt,
        }).from(legalConsents).where(eq(legalConsents.userId, userId)),
        runs: await db.select().from(movementVerifications).where(eq(movementVerifications.userId, userId)),
        moderation: await db.select().from(userModeration).where(eq(userModeration.userId, userId)),
        securityEvents: await db.select({ eventType: securityAuditEvents.eventType, createdAt: securityAuditEvents.createdAt, metadata: securityAuditEvents.metadata })
          .from(securityAuditEvents).where(eq(securityAuditEvents.userId, userId)),
      };
    },
    async liftExpiredSuspensions(now) {
      return db.transaction(async (tx) => {
        const due = await tx.select({ userId: userModeration.userId }).from(userModeration)
          .where(and(eq(userModeration.state, "suspended"), sql`${userModeration.until} <= ${now}`)).for("update");
        if (due.length === 0) return 0;
        const ids = due.map((d) => d.userId);
        await tx.delete(userModeration).where(inArray(userModeration.userId, ids));
        await tx.update(users).set({ status: "active", disabledAt: null, updatedAt: now }).where(inArray(users.id, ids));
        return ids.length;
      });
    },

    async listRuns(f) {
      return runsWhere(db, and(
        f.flaggedOnly ? sql`cardinality(${movementVerifications.riskFlags}) > 0` : undefined,
        f.unreviewedOnly ? isNull(runReviews.verificationId) : undefined,
        f.userId ? eq(movementVerifications.userId, f.userId) : undefined,
      ), f.limit);
    },
    async getRun(id) {
      return (await runsWhere(db, and(eq(movementVerifications.id, id)), 1))[0] ?? null;
    },
    async reviewRun(id, decision, reason, by, now) {
      return db.transaction(async (tx) => {
        const [run] = await tx.select({ id: movementVerifications.id, status: movementVerifications.status }).from(movementVerifications)
          .where(eq(movementVerifications.id, id)).for("update");
        if (!run) return null;
        const inserted = await tx.insert(runReviews).values({ verificationId: id, decision, reason, previousStatus: run.status, reviewedBy: by, reviewedAt: now })
          .onConflictDoNothing().returning({ id: runReviews.verificationId });
        if (inserted.length === 0) return "reviewed" as const;
        if (decision === "voided") {
          await tx.update(movementVerifications).set({
            status: "rejected",
            rejectionReasons: sql`array_append(coalesce(${movementVerifications.rejectionReasons}, '{}'::text[]), 'voided_by_review')`,
          }).where(eq(movementVerifications.id, id));
        }
        return (await runsWhere(tx, and(eq(movementVerifications.id, id)), 1))[0] ?? null;
      });
    },

    async listConsents(userId, limit) {
      const rows = await db.select().from(legalConsents)
        .where(userId ? eq(legalConsents.userId, userId) : undefined).orderBy(desc(legalConsents.updatedAt)).limit(limit);
      return rows.map((r): ConsentRecord => ({ userId: r.userId, documentVersion: r.documentVersion, ageConfirmed: r.ageConfirmed, motionSensors: r.motionSensors, acceptedAt: r.acceptedAt, updatedAt: r.updatedAt }));
    },

    async listMembers() {
      return (await db.select().from(adminMembers).orderBy(adminMembers.createdAt)).map(toMember);
    },
    async upsertMember(userId, role: AdminRole, addedBy, now) {
      return db.transaction(async (tx) => {
        const owners = await lockOwners(tx);
        const [player] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
        if (!player) return "no_player" as const;
        const [existing] = await tx.select().from(adminMembers).where(eq(adminMembers.userId, userId)).for("update");
        if (existing && !existing.disabledAt) {
          if (existing.role === "owner" && role !== "owner" && owners.filter((o) => o.userId !== userId).length === 0) throw new LastOwnerError();
          await tx.update(adminMembers).set({ role, updatedAt: now }).where(eq(adminMembers.userId, userId));
          return "changed" as const;
        }
        if (existing) {
          // Re-added after removal: starts again, including two-step enrolment.
          await tx.update(adminMembers).set({
            role, addedBy, disabledAt: null, totpSecretSealed: null, totpEnabledAt: null, totpLastStep: null, failedAttempts: 0, lockedUntil: null, updatedAt: now,
          }).where(eq(adminMembers.userId, userId));
          await tx.delete(adminRecoveryCodes).where(eq(adminRecoveryCodes.userId, userId));
        } else {
          await tx.insert(adminMembers).values({ userId, role, addedBy, createdAt: now, updatedAt: now });
        }
        return "added" as const;
      });
    },
    async disableMember(userId, now) {
      return db.transaction(async (tx) => {
        const owners = await lockOwners(tx);
        const [existing] = await tx.select().from(adminMembers).where(eq(adminMembers.userId, userId)).for("update");
        if (!existing || existing.disabledAt) return false;
        if (existing.role === "owner" && owners.filter((o) => o.userId !== userId).length === 0) throw new LastOwnerError();
        await tx.update(adminMembers).set({ disabledAt: now, totpSecretSealed: null, totpEnabledAt: null, totpLastStep: null, updatedAt: now })
          .where(eq(adminMembers.userId, userId));
        await tx.delete(adminRecoveryCodes).where(eq(adminRecoveryCodes.userId, userId));
        await tx.update(adminSessions).set({ revokedAt: now }).where(and(eq(adminSessions.userId, userId), isNull(adminSessions.revokedAt)));
        return true;
      });
    },
    async resetMemberTotp(userId, now) {
      return db.transaction(async (tx) => {
        const rows = await tx.update(adminMembers)
          .set({ totpSecretSealed: null, totpEnabledAt: null, totpLastStep: null, failedAttempts: 0, lockedUntil: null, updatedAt: now })
          .where(eq(adminMembers.userId, userId)).returning({ id: adminMembers.userId });
        if (rows.length === 0) return false;
        await tx.delete(adminRecoveryCodes).where(eq(adminRecoveryCodes.userId, userId));
        await tx.update(adminSessions).set({ revokedAt: now }).where(and(eq(adminSessions.userId, userId), isNull(adminSessions.revokedAt)));
        return true;
      });
    },

    async listFlags() {
      const rows = await db.select().from(adminFlags);
      return rows.filter((r): r is typeof r & { key: FlagKey } => (FLAG_KEYS as readonly string[]).includes(r.key))
        .map((r): FlagRecord => ({ key: r.key, enabled: r.enabled, updatedBy: r.updatedBy, updatedAt: r.updatedAt }));
    },
    async setFlag(key, enabled, by, now) {
      await db.insert(adminFlags).values({ key, enabled, updatedBy: by, updatedAt: now })
        .onConflictDoUpdate({ target: adminFlags.key, set: { enabled, updatedBy: by, updatedAt: now } });
      return { key, enabled, updatedBy: by, updatedAt: now };
    },
    async getCapacity() {
      const [row] = await db.select({ maxAccounts: accountCapacity.maxAccounts, maxNewPerHour: accountCapacity.maxNewPerHour }).from(accountCapacity).limit(1);
      return row ?? null;
    },
    async setCapacity(value, now) {
      await db.insert(accountCapacity).values({ id: true, ...value, updatedAt: now })
        .onConflictDoUpdate({ target: accountCapacity.id, set: { ...value, updatedAt: now } });
      return { ...value };
    },
  };
}

/** Read one kill switch (used by the movement upload guard). */
export async function readFlag(db: Db, key: FlagKey): Promise<boolean> {
  const [row] = await db.select({ enabled: adminFlags.enabled }).from(adminFlags).where(eq(adminFlags.key, key)).limit(1);
  return row?.enabled === true;
}
