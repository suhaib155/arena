/**
 * The admin panel's rules: sign-in with two steps, short sessions, a fresh
 * code for dangerous actions, role checks on every call, and an audit entry
 * for every action, allowed or refused.
 *
 * Sign-in:
 *  1. The admin signs in to MovenRun as a player (Google, on the website) and
 *     sends that player access token to /admin/auth/start. The server checks
 *     it exactly as every other route does, then checks the account is an
 *     active admin member. A short "pending" admin session is created.
 *  2. The admin sends a code from their authenticator app (first time: they
 *     add the key shown and confirm a code, and get one-time recovery codes).
 *     Only then is the session made "active", under a NEW token.
 *
 * An active admin session lasts at most ADMIN_SESSION_MAX_MS and ends after
 * ADMIN_IDLE_MS without use. It also ends at once if the member is removed,
 * their role row disappears, the player account is disabled, or its security
 * version changes (signed out everywhere). Roles are read on every request,
 * so a demotion takes effect immediately. Tokens are stored only as keyed
 * hashes, and the panel keeps them in memory only (never in browser storage).
 */
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { AdminError } from "./errors.js";
import { canActOnPlayer, canManageMember, can, permissionsFor, STEP_UP_PERMISSIONS, maskEmail, type AdminPermission, type AdminRole } from "./permissions.js";
import { generateTotpSecret, otpauthUri, verifyTotp } from "./totp.js";
import type { SecretBox } from "./secretBox.js";
import { cleanAuditMetadata, verifyAuditChain } from "./auditChain.js";
import { LastOwnerError, type AdminStore, type FlagKey, type MemberRecord, type PlayerSummary } from "./store.js";

export const ADMIN_PENDING_MS = 5 * 60 * 1000;
export const ADMIN_SESSION_MAX_MS = 60 * 60 * 1000;
export const ADMIN_IDLE_MS = 15 * 60 * 1000;
export const ADMIN_STEP_UP_MS = 5 * 60 * 1000;
export const ADMIN_MAX_CODE_FAILURES = 5;
export const ADMIN_LOCK_MS = 15 * 60 * 1000;
export const RECOVERY_CODE_COUNT = 10;

export interface AdminContext {
  sessionId: string;
  userId: string;
  role: AdminRole;
  stepUpAt: Date | null;
  expiresAt: Date;
}

