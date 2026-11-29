/**
 * Account data report (right of access, DPDP Act s.11).
 *
 * Covers: the report's shape and what it must never contain; the row limit is
 * flagged rather than silently applied; the HTTP route denies without a token,
 * fails closed without a store, reads only the session's own account and
 * ignores any id in the request. The PostgreSQL store is covered by
 * accountDataStore.test.ts. All ids are synthetic.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInMemoryStores } from "./repositories/memory.js";
import { resolveIdentityConfig } from "./config.js";
import { createIdentityServices } from "./http/wiring.js";
import { createIdentityRouter } from "./http/router.js";
import { EmailOtpDeliveryDouble } from "./testDoubles/index.js";
import {
  ACCOUNT_DATA_ROW_LIMIT,
  buildAccountDataReport,
  type AccountDataRows,
  type AccountDataStore,
} from "./accountData.js";
import { DATA_PROCESSORS } from "./privacy/processors.js";

const T0 = new Date("2026-11-29T10:00:00Z");
const FORBIDDEN = ["refreshTokenHash", "refresh_token_hash", "securityVersion", "userAgentHash", "codeHash", "familyId", "metadata", "pepper"];

function rows(userId: string, overrides: Partial<AccountDataRows> = {}): AccountDataRows {
  return {
    account: { id: userId, status: "active", createdAt: T0 },
    signInMethods: [{ provider: "supabase", normalizedEmail: "player@example.com", createdAt: T0, lastAuthenticatedAt: T0 }],
    sessions: [{ deviceLabel: "Android device", status: "active", issuedAt: T0, lastUsedAt: null, expiresAt: new Date(T0.getTime() + 86_400_000), revokedAt: null }],
    wallets: [{ addressChecksum: "0xAbC0000000000000000000000000000000000001", addressCanonical: "0xabc0000000000000000000000000000000000001", walletType: "external_eoa", ownershipStatus: "verified", createdAt: T0 }],
    movementSessions: [{
      clientSessionId: "c-1", status: "verified", distanceMeters: 1200, durationSeconds: 900, movementMode: "walk",
      startTime: T0.getTime(), endTime: T0.getTime() + 900_000, pausedMs: 0, traversedHexIds: ["882a100d25fffff"], sealed: false, createdAt: T0,
    }],
    securityEvents: [{ eventType: "login_success", createdAt: T0 }],
    ...overrides,
  };
}

// ---- shaping -------------------------------------------------------------

test("report lists every kind of held data, the processors and the contact", () => {
  const report = buildAccountDataReport(rows("u-1"), T0)!;
  assert.equal(report.generatedAt, T0.toISOString());
  assert.equal(report.account.id, "u-1");
  assert.equal(report.signInMethods[0]!.email, "player@example.com");
  assert.equal(report.sessions[0]!.deviceLabel, "Android device");
  assert.equal(report.wallets[0]!.address, "0xAbC0000000000000000000000000000000000001");
  assert.deepEqual(report.movementSessions[0]!.mapCellsCrossed, ["882a100d25fffff"]);
  assert.equal(report.movementSessions[0]!.startTime, T0.toISOString());
  assert.equal(report.securityEvents[0]!.eventType, "login_success");
  assert.deepEqual(report.truncated, { sessions: false, movementSessions: false, securityEvents: false });
  assert.equal(report.sharedWith.length, DATA_PROCESSORS.length);
  assert.ok(report.heldElsewhere.length >= 2, "the report must say it is not everything");
  assert.equal(report.contact.email, "info@movenrun.xyz");
  assert.ok(report.contact.maxResponseDays <= 90);
});

test("report never carries token material, hashes or audit metadata, even if a store over-selects", () => {
  // A store that returned extra secret columns must not leak them: the builder copies named fields only.
  const leaky = rows("u-1") as any;
  leaky.sessions[0].refreshTokenHash = "hash-secret";
  leaky.sessions[0].familyId = "family-secret";
  leaky.signInMethods[0].providerSubject = "sub-secret";
  leaky.securityEvents[0].metadata = { secret: "meta-secret" };
  const blob = JSON.stringify(buildAccountDataReport(leaky, T0));
  for (const leak of ["hash-secret", "family-secret", "sub-secret", "meta-secret"]) assert.ok(!blob.includes(leak), `report must not include ${leak}`);
  for (const bad of FORBIDDEN) assert.ok(!blob.includes(bad), `report must not include ${bad}`);
});

test("a deleted account yields no report", () => {
  assert.equal(buildAccountDataReport(rows("u-1", { account: null }), T0), null);
});

test("more rows than the limit are flagged as truncated, never silently cut", () => {
  const many = Array.from({ length: ACCOUNT_DATA_ROW_LIMIT + 1 }, () => ({ eventType: "login_success", createdAt: T0 }));
  const report = buildAccountDataReport(rows("u-1", { securityEvents: many }), T0)!;
  assert.equal(report.securityEvents.length, ACCOUNT_DATA_ROW_LIMIT);
  assert.equal(report.truncated.securityEvents, true);
  assert.equal(report.truncated.sessions, false);
});

test("every processor names a location and a role", () => {
  const keys = new Set<string>();
  for (const p of DATA_PROCESSORS) {
    assert.ok(p.location.length > 0 && p.purpose.length > 0 && p.data.length > 0, p.key);
    assert.ok(p.role === "processor" || p.role === "independent", p.key);
    assert.ok(!keys.has(p.key), `duplicate ${p.key}`);
    keys.add(p.key);
  }
});

test("the processor register doc names exactly the providers in code", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const doc = readFileSync(join(here, "..", "..", "..", "docs", "play-launch", "PROCESSOR_REGISTER.md"), "utf8");
  const inDoc = new Set([...doc.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]!));
  assert.deepEqual([...inDoc].sort(), DATA_PROCESSORS.map((p) => p.key).sort());
});

// ---- HTTP ------------------------------------------------------------------

const cfg = resolveIdentityConfig(
  {
    NODE_ENV: "test",
    IDENTITY_SESSION_PEPPER: "x".repeat(24),
    IDENTITY_OTP_PEPPER: "y".repeat(24),
    IDENTITY_AUTH_DOMAIN: "movenrun.test",
    IDENTITY_ALLOWED_CHAIN_IDS: "84532",
  },
  { requireSecrets: true },
);
assert.ok(cfg.ok);
const delivery = new EmailOtpDeliveryDouble();
const services = createIdentityServices(createInMemoryStores(), cfg.config, { emailDelivery: delivery });

const asked: string[] = [];
let gone = false;
const fakeStore: AccountDataStore = {
  async collect(userId) {
    asked.push(userId);
    return rows(userId, gone ? { account: null } : {});
  },
};

const app = express();
app.use(express.json());
app.use("/with", createIdentityRouter(services, { emailOtpEnabled: true, accountData: fakeStore }));
app.use("/without", createIdentityRouter(services, { emailOtpEnabled: true }));
app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ error: { code: "internal" } });
});

let server: Server;
let base: string;

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, json: (await res.json().catch(() => null)) as any };
}

async function login(email: string): Promise<{ token: string; userId: string }> {
  await call("POST", "/with/auth/email/begin", { email });
  const res = await call("POST", "/with/auth/email/complete", { email, code: delivery.lastCodeFor(email)! });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  return { token: res.json.session.accessToken, userId: res.json.user.id };
}

before(async () => {
  await new Promise<void>((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server?.close());

test("GET /account/data denies without a bearer token", async () => {
  const res = await call("GET", "/with/account/data");
  assert.equal(res.status, 401);
  assert.equal(asked.length, 0);
});

test("GET /account/data fails closed when no store is wired", async () => {
  const { token } = await login("nostore@example.com");
  const res = await call("GET", "/without/account/data", undefined, token);
  assert.equal(res.status, 503);
  assert.equal(res.json.error.code, "provider_not_configured");
});

test("GET /account/data reads only the session's own account and is never cached", async () => {
  const { token, userId } = await login("access@example.com");
  const before = asked.length;
  const res = await call("GET", "/with/account/data?userId=someone-else", undefined, token);
  assert.equal(res.status, 200);
  assert.deepEqual(asked.slice(before), [userId]);
  assert.equal(res.json.account.id, userId);
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("GET /account/data is 404 once the account is gone", async () => {
  const { token } = await login("gone@example.com");
  gone = true;
  try {
    const res = await call("GET", "/with/account/data", undefined, token);
    assert.equal(res.status, 404);
  } finally {
    gone = false;
  }
});
