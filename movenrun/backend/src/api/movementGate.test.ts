import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";

import { createMovementPauseGate } from "./movementGate.js";

async function withGate(readPaused: () => Promise<boolean>, clock: { t: number }, fn: (post: () => Promise<Response>, get: () => Promise<Response>) => Promise<void>) {
  const app = express();
  app.use("/movement", createMovementPauseGate(readPaused, { now: () => clock.t, cacheMs: 5_000 }));
  app.use("/movement", (_req, res) => { res.status(201).json({ ok: true }); });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}/movement/verify`;
  try {
    await fn(() => fetch(url, { method: "POST" }), () => fetch(url));
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("uploads pass while the switch reads off, and stop while it reads on", async () => {
  let paused = false;
  const clock = { t: 0 };
  await withGate(async () => paused, clock, async (post) => {
    assert.equal((await post()).status, 201);
    paused = true;
    clock.t += 5_001;
    const refused = await post();
    assert.equal(refused.status, 503);
    assert.deepEqual(await refused.json(), { error: { code: "movement_paused" } });
  });
});

test("an unreadable switch refuses uploads, even right after it last read off", async () => {
  let fail = false;
  const clock = { t: 0 };
  await withGate(async () => { if (fail) throw new Error("db down"); return false; }, clock, async (post, get) => {
    assert.equal((await post()).status, 201);
    fail = true;
    clock.t += 5_001;
    const refused = await post();
    assert.equal(refused.status, 503);
    assert.deepEqual(await refused.json(), { error: { code: "movement_unavailable" } });
    assert.equal((await get()).status, 201, "reading history is never gated");
    fail = false;
    clock.t += 5_001;
    assert.equal((await post()).status, 201, "a good read reopens uploads");
  });
});

test("the switch is read at most once per cache window", async () => {
  let reads = 0;
  const clock = { t: 0 };
  await withGate(async () => { reads++; return false; }, clock, async (post) => {
    for (let i = 0; i < 4; i++) assert.equal((await post()).status, 201);
    assert.equal(reads, 1);
    clock.t += 5_001;
    await post();
    assert.equal(reads, 2);
  });
});
