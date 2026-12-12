/**
 * In-memory AdminStore for tests. Mirrors the rules the PostgreSQL store
 * enforces (replay-safe codes, last owner, one review per run, append-only
 * audit chain) so the service's access rules are tested against the same
 * behaviour.
 */
import { AUDIT_GENESIS_HASH, auditEntryHash, type StoredAuditEntry } from "./auditChain.js";
import type { AdminRole } from "./permissions.js";
import {
  LastOwnerError,
  type AdminSessionRecord, type AdminStore, type CapacityRecord, type ConsentRecord, type FlagKey, type FlagRecord,
  type MemberRecord, type ModerationRecord, type PlayerSummary, type RunRecord,
} from "./store.js";

export interface MemoryPlayer {
  userId: string;
  status: "active" | "disabled";
  securityVersion: number;
  createdAt: Date;
  email: string | null;
  providers: string[];
  activeSessions: number;
}

export class MemoryAdminStore implements AdminStore {
  players = new Map<string, MemoryPlayer>();
  members = new Map<string, MemberRecord>();
  sessions = new Map<string, AdminSessionRecord>();
  recovery: { userId: string; hash: string; usedAt: Date | null }[] = [];
  audit: StoredAuditEntry[] = [];
  moderation = new Map<string, ModerationRecord>();
  runs = new Map<string, RunRecord>();
  consents: ConsentRecord[] = [];
  flags = new Map<FlagKey, FlagRecord>([["movement_uploads_paused", { key: "movement_uploads_paused", enabled: false, updatedBy: null, updatedAt: new Date(0) }]]);
  capacity: CapacityRecord | null = { maxAccounts: 1000, maxNewPerHour: 50 };
  erased: string[] = [];

  addPlayer(p: Partial<MemoryPlayer> & { userId: string }): MemoryPlayer {
    const player: MemoryPlayer = { status: "active", securityVersion: 0, createdAt: new Date(0), email: null, providers: ["supabase"], activeSessions: 1, ...p };
    this.players.set(player.userId, player);
    return player;
  }

  addMember(userId: string, role: AdminRole): MemberRecord {
    const m: MemberRecord = { userId, role, totpSecretSealed: null, totpEnabledAt: null, totpLastStep: null, failedAttempts: 0, lockedUntil: null, addedBy: null, createdAt: new Date(0), disabledAt: null };
    this.members.set(userId, m);
    return m;
  }

  async getMember(userId: string) { return this.members.get(userId) ?? null; }
  async getPlayerState(userId: string) {
    const p = this.players.get(userId);
    return p ? { status: p.status, securityVersion: p.securityVersion } : null;
  }
  async savePendingTotp(userId: string, sealed: string) {
    const m = this.members.get(userId);
    if (m && !m.totpEnabledAt) { m.totpSecretSealed = sealed; m.totpLastStep = null; }
  }
  async acceptTotpStep(userId: string, step: number, now: Date, enable: boolean) {
    const m = this.members.get(userId);
    if (!m || (m.totpLastStep !== null && m.totpLastStep >= step)) return false;
    m.totpLastStep = step;
    m.failedAttempts = 0;
    if (enable) m.totpEnabledAt = now;
    return true;
  }
  async recordTotpFailure(userId: string, lockAt: number, lockUntil: Date) {
    const m = this.members.get(userId);
    if (!m) return 0;
    const count = m.failedAttempts + 1;
    if (count >= lockAt) { m.lockedUntil = lockUntil; m.failedAttempts = 0; } else m.failedAttempts = count;
    return count;
  }
  async clearTotpFailures(userId: string) { const m = this.members.get(userId); if (m) m.failedAttempts = 0; }
  async replaceRecoveryCodes(userId: string, hashes: string[]) {
    this.recovery = this.recovery.filter((r) => r.userId !== userId).concat(hashes.map((hash) => ({ userId, hash, usedAt: null })));
  }
  async useRecoveryCode(userId: string, hash: string, now: Date) {
    const r = this.recovery.find((x) => x.userId === userId && x.hash === hash && x.usedAt === null);
    if (!r) return false;
    r.usedAt = now;
    return true;
  }
  async countUnusedRecoveryCodes(userId: string) { return this.recovery.filter((r) => r.userId === userId && !r.usedAt).length; }

