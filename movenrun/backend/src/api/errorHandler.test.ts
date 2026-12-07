import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import { createErrorHandler } from "./errorHandler.js";

async function withApp(run: (base: string, lines: string[]) => Promise<void>) {
  const lines: string[] = [];
  const app = express();
  app.use(express.json({ limit: "1kb" }));
  app.post("/identity/boom", () => { throw new TypeError("database exploded"); });
  app.get("/users/:address", () => {
    const err = Object.assign(new Error('invalid input syntax for type uuid: "PARAMSECRET"'), { code: "22P02" });
    throw err;
  });
  app.use(createErrorHandler((line) => lines.push(line)));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, lines); } finally { server.close(); }
}

test("a thrown error logs one JSON line with name and route, and no header or query values", async () => {
  await withApp(async (base, lines) => {
    const res = await fetch(`${base}/identity/boom?email=a%40b.example&token=QUERYSECRET`, {
      method: "POST",
      headers: { authorization: "Bearer HEADERSECRET", "content-type": "application/json", "x-request-id": "req-123" },
      body: JSON.stringify({ code: "BODYSECRET" }),
    });
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: "internal_error" });
    assert.equal(lines.length, 1);
    const entry = JSON.parse(lines[0]);
    assert.equal(entry.errorName, "TypeError");
    assert.equal(entry.route, "/identity/boom");
    assert.equal(entry.method, "POST");
    assert.equal(entry.status, 500);
    assert.equal(entry.requestId, "req-123");
    assert.equal(entry.message, undefined);
    assert.ok(Array.isArray(entry.stack) && entry.stack.every((f: string) => f.startsWith("at ")));
    assert.ok(!lines[0].includes("database exploded"));
    assert.ok(!Number.isNaN(Date.parse(entry.time)));
    for (const secret of ["HEADERSECRET", "QUERYSECRET", "BODYSECRET", "a%40b", "?"]) {
      assert.ok(!lines[0].includes(secret), `log line must not contain ${secret}`);
    }
  });
});

test("an unsafe request id is dropped, and a client error (bad JSON) is answered but not logged", async () => {
  await withApp(async (base, lines) => {
    await fetch(`${base}/identity/boom`, { method: "POST", headers: { "x-request-id": "bad id\twith spaces" } });
    assert.equal(JSON.parse(lines[0]).requestId, undefined);
    lines.length = 0;
    const res = await fetch(`${base}/identity/boom`, { method: "POST", headers: { "content-type": "application/json" }, body: "{nope" });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "invalid_request" });
    assert.equal(lines.length, 0);
  });
});

test("a value-bearing driver error logs its code and route template, never the message or parameter value", async () => {
  await withApp(async (base, lines) => {
    const res = await fetch(`${base}/users/PARAMSECRET`);
    assert.equal(res.status, 500);
    const entry = JSON.parse(lines[0]);
    assert.equal(entry.route, "/users/:address");
    assert.equal(entry.code, "22P02");
    assert.ok(!lines[0].includes("PARAMSECRET"), "log line must not contain the parameter value");
  });
});
