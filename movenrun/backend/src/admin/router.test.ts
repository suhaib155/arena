/**
 * The admin routes over real HTTP: sign-in, refusals, input checks and
 * headers. Access rules themselves are covered in service.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { randomBytes } from "node:crypto";
import { AdminService } from "./service.js";
import { MemoryAdminStore } from "./memoryStore.js";
import { createSecretBox } from "./secretBox.js";
import { createAdminRouter } from "./router.js";
import { totpCode, totpStep } from "./totp.js";

async function withServer(fn: (call: (method: string, path: string, body?: unknown, token?: string) => Promise<{ status: number; body: any; headers: Headers }>, store: MemoryAdminStore, tick: () => void) => Promise<void>) {
  const store = new MemoryAdminStore();
  let nowMs = Date.parse("2026-12-12T10:00:00Z");
  const service = new AdminService({
    store,
    secretBox: createSecretBox(randomBytes(32)),
    pepper: "router-test-pepper",
    verifyPlayer: async (token) => {
      const p = store.players.get(token.replace("player-token-", ""));
      if (!p) throw new Error("bad");
      return { userId: p.userId, securityVersion: p.securityVersion };
    },
    erasePlayer: async () => ({ users: 1 }),
    currentLegalVersion: "v2",
    now: () => new Date(nowMs),
  });
  const app = express();
  app.use("/admin", express.json({ limit: "16kb" }), createAdminRouter(service, { authLimit: 1000, generalLimit: 1000 }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/admin`;
  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
  };
  try { await fn(call, store, () => { nowMs += 30_000; }); } finally { server.close(); }
}

test("sign-in over HTTP, then role limits and input checks", async () => {
  await withServer(async (call, store, tick) => {
    store.addPlayer({ userId: "viewer1" });
    store.addMember("viewer1", "viewer");
    store.addPlayer({ userId: "player1" });

    const noToken = await call("GET", "/dashboard");
    assert.equal(noToken.status, 401);
    assert.equal(noToken.headers.get("cache-control"), "no-store");

    const notMember = await call("POST", "/auth/start", { playerAccessToken: "player-token-player1" });
    assert.equal(notMember.status, 403);
    assert.equal(notMember.body.error.code, "not_admin");

    const start = await call("POST", "/auth/start", { playerAccessToken: "player-token-viewer1" });
    assert.equal(start.status, 200);
    assert.equal(start.body.stage, "enroll");
    const code = totpCode(start.body.secret, totpStep(Date.parse("2026-12-12T10:00:00Z")));
    const extra = await call("POST", "/auth/verify", { pendingToken: start.body.pendingToken, code, isOwner: true });
    assert.equal(extra.status, 400, "unknown fields are refused");
    const verify = await call("POST", "/auth/verify", { pendingToken: start.body.pendingToken, code });
    assert.equal(verify.status, 200);
    const token = verify.body.token as string;
    assert.equal(verify.body.me.role, "viewer");
    tick();

    assert.equal((await call("GET", "/dashboard", undefined, token)).status, 200);
    const ban = await call("POST", "/players/player1/ban", { reason: "testing the rules" }, token);
    assert.equal(ban.status, 403);
    assert.equal(ban.body.error.code, "forbidden");
    assert.equal((await call("POST", "/players/player1/ban", { reason: "no" }, token)).status, 400, "a reason is required");
    assert.equal((await call("GET", "/players/bad%20id!", undefined, token)).status, 400);
    assert.equal((await call("PUT", "/players/player1", {}, token)).status, 405);
    assert.equal((await call("POST", "/controls/flags/anything", { reason: "testing", enabled: true }, token)).status, 404);

    assert.equal((await call("POST", "/auth/sign-out", undefined, token)).status, 200);
    assert.equal((await call("GET", "/dashboard", undefined, token)).status, 401);
  });
});