  async createSession(s: AdminSessionRecord) { this.sessions.set(s.id, { ...s }); }
  async findSessionByTokenHash(hash: string) { return [...this.sessions.values()].find((s) => s.tokenHash === hash) ?? null; }
  async activateSession(id: string, newTokenHash: string, now: Date, expiresAt: Date) {
    const s = this.sessions.get(id);
    if (s) Object.assign(s, { state: "active", tokenHash: newTokenHash, lastSeenAt: now, stepUpAt: now, expiresAt });
  }
  async touchSession(id: string, now: Date) { const s = this.sessions.get(id); if (s) s.lastSeenAt = now; }
  async setStepUp(id: string, now: Date) { const s = this.sessions.get(id); if (s) s.stepUpAt = now; }
  async revokeSession(id: string, now: Date) { const s = this.sessions.get(id); if (s && !s.revokedAt) s.revokedAt = now; }
  async revokeMemberSessions(userId: string, now: Date) {
    let n = 0;
    for (const s of this.sessions.values()) if (s.userId === userId && !s.revokedAt) { s.revokedAt = now; n++; }
    return n;
  }

  async appendAudit(e: Parameters<AdminStore["appendAudit"]>[0]) {
    const prev = this.audit.at(-1);
    const content = { seq: (prev?.seq ?? 0) + 1, at: e.at.toISOString(), actorUserId: e.actorUserId, actorRole: e.actorRole, action: e.action, targetType: e.targetType, targetId: e.targetId, reason: e.reason, outcome: e.outcome, metadata: e.metadata };
    const prevHash = prev?.entryHash ?? AUDIT_GENESIS_HASH;
    const entry = { ...content, prevHash, entryHash: auditEntryHash(prevHash, content) };
    this.audit.push(entry);
    return entry;
  }
  async listAudit(o: { limit: number; beforeSeq: number | null; targetId: string | null }) {
    return this.audit.filter((e) => (o.beforeSeq === null || e.seq < o.beforeSeq) && (o.targetId === null || e.targetId === o.targetId)).reverse().slice(0, o.limit);
  }
  async allAudit() { return [...this.audit]; }

  private summary(p: MemoryPlayer): PlayerSummary {
    const m = this.members.get(p.userId);
    return { userId: p.userId, status: p.status, createdAt: p.createdAt, email: p.email, providers: p.providers, moderation: this.moderation.get(p.userId) ?? null, adminRole: m && !m.disabledAt ? m.role : null };
  }
  async dashboard(now: Date, version: string) {
    const players = [...this.players.values()];
    const mods = [...this.moderation.values()];
    const runs = [...this.runs.values()];
    return {
      players: players.length,
      activePlayers: players.filter((p) => p.status === "active").length,
      suspended: mods.filter((m) => m.state === "suspended").length,
      banned: mods.filter((m) => m.state === "banned").length,
      runsLast24h: runs.filter((r) => now.getTime() - r.createdAt.getTime() < 86_400_000).length,
      flaggedRunsToReview: runs.filter((r) => r.riskFlags.length > 0 && !r.review && r.status === "verified").length,
      admins: [...this.members.values()].filter((m) => !m.disabledAt).length,
      consentsCurrentVersion: this.consents.filter((c) => c.documentVersion === version).length,
    };
  }
  async searchPlayers(q: string, limit: number) {
    const needle = q.trim().toLowerCase();
    return [...this.players.values()].filter((p) => !needle || p.userId.startsWith(needle) || (p.email ?? "").includes(needle)).slice(0, limit).map((p) => this.summary(p));
  }
  async getPlayer(userId: string, version: string) {
    const p = this.players.get(userId);
    if (!p) return null;
    const runs = [...this.runs.values()].filter((r) => r.userId === userId);
    return {
      ...this.summary(p), activeSessions: p.activeSessions, lastSeenAt: null,
      runs: { total: runs.length, verified: runs.filter((r) => r.status === "verified").length, rejected: runs.filter((r) => r.status === "rejected").length, flagged: runs.filter((r) => r.riskFlags.length > 0).length },
      consent: this.consents.find((c) => c.userId === userId && c.documentVersion === version) ?? null,
    };
  }
  async setModeration(userId: string, record: ModerationRecord) {
    const p = this.players.get(userId);
    if (!p) return false;
    this.moderation.set(userId, record);
    p.status = "disabled"; p.securityVersion++; p.activeSessions = 0;
    return true;
  }
  async clearModeration(userId: string) {
    const p = this.players.get(userId);
    if (!p) return false;
    this.moderation.delete(userId);
    p.status = "active";
    return true;
  }
  async revokePlayerSessions(userId: string) {
    const p = this.players.get(userId);
    if (!p) return 0;
    const n = p.activeSessions; p.activeSessions = 0; p.securityVersion++;
    return n;
  }
  async exportPlayer(userId: string) {
    const p = this.players.get(userId);
    if (!p) return null;
    return { account: { ...p }, runs: [...this.runs.values()].filter((r) => r.userId === userId), consents: this.consents.filter((c) => c.userId === userId) };
  }
  async liftExpiredSuspensions(now: Date) {
    let n = 0;
    for (const [userId, m] of this.moderation) {
      if (m.state === "suspended" && m.until && m.until <= now) { await this.clearModeration(userId); n++; }
    }
    return n;
  }

