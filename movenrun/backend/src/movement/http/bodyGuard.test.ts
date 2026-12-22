/** The movement upload reads its body only after the rate limit and the
 *  sign-in check, and refuses shapes that cannot be a session before parsing. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import express from "express";
import { createErrorHandler } from "../../api/errorHandler.js";
import { IdentityError } from "../../identity/domain/errors.js";
import type { MovementVerificationService } from "../services/movementVerification.service.js";
import { assertPlausibleBody, createMovementRouter } from "./router.js";
import { MAX_PAUSES, MAX_POINTS, submitMovementSchema } from "./validation.js";

const T0 = 1_756_000_000_000;

function body(points = 2, fraction = 0, pauses = 1) {
  return {
    sessionId: "session-body-guard",
    startTime: T0 + fraction,
    endTime: T0 + points * 1_000 + fraction,
    points: Array.from({ length: points }, (_, i) => ({
      lat: 12.971612345678, lng: 77.594612345678, accuracy: 8, timestamp: T0 + i * 1_000 + fraction, breakBefore: false,
    })),
    session: {
      mode: "onFoot", rulesVersion: 1, startedAt: T0 + fraction, finishedAt: T0 + 20_000_000 + fraction,
      pauses: Array.from({ length: pauses }, (_, i) => ({ startedAt: T0 + i * 10 + fraction, endedAt: T0 + i * 10 + 5 + fraction })),
    },
    motion: { steps: 100 },
  };
}

async function withServer(fn: (post: (payload: string, headers?: Record<string, string>) => Promise<Response>, seen: { submitted: any[]; bodies: unknown[] }) => Promise<void>, writeLimiter?: express.RequestHandler) {
  const seen = { submitted: [] as any[], bodies: [] as unknown[] };
  const service = {
    submit: async (input: unknown) => {
      seen.submitted.push(input);
      return { created: true, record: { clientSessionId: "session-body-guard", status: "verified", createdAt: new Date(T0) } };
    },
  } as unknown as MovementVerificationService;
  const app = express();
  app.use("/movement", createMovementRouter({
    service,
    writeLimiter,
    verifyBearer: async (token) => {
      if (token !== "good") throw new IdentityError("session_invalid");
      return { userId: "user-a" };
    },
  }));
  app.use(((error, req, _res, next) => { seen.bodies.push(req.body); next(error); }) as express.ErrorRequestHandler);
  app.use(createErrorHandler(() => {}));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn((payload, headers = {}) => fetch(`http://127.0.0.1:${port}/movement/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer good", ...headers },
      body: payload,
    }), seen);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("without a valid sign-in the body is never read, whatever it holds", async () => {
  await withServer(async (post) => {
    /* Unparseable: a 400 here would prove the body was read first. */
    assert.equal((await post("{not json", { authorization: "Bearer bad" })).status, 401);
    assert.equal((await post("{not json", { authorization: "" })).status, 401);
    assert.equal((await post("{not json")).status, 400);
  });
});

test("nested or empty containers are refused before parsing, also when signed in", async () => {
  await withServer(async (post, seen) => {
    for (const payload of ["[".repeat(5_000) + "]".repeat(5_000), `[${"{},".repeat(20_000)}{}]`, "[[],[],[]]",
      `{"points":[${"0,".repeat(200_000)}0]}`]) {
      assert.equal((await post(payload)).status, 400);
    }
    assert.ok(seen.bodies.every((b) => b === undefined || Object.keys(b as object).length === 0));
    assert.equal(seen.submitted.length, 0);
    assert.equal((await post(JSON.stringify(body()), { "content-type": "application/json; charset=utf-7" })).status, 400);
  });
});

test("the largest honest session still fits", async () => {
  await withServer(async (post, seen) => {
    const response = await post(JSON.stringify(body(MAX_POINTS, 0, MAX_PAUSES)));
    assert.equal(response.status, 201);
    assert.equal(seen.submitted[0].observation.points.length, MAX_POINTS);
    assert.equal(seen.submitted[0].observation.session.pauses.length, MAX_PAUSES);
  });
});

test("fractions of a millisecond are dropped, and a retry reads the same", async () => {
  await withServer(async (post, seen) => {
    assert.equal((await post(JSON.stringify(body(3, 0.6875)))).status, 201);
    assert.equal((await post(JSON.stringify(body(3, 0.6875)))).status, 201);
    assert.equal((await post(JSON.stringify(body(3, 0)))).status, 201);
    assert.deepEqual(seen.submitted[0], seen.submitted[1]);
    assert.deepEqual(seen.submitted[0], seen.submitted[2]);
  });
});

test("times that are not real times are still refused", () => {
  for (const bad of [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, "1756000000000", null]) {
    assert.equal(submitMovementSchema.safeParse({ ...body(), startTime: bad }).success, false, String(bad));
  }
});

test("a rate-limited request is refused before its body is read", async () => {
  await withServer(async (post) => {
    assert.equal((await post("{not json")).status, 429);
  }, (_req, res) => { res.status(429).json({ error: "rate_limited" }); });
});

test("the deployed API has no body reader in front of the movement router", () => {
  const source = readFileSync(new URL("../../api/app.ts", import.meta.url), "utf8");
  assert.deepEqual([...source.matchAll(/^.*express\.json\(.*$/gm)].map((m) => m[0].trim()), [
    'app.use("/identity", express.json({ limit: "32kb" }));',
    'app.use("/admin", express.json({ limit: "16kb" }));',
  ]);
});

test("each limit of the shape check stands on its own", () => {
  const check = (text: string, encoding = "utf-8") => assertPlausibleBody(null, null, Buffer.from(text), encoding);
  check(JSON.stringify(body(MAX_POINTS, 0, MAX_PAUSES)));
  assert.throws(() => check("[[[")); // lists
  assert.throws(() => check("{}".repeat(MAX_POINTS + MAX_PAUSES + 4))); // objects
  assert.throws(() => check("0,".repeat(MAX_POINTS * 7 + MAX_PAUSES * 2 + 21))); // values
  assert.throws(() => check("{}", "utf-7"));
});