export interface AdminServiceDeps {
  store: AdminStore;
  /** Null when ADMIN_TOTP_KEY is not set: every admin route then answers admin_not_configured. */
  secretBox: SecretBox | null;
  /** Keyed-hash pepper for admin tokens and recovery codes (the identity session pepper). */
  pepper: string;
  /** Checks a player access token exactly as the rest of the API does. */
  verifyPlayer: (accessToken: string) => Promise<{ userId: string; securityVersion: number }>;
  /** Account erasure (accountDeletion.ts) plus the provider clean-up the app's own delete does. */
  erasePlayer: (userId: string) => Promise<Record<string, number>>;
  currentLegalVersion: string;
  now?: () => Date;
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class AdminService {
  private readonly store: AdminStore;
  private readonly now: () => Date;

  constructor(private readonly deps: AdminServiceDeps) {
    this.store = deps.store;
    this.now = deps.now ?? (() => new Date());
  }

  private box(): SecretBox {
    if (!this.deps.secretBox) throw new AdminError("admin_not_configured");
    return this.deps.secretBox;
  }

  private hash(kind: string, value: string): string {
    return createHmac("sha256", this.deps.pepper).update(`movenrun-admin:${kind}:`).update(value).digest("hex");
  }

  private newToken(): string {
    return randomBytes(32).toString("base64url");
  }

  private async audit(actor: { userId: string | null; role: string | null }, action: string, outcome: "ok" | "denied" | "failed",
    extra: { targetType?: string; targetId?: string; reason?: string; metadata?: Record<string, unknown> } = {}) {
    await this.store.appendAudit({
      at: this.now(),
      actorUserId: actor.userId,
      actorRole: actor.role,
      action,
      targetType: extra.targetType ?? null,
      targetId: extra.targetId ?? null,
      reason: extra.reason ?? null,
      outcome,
      metadata: cleanAuditMetadata(extra.metadata),
    });
  }

  // ======================================================================
  // Sign-in
  // ======================================================================

  async start(playerAccessToken: string) {
    const box = this.box();
    let player: { userId: string; securityVersion: number };
    try {
      player = await this.deps.verifyPlayer(playerAccessToken);
    } catch {
      throw new AdminError("unauthenticated");
    }
    const member = await this.store.getMember(player.userId);
    if (!member || member.disabledAt) {
      await this.audit({ userId: player.userId, role: null }, "sign_in", "denied", { metadata: { why: "not_a_member" } });
      throw new AdminError("not_admin", { accountId: player.userId });
    }
    const now = this.now();
    if (member.lockedUntil && member.lockedUntil > now) throw new AdminError("too_many_attempts");
    const token = this.newToken();
    await this.store.createSession({
      id: randomUUID(),
      userId: member.userId,
      tokenHash: this.hash("session", token),
      state: "pending",
      playerSecurityVersion: player.securityVersion,
      createdAt: now,
      expiresAt: new Date(now.getTime() + ADMIN_PENDING_MS),
      lastSeenAt: now,
      stepUpAt: null,
      revokedAt: null,
    });
    if (!member.totpEnabledAt) {
      const secret = generateTotpSecret();
      await this.store.savePendingTotp(member.userId, box.seal(secret, member.userId));
      return { stage: "enroll" as const, pendingToken: token, secret, otpauthUri: otpauthUri(secret, member.userId.slice(0, 8)) };
    }
    return { stage: "code" as const, pendingToken: token };
  }

  /** Step 2: a code (or, once enrolled, a recovery code) turns a pending session into an active one. */
  async verify(pendingToken: string, input: { code?: string; recoveryCode?: string }) {
    const box = this.box();
    const now = this.now();
    const session = await this.store.findSessionByTokenHash(this.hash("session", pendingToken));
    if (!session || session.state !== "pending" || session.revokedAt || session.expiresAt <= now) throw new AdminError("session_expired");
    const member = await this.store.getMember(session.userId);
    if (!member || member.disabledAt) throw new AdminError("session_expired");
    if (member.lockedUntil && member.lockedUntil > now) throw new AdminError("too_many_attempts");
    const actor = { userId: member.userId, role: member.role };

    const enrolling = !member.totpEnabledAt;
    let ok = false;
    let usedRecovery = false;
    if (input.code && member.totpSecretSealed) {
      const step = verifyTotp(box.open(member.totpSecretSealed, member.userId), input.code, now.getTime(), member.totpLastStep);
      ok = step !== null && (await this.store.acceptTotpStep(member.userId, step, now, enrolling));
    } else if (input.recoveryCode && !enrolling) {
      ok = await this.store.useRecoveryCode(member.userId, this.hash("recovery", normalizeRecoveryCode(input.recoveryCode)), now);
      usedRecovery = ok;
      if (ok) await this.store.clearTotpFailures(member.userId);
    }
    if (!ok) {
      await this.failCode(member, session.id, "sign_in");
      throw new AdminError("code_invalid");
    }

    let recoveryCodes: string[] | undefined;
    if (enrolling) {
      recoveryCodes = this.newRecoveryCodes();
      await this.store.replaceRecoveryCodes(member.userId, recoveryCodes.map((c) => this.hash("recovery", normalizeRecoveryCode(c))));
      await this.audit(actor, "two_step_enrolled", "ok");
    }
    const token = this.newToken();
    const expiresAt = new Date(now.getTime() + ADMIN_SESSION_MAX_MS);
    await this.store.activateSession(session.id, this.hash("session", token), now, expiresAt);
    await this.audit(actor, "sign_in", "ok", { metadata: { via: usedRecovery ? "backup_code" : "authenticator" } });
    return {
      token,
      expiresAt: expiresAt.toISOString(),
      idleMinutes: ADMIN_IDLE_MS / 60000,
      ...(await this.describe({ sessionId: session.id, userId: member.userId, role: member.role, stepUpAt: now, expiresAt })),
      ...(recoveryCodes ? { recoveryCodes } : {}),
    };
  }

  private async failCode(member: MemberRecord, sessionId: string, action: string) {
    const now = this.now();
    const count = await this.store.recordTotpFailure(member.userId, ADMIN_MAX_CODE_FAILURES, new Date(now.getTime() + ADMIN_LOCK_MS));
    if (count >= ADMIN_MAX_CODE_FAILURES) {
      await this.store.revokeMemberSessions(member.userId, now);
      await this.audit({ userId: member.userId, role: member.role }, "locked_out", "denied", { metadata: { failures: count } });
    } else {
      await this.audit({ userId: member.userId, role: member.role }, action, "denied", { metadata: { why: "wrong_code", session: sessionId } });
    }
  }

  private newRecoveryCodes(): string[] {
    return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
      const bytes = randomBytes(10);
      const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join("");
      return `${chars.slice(0, 5)}-${chars.slice(5)}`;
    });
  }

  /** Every admin request: the bearer token must be a live, active admin session. */
  async authenticate(token: string): Promise<AdminContext> {
    this.box();
    const now = this.now();
    const session = await this.store.findSessionByTokenHash(this.hash("session", token));
    if (!session || session.state !== "active" || session.revokedAt) throw new AdminError("unauthenticated");
    if (session.expiresAt <= now || now.getTime() - session.lastSeenAt.getTime() > ADMIN_IDLE_MS) {
      await this.store.revokeSession(session.id, now);
      throw new AdminError("session_expired");
    }
    const member = await this.store.getMember(session.userId);
    const player = await this.store.getPlayerState(session.userId);
    if (!member || member.disabledAt || !player || player.status !== "active" || player.securityVersion !== session.playerSecurityVersion) {
      await this.store.revokeSession(session.id, now);
      throw new AdminError("unauthenticated");
    }
    await this.store.touchSession(session.id, now);
    return { sessionId: session.id, userId: member.userId, role: member.role, stepUpAt: session.stepUpAt, expiresAt: session.expiresAt };
  }

  /** A fresh authenticator code, needed before a dangerous action. */
  async stepUp(ctx: AdminContext, code: string) {
    const box = this.box();
    const now = this.now();
    const member = await this.store.getMember(ctx.userId);
    if (!member || !member.totpSecretSealed || !member.totpEnabledAt) throw new AdminError("unauthenticated");
    if (member.lockedUntil && member.lockedUntil > now) throw new AdminError("too_many_attempts");
    const step = verifyTotp(box.open(member.totpSecretSealed, member.userId), code, now.getTime(), member.totpLastStep);
    if (step === null || !(await this.store.acceptTotpStep(member.userId, step, now, false))) {
      await this.failCode(member, ctx.sessionId, "step_up");
      throw new AdminError("code_invalid");
    }
    await this.store.setStepUp(ctx.sessionId, now);
    await this.audit({ userId: ctx.userId, role: ctx.role }, "step_up", "ok");
    return { stepUpUntil: new Date(now.getTime() + ADMIN_STEP_UP_MS).toISOString() };
  }

  async signOut(ctx: AdminContext) {
    await this.store.revokeSession(ctx.sessionId, this.now());
    await this.audit({ userId: ctx.userId, role: ctx.role }, "sign_out", "ok");
  }

  async describe(ctx: AdminContext) {
    const stepUpUntil = ctx.stepUpAt ? new Date(ctx.stepUpAt.getTime() + ADMIN_STEP_UP_MS) : null;
    return {
      me: {
        userId: ctx.userId,
        role: ctx.role,
        permissions: permissionsFor(ctx.role),
        stepUpPermissions: permissionsFor(ctx.role).filter((p) => STEP_UP_PERMISSIONS.has(p)),
        stepUpUntil: stepUpUntil && stepUpUntil > this.now() ? stepUpUntil.toISOString() : null,
        sessionExpiresAt: ctx.expiresAt.toISOString(),
        recoveryCodesLeft: await this.store.countUnusedRecoveryCodes(ctx.userId),
      },
    };
  }

  /**
   * The gate in front of every action. Refusals are written to the audit log
   * too, so repeated probing by a low role is visible.
   */
  async require(ctx: AdminContext, permission: AdminPermission, target?: { type: string; id: string }) {
    if (!can(ctx.role, permission)) {
      await this.audit({ userId: ctx.userId, role: ctx.role }, permission, "denied", { targetType: target?.type, targetId: target?.id, metadata: { why: "role" } });
      throw new AdminError("forbidden");
    }
    if (STEP_UP_PERMISSIONS.has(permission)) {
      const fresh = ctx.stepUpAt && this.now().getTime() - ctx.stepUpAt.getTime() <= ADMIN_STEP_UP_MS;
      if (!fresh) throw new AdminError("step_up_required");
    }
  }

  /** Role, self and admin-target rules for acting on a player account. */
  private async requireOnPlayer(ctx: AdminContext, permission: AdminPermission, userId: string) {
    await this.require(ctx, permission, { type: "player", id: userId });
    const targetMember = await this.store.getMember(userId);
    const targetRole = targetMember && !targetMember.disabledAt ? targetMember.role : null;
    if (!canActOnPlayer(ctx, { userId, role: targetRole })) {
      await this.audit({ userId: ctx.userId, role: ctx.role }, permission, "denied", { targetType: "player", targetId: userId, metadata: { why: "protected_target" } });
      throw new AdminError("forbidden");
    }
  }

  // ======================================================================
  // Reading
  // ======================================================================

  async dashboard(ctx: AdminContext) {
    await this.require(ctx, "dashboard.read");
    const counts = await this.store.dashboard(this.now(), this.deps.currentLegalVersion);
    const flags = await this.store.listFlags();
    return { counts, flags: flags.map(publicFlag) };
  }

  async searchPlayers(ctx: AdminContext, query: string) {
    await this.require(ctx, "users.read");
    const rows = await this.store.searchPlayers(query, 50);
    return { players: rows.map((p) => this.publicPlayer(ctx, p)) };
  }

  async getPlayer(ctx: AdminContext, userId: string) {
    await this.require(ctx, "users.read");
    const p = await this.store.getPlayer(userId, this.deps.currentLegalVersion);
    if (!p) throw new AdminError("not_found");
    return {
      player: {
        ...this.publicPlayer(ctx, p),
        activeSessions: p.activeSessions,
        lastSeenAt: iso(p.lastSeenAt),
        runs: p.runs,
        consent: p.consent ? publicConsent(p.consent) : null,
      },
      history: can(ctx.role, "audit.read")
        ? (await this.store.listAudit({ limit: 20, beforeSeq: null, targetId: userId })).map(publicAudit)
        : null,
    };
  }

  private publicPlayer(ctx: AdminContext, p: PlayerSummary) {
    return {
      userId: p.userId,
      status: p.status,
      createdAt: p.createdAt.toISOString(),
      email: can(ctx.role, "users.read_contact") ? p.email : maskEmail(p.email),
      providers: p.providers,
      adminRole: p.adminRole,
      moderation: p.moderation
        ? { state: p.moderation.state, reason: p.moderation.reason, until: iso(p.moderation.until), setAt: p.moderation.setAt.toISOString() }
        : null,
    };
  }

  async listRuns(ctx: AdminContext, filter: { flaggedOnly: boolean; unreviewedOnly: boolean; userId: string | null }) {
    await this.require(ctx, "runs.read");
    const runs = await this.store.listRuns({ ...filter, limit: 100 });
    return { runs: runs.map(publicRun) };
  }

  async listConsents(ctx: AdminContext, userId: string | null) {
    await this.require(ctx, "consents.read");
    const rows = await this.store.listConsents(userId, 100);
    return { currentVersion: this.deps.currentLegalVersion, consents: rows.map(publicConsent) };
  }

  async listAudit(ctx: AdminContext, beforeSeq: number | null, targetId: string | null) {
    await this.require(ctx, "audit.read");
    const rows = await this.store.listAudit({ limit: 100, beforeSeq, targetId });
    return { entries: rows.map(publicAudit) };
  }

  async verifyAudit(ctx: AdminContext) {
    await this.require(ctx, "audit.read");
    const all = await this.store.allAudit();
    const brokenAt = verifyAuditChain(all);
    await this.audit({ userId: ctx.userId, role: ctx.role }, "audit.verify", "ok", { metadata: { entries: all.length, intact: brokenAt === null } });
    return { entries: all.length, intact: brokenAt === null, brokenAtSeq: brokenAt };
  }

  async listMembers(ctx: AdminContext) {
    await this.require(ctx, "members.read");
    const members = await this.store.listMembers();
    return {
      members: members.map((m) => ({
        userId: m.userId,
        role: m.role,
        twoStepOn: m.totpEnabledAt !== null,
        lockedUntil: iso(m.lockedUntil),
        addedBy: m.addedBy,
        createdAt: m.createdAt.toISOString(),
        active: m.disabledAt === null,
      })),
    };
  }

  async getFlagsAndCapacity(ctx: AdminContext) {
    await this.require(ctx, "flags.read");
    return { flags: (await this.store.listFlags()).map(publicFlag), capacity: await this.store.getCapacity() };
  }

  // ======================================================================
  // Actions (each one audited)
  // ======================================================================

  async suspend(ctx: AdminContext, userId: string, reason: string, days: number) {
    await this.requireOnPlayer(ctx, "users.suspend", userId);
    const now = this.now();
    const until = new Date(now.getTime() + days * 86_400_000);
    const ok = await this.store.setModeration(userId, { state: "suspended", reason, until, setBy: ctx.userId, setAt: now }, now);
    if (!ok) throw new AdminError("not_found");
    await this.audit(ctx, "users.suspend", "ok", { targetType: "player", targetId: userId, reason, metadata: { days } });
    return { suspendedUntil: until.toISOString() };
  }

  async ban(ctx: AdminContext, userId: string, reason: string) {
    await this.requireOnPlayer(ctx, "users.ban", userId);
    const now = this.now();
    const ok = await this.store.setModeration(userId, { state: "banned", reason, until: null, setBy: ctx.userId, setAt: now }, now);
    if (!ok) throw new AdminError("not_found");
    await this.audit(ctx, "users.ban", "ok", { targetType: "player", targetId: userId, reason });
    return { banned: true };
  }

  async restore(ctx: AdminContext, userId: string, reason: string) {
    await this.requireOnPlayer(ctx, "users.restore", userId);
    const ok = await this.store.clearModeration(userId, this.now());
    if (!ok) throw new AdminError("not_found");
    await this.audit(ctx, "users.restore", "ok", { targetType: "player", targetId: userId, reason });
    return { restored: true };
  }

  async revokeSessions(ctx: AdminContext, userId: string, reason: string) {
    await this.requireOnPlayer(ctx, "users.revoke_sessions", userId);
    const count = await this.store.revokePlayerSessions(userId, this.now());
    await this.audit(ctx, "users.revoke_sessions", "ok", { targetType: "player", targetId: userId, reason, metadata: { sessions: count } });
    return { signedOutSessions: count };
  }

  async exportPlayer(ctx: AdminContext, userId: string, reason: string) {
    await this.requireOnPlayer(ctx, "users.export", userId);
    const data = await this.store.exportPlayer(userId);
    if (!data) throw new AdminError("not_found");
    await this.audit(ctx, "users.export", "ok", { targetType: "player", targetId: userId, reason });
    return { exportedAt: this.now().toISOString(), legalBasis: "DPDP Act 2023 s.11 (right to access)", data };
  }

  async deletePlayer(ctx: AdminContext, userId: string, reason: string, confirm: string) {
    await this.requireOnPlayer(ctx, "users.delete", userId);
    if (confirm !== userId) throw new AdminError("invalid_request");
    // Written before the erase, so the request is on record even if the erase then fails.
    await this.audit(ctx, "users.delete.requested", "ok", { targetType: "player", targetId: userId, reason });
    const counts = await this.deps.erasePlayer(userId);
    await this.audit(ctx, "users.delete", "ok", { targetType: "player", targetId: userId, reason, metadata: counts });
    return { deleted: true, erased: counts };
  }

  async reviewRun(ctx: AdminContext, runId: string, decision: "approved" | "voided", reason: string) {
    await this.require(ctx, "runs.review", { type: "run", id: runId });
    const run = await this.store.getRun(runId);
    if (!run) throw new AdminError("not_found");
    if (run.userId === ctx.userId) {
      await this.audit(ctx, "runs.review", "denied", { targetType: "run", targetId: runId, metadata: { why: "own_run" } });
      throw new AdminError("forbidden");
    }
    const result = await this.store.reviewRun(runId, decision, reason, ctx.userId, this.now());
    if (result === null) throw new AdminError("not_found");
    if (result === "reviewed") throw new AdminError("conflict");
    await this.audit(ctx, "runs.review", "ok", { targetType: "run", targetId: runId, reason, metadata: { decision, player: run.userId } });
    return { run: publicRun(result) };
  }

  async setFlag(ctx: AdminContext, key: FlagKey, enabled: boolean, reason: string) {
    await this.require(ctx, "flags.write", { type: "flag", id: key });
    const flag = await this.store.setFlag(key, enabled, ctx.userId, this.now());
    await this.audit(ctx, "flags.write", "ok", { targetType: "flag", targetId: key, reason, metadata: { enabled } });
    return { flag: publicFlag(flag) };
  }

  async setCapacity(ctx: AdminContext, value: { maxAccounts: number; maxNewPerHour: number }, reason: string) {
    await this.require(ctx, "capacity.write");
    const before = await this.store.getCapacity();
    const after = await this.store.setCapacity(value, this.now());
    await this.audit(ctx, "capacity.write", "ok", {
      targetType: "capacity", targetId: "account_capacity", reason,
      metadata: { fromMax: before?.maxAccounts ?? null, toMax: after.maxAccounts, fromHourly: before?.maxNewPerHour ?? null, toHourly: after.maxNewPerHour },
    });
    return { capacity: after };
  }

  async upsertMember(ctx: AdminContext, userId: string, role: AdminRole, reason: string) {
    await this.require(ctx, "members.manage", { type: "member", id: userId });
    if (!canManageMember(ctx.userId, userId)) {
      await this.audit(ctx, "members.manage", "denied", { targetType: "member", targetId: userId, metadata: { why: "self" } });
      throw new AdminError("forbidden");
    }
    let result: "added" | "changed" | "no_player";
    try {
      result = await this.store.upsertMember(userId, role, ctx.userId, this.now());
    } catch (err) {
      if (err instanceof LastOwnerError) throw new AdminError("last_owner");
      throw err;
    }
    if (result === "no_player") throw new AdminError("not_found");
    // A role change ends the member's sessions: they sign in again with the new role.
    if (result === "changed") await this.store.revokeMemberSessions(userId, this.now());
    await this.audit(ctx, result === "added" ? "members.add" : "members.change_role", "ok", { targetType: "member", targetId: userId, reason, metadata: { role } });
    return { member: { userId, role }, result };
  }

  async removeMember(ctx: AdminContext, userId: string, reason: string) {
    await this.require(ctx, "members.manage", { type: "member", id: userId });
    if (!canManageMember(ctx.userId, userId)) {
      await this.audit(ctx, "members.manage", "denied", { targetType: "member", targetId: userId, metadata: { why: "self" } });
      throw new AdminError("forbidden");
    }
    let ok: boolean;
    try {
      ok = await this.store.disableMember(userId, this.now());
    } catch (err) {
      if (err instanceof LastOwnerError) throw new AdminError("last_owner");
      throw err;
    }
    if (!ok) throw new AdminError("not_found");
    await this.audit(ctx, "members.remove", "ok", { targetType: "member", targetId: userId, reason });
    return { removed: true };
  }

  async resetMemberTwoStep(ctx: AdminContext, userId: string, reason: string) {
    await this.require(ctx, "members.manage", { type: "member", id: userId });
    if (!canManageMember(ctx.userId, userId)) throw new AdminError("forbidden");
    const ok = await this.store.resetMemberTotp(userId, this.now());
    if (!ok) throw new AdminError("not_found");
    await this.audit(ctx, "members.reset_two_step", "ok", { targetType: "member", targetId: userId, reason });
    return { reset: true };
  }

  /** Background: end suspensions whose time is up (run by the API's maintenance loop). */
  async liftExpiredSuspensions(): Promise<number> {
    const lifted = await this.store.liftExpiredSuspensions(this.now());
    if (lifted > 0) await this.audit({ userId: null, role: "system" }, "users.suspension_expired", "ok", { metadata: { players: lifted } });
    return lifted;
  }
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function iso(d: Date | null): string | null {
  return d ? d.toISOString() : null;
}

