/**
 * Terms and privacy consent routes over in-memory stores. Checks that the
 * routes deny without a session, fail closed when no store is wired, accept
 * only the current version with every required box, keep the first acceptance
 * time on a repeat, let motion sensors be switched both ways, take the
 * account from the session only, and never leak ids or secrets.
 * Loopback only (127.0.0.1), no external network.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import { AddressInfo } from "node:net";
import { createInMemoryStores } from "../repositories/memory.js";
import { resolveIdentityConfig } from "../config.js";
import { createIdentityServices } from "../http/wiring.js";
import { createIdentityRouter } from "../http/router.js";
import { EmailOtpDeliveryDouble } from "../testDoubles/index.js";
import { CURRENT_LEGAL_VERSION, createInMemoryLegalConsentStore, toPublicConsent } from "./legalConsent.js";

const cfg = resolveIdentityConfig(
  {
    NODE_ENV: "test",
    IDENTITY_SESSION_PEPPER: "x".repeat(24),
    IDENTITY_OTP_PEPPER: "y".repeat(24),
    IDENTITY_AUTH_DOMAIN: "movenrun.test",
    IDENTITY_ALLOWED_CHAIN_IDS: "84532",
  },
  { requireSecrets: true }
);
assert.ok(cfg.ok);

const delivery = new EmailOtpDeliveryDouble();
const services = createIdentityServices(createInMemoryStores(), cfg.config, { emailDelivery: delivery });
const consents = createInMemoryLegalConsentStore();

function appWith(store: typeof consents | null) {
  const app = express();
  app.use(express.json());
  app.use("/identity", createIdentityRouter(services, { emailOtpEnabled: true, legalConsents: store }));
  app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: { code: "internal" } });
  });
  return app;
}

let server: Server;
let unwired: Server;
let base: string;
let baseUnwired: string;

before(async () => {
  await new Promise<void>((r) => { server = appWith(consents).listen(0, "127.0.0.1", r); });
  await new Promise<void>((r) => { unwired = appWith(null).listen(0, "127.0.0.1", r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  baseUnwired = `http://127.0.0.1:${(unwired.address() as AddressInfo).port}`;
});
after(() => { server?.close(); unwired?.close(); });

async function call(method: "GET" | "POST", path: string, body?: unknown, token?: string, at = base) {
  const res = await fetch(at + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
}

async function login(email: string): Promise<string> {
  await call("POST", "/identity/auth/email/begin", { email });
  const res = await call("POST", "/identity/auth/email/complete", { email, code: delivery.lastCodeFor(email)! });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  return res.json.session.accessToken;
}

const full = (over: Record<string, unknown> = {}) => ({
  version: CURRENT_LEGAL_VERSION,
  termsAccepted: true,
  privacyAcknowledged: true,
  ageConfirmed: true,
  motionSensors: false,
  ...over,
});

test("consent routes deny without a bearer token", async () => {
  assert.equal((await call("GET", "/identity/legal/consent")).status, 401);
  assert.equal((await call("POST", "/identity/legal/consent", full())).status, 401);
  assert.equal((await call("POST", "/identity/legal/consent/motion", { motionSensors: true })).status, 401);
});

test("consent routes fail closed when no store is wired", async () => {
  await call("POST", "/identity/auth/email/begin", { email: "unwired@example.com" }, undefined, baseUnwired);
  const done = await call("POST", "/identity/auth/email/complete", { email: "unwired@example.com", code: delivery.lastCodeFor("unwired@example.com")! }, undefined, baseUnwired);
  const token = done.json.session.accessToken;
  const res = await call("GET", "/identity/legal/consent", undefined, token, baseUnwired);
  assert.equal(res.status, 503);
  assert.equal(res.json.error.code, "provider_not_configured");
});

test("a new account has not accepted the current version", async () => {
  const token = await login("fresh@example.com");
  const res = await call("GET", "/identity/legal/consent", undefined, token);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { currentVersion: CURRENT_LEGAL_VERSION, accepted: false, consent: null });
});

test("every required box must be ticked", async () => {
  const token = await login("boxes@example.com");
  for (const bad of [
    { termsAccepted: false },
    { privacyAcknowledged: false },
    { ageConfirmed: false },
    { motionSensors: "yes" },
  ]) {
    const res = await call("POST", "/identity/legal/consent", full(bad), token);
    assert.equal(res.status, 400, JSON.stringify(bad));
  }
  const missing = full();
  delete (missing as any).ageConfirmed;
  assert.equal((await call("POST", "/identity/legal/consent", missing, token)).status, 400);
  assert.equal((await call("GET", "/identity/legal/consent", undefined, token)).json.accepted, false);
});

test("an older version is refused so the app shows the new text first", async () => {
  const token = await login("old@example.com");
  const res = await call("POST", "/identity/legal/consent", full({ version: "v1-2026-11-02" }), token);
  assert.equal(res.status, 409);
  assert.equal(res.json.error.code, "conflict");
});

test("unknown fields such as a user id are rejected", async () => {
  const token = await login("strict@example.com");
  const res = await call("POST", "/identity/legal/consent", full({ userId: "someone-else" }), token);
  assert.equal(res.status, 400);
});

test("accepting records the version, and a repeat keeps the first time", async () => {
  const token = await login("accept@example.com");
  const first = await call("POST", "/identity/legal/consent", full(), token);
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.accepted, true);
  assert.equal(first.json.consent.version, CURRENT_LEGAL_VERSION);
  assert.equal(first.json.consent.ageConfirmed, true);
  assert.equal(first.json.consent.motionSensors, false);
  await new Promise((r) => setTimeout(r, 5));
  const again = await call("POST", "/identity/legal/consent", full({ motionSensors: true }), token);
  assert.equal(again.status, 200);
  assert.equal(again.json.consent.acceptedAt, first.json.consent.acceptedAt);
  assert.equal(again.json.consent.motionSensors, true);
  const blob = JSON.stringify(again.json);
  for (const bad of ["userId", "user_id", "\"id\"", "accessToken", "pepper"]) {
    assert.ok(!blob.includes(bad), `response must not include ${bad}`);
  }
});

test("motion sensors can be switched off as easily as on", async () => {
  const token = await login("motion@example.com");
  const before = await call("POST", "/identity/legal/consent/motion", { motionSensors: true }, token);
  assert.equal(before.status, 409, "needs the terms first");
  await call("POST", "/identity/legal/consent", full({ motionSensors: true }), token);
  const off = await call("POST", "/identity/legal/consent/motion", { motionSensors: false }, token);
  assert.equal(off.status, 200);
  assert.equal(off.json.consent.motionSensors, false);
  const on = await call("POST", "/identity/legal/consent/motion", { motionSensors: true }, token);
  assert.equal(on.json.consent.motionSensors, true);
});

test("one account's acceptance never counts for another", async () => {
  const a = await login("alice-consent@example.com");
  const b = await login("bob-consent@example.com");
  await call("POST", "/identity/legal/consent", full(), a);
  assert.equal((await call("GET", "/identity/legal/consent", undefined, a)).json.accepted, true);
  assert.equal((await call("GET", "/identity/legal/consent", undefined, b)).json.accepted, false);
});

test("the in-memory store erases a user's rows", async () => {
  const store = createInMemoryLegalConsentStore();
  await store.accept("u1", { documentVersion: CURRENT_LEGAL_VERSION, motionSensors: false });
  await store.accept("u2", { documentVersion: CURRENT_LEGAL_VERSION, motionSensors: false });
  assert.equal(store.eraseUser("u1"), 1);
  assert.equal(store.size(), 1);
  assert.equal(toPublicConsent(await store.find("u1", CURRENT_LEGAL_VERSION)).accepted, false);
});