  async listRuns(f: { flaggedOnly: boolean; unreviewedOnly: boolean; userId: string | null; limit: number }) {
    return [...this.runs.values()].filter((r) => (!f.flaggedOnly || r.riskFlags.length > 0) && (!f.unreviewedOnly || !r.review) && (!f.userId || r.userId === f.userId)).slice(0, f.limit);
  }
  async getRun(id: string) { return this.runs.get(id) ?? null; }
  async reviewRun(id: string, decision: "approved" | "voided", reason: string, by: string, now: Date) {
    const r = this.runs.get(id);
    if (!r) return null;
    if (r.review) return "reviewed" as const;
    r.review = { decision, reason, reviewedBy: by, reviewedAt: now };
    if (decision === "voided") { r.status = "rejected"; r.rejectionReasons = [...r.rejectionReasons, "voided_by_review"]; }
    return r;
  }

  async listConsents(userId: string | null, limit: number) { return this.consents.filter((c) => !userId || c.userId === userId).slice(0, limit); }

  async listMembers() { return [...this.members.values()]; }
  private activeOwners(except?: string) { return [...this.members.values()].filter((m) => m.role === "owner" && !m.disabledAt && m.userId !== except).length; }
  async upsertMember(userId: string, role: AdminRole, addedBy: string, now: Date) {
    if (!this.players.has(userId)) return "no_player" as const;
    const m = this.members.get(userId);
    if (m && !m.disabledAt) {
      if (m.role === "owner" && role !== "owner" && this.activeOwners(userId) === 0) throw new LastOwnerError();
      m.role = role;
      return "changed" as const;
    }
    const fresh = this.addMember(userId, role);
    fresh.addedBy = addedBy; fresh.createdAt = now;
    return "added" as const;
  }
  async disableMember(userId: string, now: Date) {
    const m = this.members.get(userId);
    if (!m || m.disabledAt) return false;
    if (m.role === "owner" && this.activeOwners(userId) === 0) throw new LastOwnerError();
    m.disabledAt = now;
    await this.revokeMemberSessions(userId, now);
    return true;
  }
  async resetMemberTotp(userId: string, now: Date) {
    const m = this.members.get(userId);
    if (!m) return false;
    Object.assign(m, { totpSecretSealed: null, totpEnabledAt: null, totpLastStep: null, failedAttempts: 0, lockedUntil: null });
    this.recovery = this.recovery.filter((r) => r.userId !== userId);
    await this.revokeMemberSessions(userId, now);
    return true;
  }

  async listFlags() { return [...this.flags.values()]; }
  async setFlag(key: FlagKey, enabled: boolean, by: string, now: Date) {
    const f = { key, enabled, updatedBy: by, updatedAt: now };
    this.flags.set(key, f);
    return f;
  }
  async getCapacity() { return this.capacity; }
  async setCapacity(v: CapacityRecord) { this.capacity = { ...v }; return this.capacity; }
}