function publicFlag(f: { key: string; enabled: boolean; updatedBy: string | null; updatedAt: Date }) {
  return { key: f.key, enabled: f.enabled, updatedBy: f.updatedBy, updatedAt: f.updatedAt.toISOString() };
}

function publicConsent(c: { userId: string; documentVersion: string; ageConfirmed: boolean; motionSensors: boolean; acceptedAt: Date; updatedAt: Date }) {
  return { userId: c.userId, version: c.documentVersion, ageConfirmed: c.ageConfirmed, motionSensors: c.motionSensors, acceptedAt: c.acceptedAt.toISOString(), updatedAt: c.updatedAt.toISOString() };
}

function publicRun(r: import("./store.js").RunRecord) {
  return {
    id: r.id, userId: r.userId, status: r.status, distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds,
    confidence: r.confidence, riskFlags: r.riskFlags, rejectionReasons: r.rejectionReasons, movementMode: r.movementMode,
    startTime: new Date(r.startTime).toISOString(), endTime: new Date(r.endTime).toISOString(), createdAt: r.createdAt.toISOString(),
    review: r.review ? { decision: r.review.decision, reason: r.review.reason, reviewedBy: r.review.reviewedBy, reviewedAt: r.review.reviewedAt.toISOString() } : null,
  };
}

function publicAudit(e: import("./auditChain.js").StoredAuditEntry) {
  return { seq: e.seq, at: e.at, actorUserId: e.actorUserId, actorRole: e.actorRole, action: e.action, targetType: e.targetType, targetId: e.targetId, reason: e.reason, outcome: e.outcome, metadata: e.metadata };
}

