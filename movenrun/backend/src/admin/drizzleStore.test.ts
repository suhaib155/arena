/**
 * The PostgreSQL admin store against a real database (MOVENRUN_TEST_DATABASE_URL):
 * the audit log cannot be edited or emptied even by the API's own login,
 * codes cannot be replayed, a ban signs the player out everywhere, the last
 * owner is protected and a voided run is marked rejected. Skips without a
 * database.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Db } from "../db/client.js";
import { createDrizzleAdminStore, readFlag } from "./drizzleStore.js";
import { verifyAuditChain } from "./auditChain.js";
import { LastOwnerError, type AdminStore } from "./store.js";

const DATABASE_URL = process.env.MOVENRUN_TEST_DATABASE_URL;
const DATABASE = "movenrun_test_admin_store";
const BACKEND = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const skip = DATABASE_URL ? false : "MOVENRUN_TEST_DATABASE_URL is not set — the PostgreSQL admin store was NOT verified";
const NOW = new Date("2026-12-12T10:00:00Z");

let pool: pg.Pool | null = null;
let store: AdminStore;
let db: Db;

function withDatabase(url: string, name: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

before(async () => {
  if (!DATABASE_URL) return;
  const admin = new pg.Pool({ connectionString: DATABASE_URL });
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  await admin.end();
  pool = new pg.Pool({ connectionString: withDatabase(DATABASE_URL, DATABASE) });
  const journal = JSON.parse(readFileSync(join(BACKEND, "drizzle", "meta", "_journal.json"), "utf8")) as { entries: { tag: string }[] };
  for (const entry of journal.entries) {
    const sqlText = readFileSync(join(BACKEND, "drizzle", `${entry.tag}.sql`), "utf8");
    for (const statement of sqlText.split("--> statement-breakpoint")) if (statement.trim()) await pool.query(statement);
  }
  db = drizzle(pool) as unknown as Db;
  store = createDrizzleAdminStore(db);
  for (const id of ["owner1", "admin1", "player1", "player_x"]) await pool.query("insert into users (id) values ($1)", [id]);
  await pool.query("insert into auth_identities (id, user_id, provider, provider_subject, normalized_email) values ('i1', 'player1', 'supabase', 's1', 'sam@example.com')");
  await pool.query("insert into auth_sessions (id, user_id, family_id, refresh_token_hash, expires_at) values ('s1', 'player1', 'f1', 'h1', now() + interval '1 day'), ('s2', 'player1', 'f2', 'h2', now() + interval '1 day')");
  await pool.query("insert into admin_members (user_id, role) values ('owner1', 'owner'), ('admin1', 'admin')");
});

after(async () => { await pool?.end(); });

test("the audit log is a hash chain that nobody can edit, delete or empty", { skip }, async () => {
  for (let i = 0; i < 3; i += 1) {
    await store.appendAudit({ at: NOW, actorUserId: "owner1", actorRole: "owner", action: `test.${i}`, targetType: null, targetId: null, reason: "testing", outcome: "ok", metadata: { i } });
  }
  const all = await store.allAudit();
  assert.deepEqual(all.map((e) => e.seq), [1, 2, 3]);
  assert.equal(verifyAuditChain(all), null);
  await assert.rejects(pool!.query("update admin_audit_log set reason = 'rewritten' where seq = 2"), /append-only/i);
  await assert.rejects(pool!.query("delete from admin_audit_log where seq = 1"), /append-only/i);
  await assert.rejects(pool!.query("truncate admin_audit_log"), /append-only/i);
  assert.equal((await store.allAudit()).length, 3);
});

test("audit entries written at the same time keep one unbroken chain", { skip }, async () => {
  await Promise.all(Array.from({ length: 10 }, (_, i) => store.appendAudit({
    at: NOW, actorUserId: null, actorRole: "system", action: `race.${i}`, targetType: null, targetId: null, reason: null, outcome: "ok", metadata: null,
  })));
  assert.equal(verifyAuditChain(await store.allAudit()), null);
});

test("an authenticator step is accepted once", { skip }, async () => {
  assert.equal(await store.acceptTotpStep("admin1", 100, NOW, true), true);
  assert.equal(await store.acceptTotpStep("admin1", 100, NOW, false), false, "same step");
  assert.equal(await store.acceptTotpStep("admin1", 99, NOW, false), false, "earlier step");
  assert.equal(await store.acceptTotpStep("admin1", 101, NOW, false), true);
  assert.ok((await store.getMember("admin1"))?.totpEnabledAt);
});

test("wrong codes lock the member and start the count again", { skip }, async () => {
  const until = new Date(NOW.getTime() + 15 * 60_000);
  for (let i = 1; i <= 4; i += 1) assert.equal(await store.recordTotpFailure("admin1", 5, until), i);
  assert.equal(await store.recordTotpFailure("admin1", 5, until), 5);
  const m = await store.getMember("admin1");
  assert.equal(m?.failedAttempts, 0);
  assert.equal(m?.lockedUntil?.getTime(), until.getTime());
});

test("a ban disables the account and signs it out everywhere; restore lets it back in", { skip }, async () => {
  const before = await store.getPlayerState("player1");
  assert.equal(await store.setModeration("player1", { state: "banned", reason: "cheating", until: null, setBy: "owner1", setAt: NOW }, NOW), true);
  const afterBan = await store.getPlayerState("player1");
  assert.equal(afterBan?.status, "disabled");
  assert.equal(afterBan?.securityVersion, (before?.securityVersion ?? 0) + 1);
  const live = await pool!.query("select count(*)::int as n from auth_sessions where user_id = 'player1' and revoked_at is null");
  assert.equal(live.rows[0].n, 0);
  const found = await store.searchPlayers("sam@", 10);
  assert.equal(found[0]?.moderation?.state, "banned");
  assert.equal(await store.clearModeration("player1", NOW), true);
  assert.equal((await store.getPlayerState("player1"))?.status, "active");
  assert.equal(await store.setModeration("nobody", { state: "banned", reason: "x", until: null, setBy: "owner1", setAt: NOW }, NOW), false);
});

test("search treats wildcards as plain text", { skip }, async () => {
  assert.equal((await store.searchPlayers("%", 10)).length, 0);
  assert.deepEqual((await store.searchPlayers("player_", 10)).map((p) => p.userId), ["player_x"], "the underscore is literal");
  assert.equal((await store.searchPlayers("player", 10)).length, 2);
});

test("the last owner can never be demoted or removed", { skip }, async () => {
  await assert.rejects(store.upsertMember("owner1", "admin", "owner1", NOW), LastOwnerError);
  await assert.rejects(store.disableMember("owner1", NOW), LastOwnerError);
  assert.equal(await store.upsertMember("player_x", "viewer", "owner1", NOW), "added");
  assert.equal(await store.upsertMember("player_x", "moderator", "owner1", NOW), "changed");
  assert.equal(await store.upsertMember("ghost", "viewer", "owner1", NOW), "no_player");
  assert.equal(await store.disableMember("player_x", NOW), true);
});

test("one review per run, and voiding marks the run rejected", { skip }, async () => {
  await pool!.query("insert into movement_verifications (id, user_id, client_session_id, status, start_time, end_time, risk_flags) values ('run1', 'player1', 'c1', 'verified', 1, 2, '{speed}')");
  const reviewed = await store.reviewRun("run1", "voided", "impossible speed", "admin1", NOW);
  assert.ok(reviewed && reviewed !== "reviewed");
  assert.equal(reviewed.status, "rejected");
  assert.ok(reviewed.rejectionReasons.includes("voided_by_review"));
  assert.equal(await store.reviewRun("run1", "approved", "second try", "owner1", NOW), "reviewed");
  assert.equal(await store.reviewRun("missing", "approved", "x", "owner1", NOW), null);
});

test("the upload kill switch reads and writes", { skip }, async () => {
  assert.equal(await readFlag(db, "movement_uploads_paused"), false);
  await store.setFlag("movement_uploads_paused", true, "owner1", NOW);
  assert.equal(await readFlag(db, "movement_uploads_paused"), true);
});
