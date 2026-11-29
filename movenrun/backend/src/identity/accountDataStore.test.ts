/**
 * Account data report on PostgreSQL: the Drizzle store returns one account's
 * rows and none of another's, and never a hash, a provider subject or audit
 * metadata. SKIPS, loudly, without MOVENRUN_TEST_DATABASE_URL. Builds into a
 * database of its own. All ids are synthetic.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Db } from "../db/client.js";
import { buildAccountDataReport, createDrizzleAccountDataStore } from "./accountData.js";

const T0 = new Date("2026-11-29T10:00:00Z");

const DATABASE_URL = process.env.MOVENRUN_TEST_DATABASE_URL;
const DATABASE = "movenrun_test_account_data";
const BACKEND = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pool: pg.Pool | null = null;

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
});

after(async () => {
  await pool?.end();
  if (!DATABASE_URL) return;
  const admin = new pg.Pool({ connectionString: DATABASE_URL });
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  await admin.end();
});

async function seed(p: pg.Pool, userId: string, email: string) {
  await p.query("insert into users (id) values ($1)", [userId]);
  await p.query(
    "insert into auth_identities (id, user_id, provider, provider_subject, normalized_email) values ($1, $2, 'supabase', $3, $4)",
    [`i-${userId}`, userId, `sub-${userId}`, email],
  );
  await p.query(
    "insert into auth_sessions (id, user_id, family_id, refresh_token_hash, device_label, expires_at) values ($1, $2, $3, $4, 'Android device', now() + interval '30 days')",
    [`s-${userId}`, userId, `f-${userId}`, `hash-${userId}`],
  );
  await p.query(
    "insert into movement_verifications (id, user_id, client_session_id, status, distance_meters, traversed_hex_ids, start_time, end_time) values ($1, $2, 'c-1', 'verified', 1500, $3, 1, 2)",
    [`m-${userId}`, userId, [`cell-${userId}`]],
  );
  await p.query(
    "insert into wallets (id, user_id, address_canonical, address_checksum, wallet_type, source_provider) values ($1, $2, $3, $3, 'external_eoa', 'test')",
    [`w-${userId}`, userId, `0xwallet-${userId}`],
  );
  await p.query(
    "insert into security_audit_events (id, user_id, event_type, metadata) values ($1, $2, 'login_success', $3)",
    [`e-${userId}`, userId, JSON.stringify({ secret: `meta-${userId}` })],
  );
}

test("Drizzle store returns one account's rows and none of another's", { skip: DATABASE_URL ? false : "MOVENRUN_TEST_DATABASE_URL is not set — the PostgreSQL path was NOT verified" }, async () => {
  await seed(pool!, "user-a", "a@example.com");
  await seed(pool!, "user-b", "b@example.com");
  const store = createDrizzleAccountDataStore(drizzle(pool!) as unknown as Db);
  const report = buildAccountDataReport(await store.collect("user-a"), T0)!;
  assert.equal(report.account.id, "user-a");
  assert.deepEqual(report.signInMethods.map((m) => m.email), ["a@example.com"]);
  assert.equal(report.sessions.length, 1);
  assert.deepEqual(report.wallets.map((w) => w.address), ["0xwallet-user-a"]);
  assert.deepEqual(report.movementSessions[0]!.mapCellsCrossed, ["cell-user-a"]);
  assert.equal(report.movementSessions[0]!.distanceMeters, 1500);
  assert.deepEqual(report.securityEvents.map((e) => e.eventType), ["login_success"]);
  const blob = JSON.stringify(report);
  for (const leak of ["user-b", "b@example.com", "hash-user-a", "meta-user-a", "sub-user-a"]) {
    assert.ok(!blob.includes(leak), `report must not include ${leak}`);
  }
  assert.equal(buildAccountDataReport(await store.collect("nobody"), T0), null);
});
