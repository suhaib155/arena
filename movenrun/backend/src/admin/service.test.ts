/**
 * Admin access rules, end to end through AdminService on the in-memory store:
 * who can sign in, what each role can and cannot do, when a fresh code is
 * needed, and that every action lands in an intact audit log.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { AdminService, ADMIN_IDLE_MS, ADMIN_MAX_CODE_FAILURES, ADMIN_SESSION_MAX_MS, ADMIN_STEP_UP_MS, type AdminContext } from "./service.js";
import { MemoryAdminStore } from "./memoryStore.js";
import { createSecretBox } from "./secretBox.js";
import { totpCode, totpStep } from "./totp.js";
import type { AdminRole } from "./permissions.js";
import { verifyAuditChain } from "./auditChain.js";

const T0 = Date.parse("2026-12-12T10:00:00Z");

function setup(opts: { configured?: boolean } = {}) {
  const store = new MemoryAdminStore();
  let nowMs = T0;
  const service = new AdminService({
    store,
    secretBox: opts.configured === false ? null : createSecretBox(randomBytes(32)),
    pepper: "test-pepper-0123456789",
    verifyPlayer: async (token) => {
      const match = /^player-token-(.+)$/.exec(token);
      const player = match ? store.players.get(match[1]) : undefined;
      if (!player || player.status !== "active") throw new Error("bad token");
      return { userId: player.userId, securityVersion: player.securityVersion };
    },
    erasePlayer: async (userId) => { store.erased.push(userId); store.players.delete(userId); return { users: 1 }; },
    currentLegalVersion: "v2-2026-12-12",
    now: () => new Date(nowMs),
  });
  const secrets = new Map<string, string>();
  const tick = (ms = 30_000) => { nowMs += ms; };
  const codeFor = (userId: string) => totpCode(secrets.get(userId)!, totpStep(nowMs));

  async function signIn(userId: string, role: AdminRole) {
    if (!store.players.has(userId)) store.addPlayer({ userId, email: `${userId}@example.com` });
    if (!store.members.has(userId)) store.addMember(userId, role);
    const started = await service.start(`player-token-${userId}`);
    if (started.stage === "enroll") secrets.set(userId, started.secret);
    const done = await service.verify(started.pendingToken, { code: codeFor(userId) });
    tick();
    return { token: done.token, recoveryCodes: done.recoveryCodes };
  }
  const ctx = (token: string) => service.authenticate(token);
  async function stepUp(userId: string, token: string): Promise<AdminContext> {
    tick();
    await service.stepUp(await ctx(token), codeFor(userId));
    return ctx(token);
  }
  return { store, service, signIn, ctx, stepUp, tick, codeFor };
}

async function rejects(p: Promise<unknown>, code: string) {
  await assert.rejects(p, (err: { code?: string }) => { assert.equal(err.code, code); return true; });
}

test("without ADMIN_TOTP_KEY the panel stays shut", async () => {
  const { service, store } = setup({ configured: false });
  store.addPlayer({ userId: "p1" });
  store.addMember("p1", "owner");
  await rejects(service.start("player-token-p1"), "admin_not_configured");
  await rejects(service.authenticate("x".repeat(43)), "admin_not_configured");
});

test("only admin members get in, and only with an authenticator code", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "stranger" });
  await rejects(t.service.start("player-token-stranger"), "not_admin");
  await rejects(t.service.start("not-a-token"), "unauthenticated");
  t.store.addPlayer({ userId: "mod" });
  t.store.addMember("mod", "moderator");
  const started = await t.service.start("player-token-mod");
  assert.equal(started.stage, "enroll");
  await rejects(t.service.authenticate(started.pendingToken), "unauthenticated");
  await rejects(t.service.verify(started.pendingToken, { code: "000000" }), "code_invalid");
  const { token, recoveryCodes } = await t.signIn("mod", "moderator");
  assert.equal(recoveryCodes?.length, 10);
  assert.equal((await t.ctx(token)).role, "moderator");
  assert.ok(t.store.audit.some((e) => e.action === "sign_in" && e.outcome === "denied" && e.actorUserId === "stranger"));
});

test("a used code cannot be replayed, and five wrong codes lock the account", async () => {
  const t = setup();
  const { token } = await t.signIn("a1", "admin");
  const replay = t.codeFor("a1");
  const started = await t.service.start("player-token-a1");
  assert.equal(started.stage, "code");
  await t.service.verify(started.pendingToken, { code: replay });
  const again = await t.service.start("player-token-a1");
  await rejects(t.service.verify(again.pendingToken, { code: replay }), "code_invalid");
  for (let i = 1; i < ADMIN_MAX_CODE_FAILURES; i += 1) {
    const s = await t.service.start("player-token-a1");
    await rejects(t.service.verify(s.pendingToken, { code: "000000" }), "code_invalid");
  }
  await rejects(t.service.start("player-token-a1"), "too_many_attempts");
  await rejects(t.ctx(token), "unauthenticated");
  assert.ok(t.store.audit.some((e) => e.action === "locked_out"));
});

test("a backup code works once", async () => {
  const t = setup();
  const { recoveryCodes } = await t.signIn("o1", "owner");
  const code = recoveryCodes![0];
  const s1 = await t.service.start("player-token-o1");
  const done = await t.service.verify(s1.pendingToken, { recoveryCode: code.toLowerCase() });
  assert.ok(done.token);
  const s2 = await t.service.start("player-token-o1");
  await rejects(t.service.verify(s2.pendingToken, { recoveryCode: code }), "code_invalid");
});

test("sessions end after 15 idle minutes and after one hour in any case", async () => {
  const t = setup();
  const { token } = await t.signIn("v1", "viewer");
  t.tick(ADMIN_IDLE_MS + 1000);
  await rejects(t.ctx(token), "session_expired");
  const second = await t.signIn("v1", "viewer");
  // Busy all along (a request every 10 minutes), yet the session still ends at one hour.
  let ended: string | undefined;
  let elapsed = 0;
  while (!ended && elapsed <= ADMIN_SESSION_MAX_MS + 600_000) {
    t.tick(10 * 60 * 1000);
    elapsed += 10 * 60 * 1000;
    await t.ctx(second.token).catch((err: { code: string }) => { ended = err.code; });
  }
  assert.equal(ended, "session_expired");
  assert.ok(elapsed >= ADMIN_SESSION_MAX_MS - 60_000);
  await rejects(t.ctx(second.token), "unauthenticated");
});

test("a viewer can look but not change anything", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "player1", email: "sam@example.com" });
  const { token } = await t.signIn("viewer1", "viewer");
  const c = await t.ctx(token);
  await t.service.dashboard(c);
  const found = await t.service.searchPlayers(c, "");
  assert.equal(found.players.find((p) => p.userId === "player1")?.email, "s***@example.com", "contact details hidden");
  await rejects(t.service.suspend(c, "player1", "testing rules", 1), "forbidden");
  await rejects(t.service.ban(c, "player1", "testing rules"), "forbidden");
  await rejects(t.service.listAudit(c, null, null), "forbidden");
  await rejects(t.service.setFlag(c, "movement_uploads_paused", true, "testing rules"), "forbidden");
  await rejects(t.service.upsertMember(c, "player1", "owner", "testing rules"), "forbidden");
  await rejects(t.service.deletePlayer(c, "player1", "testing rules", "player1"), "forbidden");
  assert.equal(t.store.moderation.size, 0);
});

test("lower roles can never reach owner actions, even with a fresh code", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "player1" });
  for (const role of ["viewer", "moderator", "admin"] as const) {
    const id = `${role}-x`;
    const { token } = await t.signIn(id, role);
    const c = await t.stepUp(id, token);
    await rejects(t.service.deletePlayer(c, "player1", "testing rules", "player1"), "forbidden");
    await rejects(t.service.upsertMember(c, "player1", "owner", "testing rules"), "forbidden");
    await rejects(t.service.removeMember(c, "owner-y", "testing rules"), "forbidden");
    await rejects(t.service.resetMemberTwoStep(c, "owner-y", "testing rules"), "forbidden");
    await rejects(t.service.setCapacity(c, { maxAccounts: 1, maxNewPerHour: 1 }, "testing rules"), "forbidden");
  }
  assert.deepEqual(t.store.erased, []);
  assert.equal(t.store.members.has("player1"), false);
  const denials = t.store.audit.filter((e) => e.outcome === "denied").length;
  assert.ok(denials >= 15, "each refusal is on record");
});

test("a moderator can suspend a player and review runs, but not ban or touch an admin", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "player1" });
  t.store.addPlayer({ userId: "admin1" });
  t.store.addMember("admin1", "admin");
  t.store.runs.set("run1", { id: "run1", userId: "player1", status: "verified", distanceMeters: 5000, durationSeconds: 600, confidence: 0.4, riskFlags: ["speed"], rejectionReasons: [], movementMode: "run", startTime: 1, endTime: 2, createdAt: new Date(T0), review: null });
  const { token } = await t.signIn("mod1", "moderator");
  const c = await t.ctx(token);
  const s = await t.service.suspend(c, "player1", "spamming the leaderboard", 3);
  assert.ok(s.suspendedUntil);
  assert.equal(t.store.players.get("player1")?.status, "disabled");
  await rejects(t.service.suspend(c, "admin1", "trying an admin", 1), "forbidden");
  await rejects(t.service.suspend(c, "mod1", "trying myself", 1), "forbidden");
  await rejects(t.service.ban(c, "player1", "too far for a moderator"), "forbidden");
  const reviewed = await t.service.reviewRun(c, "run1", "voided", "speed impossible on foot");
  assert.equal(reviewed.run.status, "rejected");
  await rejects(t.service.reviewRun(c, "run1", "approved", "second opinion"), "conflict");
});

test("dangerous actions need a code from the last five minutes", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "player1" });
  const { token } = await t.signIn("admin1", "admin");
  t.tick(ADMIN_STEP_UP_MS + 1000);
  const stale = await t.ctx(token);
  await rejects(t.service.ban(stale, "player1", "cheating with a car"), "step_up_required");
  await rejects(t.service.setFlag(stale, "movement_uploads_paused", true, "incident"), "step_up_required");
  const fresh = await t.stepUp("admin1", token);
  assert.deepEqual(await t.service.ban(fresh, "player1", "cheating with a car"), { banned: true });
  await t.service.setFlag(fresh, "movement_uploads_paused", true, "incident response");
  assert.equal(t.store.flags.get("movement_uploads_paused")?.enabled, true);
  const exported = await t.service.exportPlayer(fresh, "player1", "player asked for a copy");
  assert.match(exported.legalBasis, /DPDP/);
});

test("only an owner deletes, and only by typing the account id", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "player1" });
  const { token } = await t.signIn("owner1", "owner");
  const c = await t.stepUp("owner1", token);
  await rejects(t.service.deletePlayer(c, "player1", "player asked to be erased", "DELETE"), "invalid_request");
  assert.deepEqual(t.store.erased, []);
  await t.service.deletePlayer(c, "player1", "player asked to be erased", "player1");
  assert.deepEqual(t.store.erased, ["player1"]);
  assert.ok(t.store.audit.some((e) => e.action === "users.delete.requested"));
});

test("owners manage the team; nobody changes their own role; a role change signs the member out", async () => {
  const t = setup();
  const owner = await t.signIn("owner1", "owner");
  const other = await t.signIn("admin1", "admin");
  t.store.addPlayer({ userId: "newbie" });
  const c = await t.stepUp("owner1", owner.token);
  await rejects(t.service.upsertMember(c, "owner1", "viewer", "demote myself"), "forbidden");
  await rejects(t.service.removeMember(c, "owner1", "remove myself"), "forbidden");
  assert.equal((await t.service.upsertMember(c, "newbie", "viewer", "joining support")).result, "added");
  await rejects(t.service.upsertMember(c, "ghost", "viewer", "no such player"), "not_found");
  await t.service.upsertMember(c, "admin1", "viewer", "moving to read only");
  await rejects(t.ctx(other.token), "unauthenticated");
  await t.service.removeMember(c, "admin1", "left the team");
  await rejects(t.service.start("player-token-admin1"), "not_admin");
});

test("signing a player out everywhere also ends their admin session", async () => {
  const t = setup();
  const target = await t.signIn("admin1", "admin");
  const owner = await t.signIn("owner1", "owner");
  const c = await t.stepUp("owner1", owner.token);
  t.store.players.get("admin1")!.securityVersion += 1; // what revokePlayerSessions does in PostgreSQL
  await rejects(t.ctx(target.token), "unauthenticated");
  await t.service.signOut(c);
  await rejects(t.ctx(owner.token), "unauthenticated");
});

test("the audit log records every step and stays intact", async () => {
  const t = setup();
  t.store.addPlayer({ userId: "player1" });
  const { token } = await t.signIn("owner1", "owner");
  const c = await t.stepUp("owner1", token);
  await t.service.ban(c, "player1", "cheating with a car");
  await t.service.restore(c, "player1", "appeal accepted");
  const check = await t.service.verifyAudit(c);
  assert.equal(check.intact, true);
  const actions = t.store.audit.map((e) => e.action);
  for (const a of ["two_step_enrolled", "sign_in", "step_up", "users.ban", "users.restore"]) assert.ok(actions.includes(a), a);
  assert.ok(t.store.audit.every((e) => !JSON.stringify(e).includes(token)), "no token in the log");
  t.store.audit[1] = { ...t.store.audit[1], reason: "rewritten" };
  assert.notEqual(verifyAuditChain(t.store.audit), null);
});
