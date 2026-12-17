/** Exercise serialized requests through the production movement router and
 * real verification, GPS, H3 and sealing. Only storage, bearer resolution and
 * time are injected; PostgreSQL persistence has a separate integration suite. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { RouteStatus } from "@movenrun/shared";
import { DEFAULT_MOVEMENT_MODE, SESSION_RULES_VERSION } from "@movenrun/shared/session";
import { IdentityError } from "../../identity/domain/errors.js";
import { GpsService } from "../../services/gps.service.js";
import { HexService } from "../../services/hex.service.js";
import type { MovementObservation } from "../domain/types.js";
import { InMemoryMovementVerificationRepository } from "../repositories/interfaces.js";
import { MovementVerificationService } from "../services/movementVerification.service.js";
import { createMovementRouter } from "./router.js";
import { toValidatable } from "./productionRouter.js";
import { createSealPreview } from "../../../../mobile/src/lib/sealPreview.js";
import { toSubmission } from "../../../../mobile/src/lib/movementVerification.js";
import { MovementApiClient } from "../../../../mobile/src/services/movementApi.js";
import { AuthedJsonTransport } from "../../../../mobile/src/services/authedTransport.js";
import { evaluateSealing } from "@movenrun/shared/sealing";

const T0 = 1_756_000_000_000;
const OFFSETS = [
  [0, 0], [0, 20], [0, 40], [0, 60], [20, 60], [40, 60],
  [60, 60], [60, 40], [60, 20], [30, 30], [-30, 30], [-60, 30],
];

/** `later` moves the same shape to a different street and a later hour, for
 *  tests that need a second, genuinely different session on one account: the
 *  anti-cheat checks refuse an exact copy of a stored route, and a second run
 *  overlapping the first in time. */
function requestBody(sessionId = "session-http-provenance", later = 0) {
  const t0 = T0 + later * 60 * 60_000;
  const lat0 = 12.9716 + later * 0.01;
  return {
    sessionId,
    startTime: t0,
    endTime: t0 + 110_000,
    points: OFFSETS.map(([east, north], index) => ({
      lat: lat0 + north / 111_320,
      lng: 77.5946 + east / (111_320 * Math.cos(12.9716 * Math.PI / 180)),
      accuracy: 8,
      timestamp: t0 + index * 10_000,
    })),
    session: {
      mode: DEFAULT_MOVEMENT_MODE,
      rulesVersion: SESSION_RULES_VERSION,
      startedAt: t0 - 1_000,
      finishedAt: t0 + 130_000,
      pauses: [{ startedAt: t0 + 115_000, endedAt: t0 + 120_000 }],
    },
  };
}

function harness() {
  const repository = new InMemoryMovementVerificationRepository();
  const gps = new GpsService();
  const hex = new HexService();
  const measured: MovementObservation[] = [];
  let nextId = 0;
  const service = new MovementVerificationService({
    repository,
    generateId: () => `verification-${++nextId}`,
    now: () => T0 + 24 * 60 * 60_000,
    detectAnomalies: (observation) => {
      measured.push(observation);
      return gps.validateRoute(toValidatable(observation) as never);
    },
    calculateDistance: (points) => gps.calculateDistance(points),
    traversedHexIds: (points) => hex.getHexIdsForPoints(points),
  });
  return { repository, measured, service };
}

async function withServer(fn: (base: string, context: ReturnType<typeof harness>) => Promise<void>) {
  const context = harness();
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use("/movement", createMovementRouter({
    service: context.service,
    verifyBearer: async (token) => {
      if (token === "user-a-token") return { userId: "user-a" };
      if (token === "user-b-token") return { userId: "user-b" };
      throw new IdentityError(token === "expired-token" ? "session_expired" : "session_invalid");
    },
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}/movement/verify`, context);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

async function submit(base: string, body: unknown, authorization = "Bearer user-a-token") {
  const response = await fetch(base, {
    method: "POST",
    headers: { "content-type": "application/json", authorization },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test("HTTP provenance: the same route seals through the router and direct service", async () => {
  await withServer(async (base, { repository, measured }) => {
    const body = requestBody();
    const { sessionId, ...observation } = body;
    /* The direct path runs on its own store: the same file stored once and then
       uploaded again from a second account is exactly the replay the
       anti-cheat checks refuse. */
    const direct = await harness().service.submit({ userId: "direct-user", clientSessionId: sessionId, observation });
    assert.equal(direct.record.sealed, true, "the fixture must seal before comparing HTTP");
    assert.ok(direct.record.sealMethods?.includes("self_cross"));

    const http = await submit(base, body);
    assert.equal(http.status, 201);
    assert.equal(http.body.status, "verified");
    assert.equal(http.body.sealed, direct.record.sealed, "HTTP lost provenance: service-direct sealed but HTTP did not");
    assert.deepEqual(http.body.sealMethods, direct.record.sealMethods);
    assert.equal(http.body.sealCount, direct.record.sealEventCount);
    assert.equal(http.body.distanceMeters, direct.record.distanceMeters);
    assert.deepEqual(measured[0], observation, "the domain must receive the exact parsed metadata and observations");

    const stored = await repository.findByUserSession("user-a", sessionId);
    assert.ok(stored);
    assert.equal(stored.movementMode, body.session.mode);
    assert.equal(stored.rulesVersion, body.session.rulesVersion);
    assert.equal(stored.startedAt, body.session.startedAt);
    assert.equal(stored.finishedAt, body.session.finishedAt);
    assert.equal(stored.pausedMs, 5_000);
    for (const key of ["points", "pauses", "session", "intersection", "sealEvents", "xp", "owner", "capturedCells"]) {
      assert.ok(!(key in stored), `repository retained ${key}`);
      assert.ok(!(key in http.body), `response exposed ${key}`);
    }
  });
});

for (const count of [2049, 5000, 10000]) {
  test(`canonical ${count}-fix route crosses real mobile serialization and HTTP unchanged`, async () => {
    await withServer(async (base, { repository, measured }) => {
      const preview = createSealPreview(1)!;
      for (let i = 0; i < count; i++) {
        const [east, north] = i < OFFSETS.length ? OFFSETS[i]! : [-60 - (i - 11) * 20, 30];
        preview.push({ latitude: 12.9716 + north / 111320,
          longitude: 77.5946 + east / (111320 * Math.cos(12.9716 * Math.PI / 180)),
          accuracy: 8, timestamp: T0 + Math.min(i, 11) * 10000 + Math.max(0, i - 11) * 4000 });
      }
      const points = preview.snapshot();
      const session = { mode: "onFoot" as const, rulesVersion: 1, startedAt: T0,
        finishedAt: points[points.length - 1]!.timestamp + 1000, pauses: [] };
      const evidence = toSubmission({ points, session, durationMs: session.finishedAt - T0,
        finishedAt: session.finishedAt });
      const transport = new AuthedJsonTransport({ baseUrl: base.replace("/movement/verify", ""),
        loadAccessToken: async () => "user-a-token", performRefresh: async () => ({ kind: "rejected" }),
        error: (_status, code) => new Error(code) });
      const client = new MovementApiClient(transport);
      const sessionId = `canonical-http-${count}`;
      const request = { sessionId, ...evidence.observations, session };
      const result = await client.submit(request);
      assert.equal(result.verification.status, "verified");
      assert.equal(result.verification.distanceMeters, Math.round(preview.distanceMeters));
      assert.deepEqual(measured[0], { ...evidence.observations, session });
      const final = evaluateSealing({ session, points });
      assert.equal(final.events.filter((event) => event.method === "self_cross").length, preview.preview.sealedLoops);
      const record = await repository.findByUserSession("user-a", sessionId);
      assert.equal(record?.sealEventCount, final.events.length);
      const replay = await client.submit(request);
      assert.equal(replay.replayed, true);
      assert.deepEqual(replay.verification, result.verification);
    });
  });
}

for (const reason of ["pause", "gap"] as const) {
  test(`${reason} segment is absent from mobile distance and real HTTP sealing/measurement`, async () => {
    await withServer(async (base, { repository, measured }) => {
      const session = { mode: "onFoot" as const, rulesVersion: 1, startedAt: T0,
        finishedAt: T0 + 130000,
        pauses: reason === "pause" ? [{ startedAt: T0 + 91000, endedAt: T0 + 99000 }] : [] };
      const preview = createSealPreview(1, () => session.pauses)!;
      OFFSETS.forEach(([east, north], index) => preview.push({
        latitude: 12.9716 + north / 111320,
        longitude: 77.5946 + east / (111320 * Math.cos(12.9716 * Math.PI / 180)),
        accuracy: 8, timestamp: T0 + index * 10000,
        ...(reason === "gap" && index === 10 ? { breakBefore: true } : {}),
      }));
      const evidence = toSubmission({ points: preview.snapshot(), session, durationMs: 130000,
        finishedAt: session.finishedAt });
      const transport = new AuthedJsonTransport({ baseUrl: base.replace("/movement/verify", ""),
        loadAccessToken: async () => "user-a-token", performRefresh: async () => ({ kind: "rejected" }),
        error: (_status, code) => new Error(code) });
      const result = await new MovementApiClient(transport).submit({
        sessionId: `canonical-break-${reason}`, ...evidence.observations, session,
      });
      assert.equal(result.verification.status, "verified");
      assert.equal(result.verification.distanceMeters, Math.round(preview.distanceMeters));
      assert.deepEqual(measured[0].points, evidence.observations.points);
      const record = await repository.findByUserSession("user-a", `canonical-break-${reason}`);
      assert.deepEqual(record?.sealMethods, ["return_to_start"]);
      assert.equal(preview.preview.sealedLoops, 0);
    });
  });
}

test("HTTP provenance: pause timestamps reach sealing without reconstruction", async () => {
  await withServer(async (base) => {
    const body = requestBody();
    body.session.pauses = [{ startedAt: T0 + 91_000, endedAt: T0 + 99_000 }];
    const http = await submit(base, body);
    assert.equal(http.status, 201);
    assert.equal(http.body.status, "verified");
    assert.deepEqual(http.body.sealMethods, ["return_to_start"], "the paused crossing cannot be a self-cross seal");
    assert.equal(http.body.sealCount, 1);
  });
});

test("HTTP provenance: lifecycle contradictions are rejected before measurement", async () => {
  await withServer(async (base, { measured }) => {
    const cases = [
      { change: { startedAt: T0 + 1 }, reason: /begin before the session started/ },
      { change: { finishedAt: T0 + 100_000 }, reason: /continue after the session finished/ },
      { change: { startedAt: T0 + 140_000 }, reason: /finished before it started/ },
      { change: { pauses: [{ startedAt: T0 + 20_000, endedAt: T0 + 10_000 }] }, reason: /end before they begin/ },
      { change: { pauses: [{ startedAt: T0 - 2_000, endedAt: T0 }] }, reason: /fall outside the session/ },
      { change: { pauses: [
        { startedAt: T0 + 10_000, endedAt: T0 + 30_000 },
        { startedAt: T0 + 20_000, endedAt: T0 + 40_000 },
      ] }, reason: /overlap or are out of order/ },
    ];
    for (const [index, { change, reason }] of cases.entries()) {
      const body = requestBody(`session-contradiction-${index}`);
      const result = await submit(base, { ...body, session: { ...body.session, ...change } });
      assert.equal(result.status, 201, "structurally rejected evidence still has an idempotent result");
      assert.equal(result.body.status, "rejected", String(reason));
      assert.ok(result.body.rejectionReasons.some((value: string) => reason.test(value)));
      assert.equal(result.body.distanceMeters, null);
      assert.equal(result.body.sealed, null);
      assert.deepEqual(result.body.traversedHexIds, []);
      assert.ok(!JSON.stringify(result.body.rejectionReasons).includes(String(T0)));
    }
    assert.equal(measured.length, 0);
  });
});

test("HTTP provenance: immutable retries conflict and leave the first result untouched", async () => {
  await withServer(async (base, { measured }) => {
    const body = requestBody();
    const first = await submit(base, body);
    assert.equal(first.status, 201);
    for (const change of [
      { startedAt: T0 - 2_000 },
      { finishedAt: T0 + 140_000 },
      { pauses: [] },
    ]) {
      const changed = await submit(base, { ...body, session: { ...body.session, ...change } });
      assert.equal(changed.status, 409);
      assert.deepEqual(changed.body, { error: "session_metadata_conflict" });
    }
    const replay = await submit(base, body);
    assert.equal(replay.status, 200);
    assert.deepEqual(replay.body, first.body);
    assert.equal(measured.length, 1);
  });
});

test("HTTP provenance: legacy absence remains unknown and cannot backfill a stored result", async () => {
  await withServer(async (base, { repository }) => {
    const modern = requestBody();
    const { session: _session, ...legacy } = modern;
    const first = await submit(base, legacy);
    assert.equal(first.status, 201);
    assert.equal(first.body.status, "verified");
    assert.equal(first.body.sealed, null);
    assert.equal(first.body.sealMethods, null);
    assert.equal(first.body.sealCount, null);
    const replay = await submit(base, modern);
    assert.equal(replay.status, 200);
    assert.deepEqual(replay.body, first.body);
    const stored = await repository.findByUserSession("user-a", modern.sessionId);
    for (const key of ["movementMode", "rulesVersion", "startedAt", "finishedAt", "pausedMs"] as const) {
      assert.equal(stored?.[key], null);
    }

    const current = requestBody("session-current-legacy-retry", 1);
    const currentResult = await submit(base, current);
    const { session: _currentSession, ...oldRetry } = current;
    const oldResult = await submit(base, oldRetry);
    assert.equal(oldResult.status, 200);
    assert.equal(oldResult.body.sealed, true);
    assert.deepEqual(oldResult.body, currentResult.body);
  });
});

test("HTTP provenance: strict schemas reject authority fields and unknown rules before storage", async () => {
  await withServer(async (base, { measured, repository }) => {
    const body = requestBody();
    const forbidden = [
      { sealed: true }, { sealMethods: ["self_cross"] }, { sealCount: 99 },
      { distanceMeters: 99_000 }, { durationSeconds: 1 }, { traversedHexIds: [] },
      { capturedCells: [] }, { xp: 100 }, { owner: "user-b" }, { userId: "user-b" },
      { trustScore: 1 }, { status: "verified" }, { heldCells: [] },
    ];
    const badBodies = [
      ...forbidden.map((extra) => ({ ...body, ...extra })),
      ...forbidden.map((extra) => ({ ...body, session: { ...body.session, ...extra } })),
      { ...body, session: { ...body.session, rulesVersion: 999 } },
      { ...body, session: { ...body.session, mode: "cycling" } },
      { ...body, points: [{ ...body.points[0], verified: true }, ...body.points.slice(1)] },
      { ...body, session: { ...body.session, pauses: [{ ...body.session.pauses[0], sealed: true }] } },
    ];
    for (const badBody of badBodies) {
      const result = await submit(base, badBody);
      assert.equal(result.status, 400);
      assert.equal(result.body.error.code, "invalid_request");
      assert.ok(!JSON.stringify(result.body).includes(String(body.points[0].lat)));
    }
    assert.equal(measured.length, 0);
    assert.equal(await repository.findByUserSession("user-a", body.sessionId), null);
  });
});

test("HTTP provenance: authentication remains authoritative and reads remain owner-scoped", async () => {
  await withServer(async (base, { repository, measured }) => {
    const body = requestBody();
    for (const authorization of ["", "Basic abc", "Bearer ", "Bearer unknown", "Bearer expired-token"]) {
      const result = await submit(base, { ...body, userId: "user-a" }, authorization);
      assert.equal(result.status, 401, "authentication precedes even strict body validation");
    }
    assert.equal(measured.length, 0);
    const mine = await submit(base, body);
    assert.equal(mine.status, 201);
    assert.ok(await repository.findByUserSession("user-a", body.sessionId));
    assert.equal(await repository.findByUserSession("user-b", body.sessionId), null);
    const theirs = await fetch(`${base}/${body.sessionId}`, { headers: { authorization: "Bearer user-b-token" } });
    assert.equal(theirs.status, 404);
    const own = await fetch(`${base}/${body.sessionId}`, { headers: { authorization: "Bearer user-a-token" } });
    assert.equal(own.status, 200);
    assert.deepEqual(await own.json(), mine.body);
  });
});

test("verified history lists only the caller's own sessions, newest first, within bounds", async () => {
  await withServer(async (base) => {
    const root = base.replace(/\/verify$/, "");
    const post = (token: string, body: unknown) => fetch(base, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const list = (token: string | null, query = "") => fetch(`${root}/verifications${query}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    const older = requestBody("session-history-old1");
    const newer = { ...requestBody("session-history-new1"), startTime: T0 + 200_000, endTime: T0 + 310_000,
      points: requestBody().points.map((p) => ({ ...p, timestamp: p.timestamp + 200_000 })),
      session: { ...requestBody().session, startedAt: T0 + 199_000, finishedAt: T0 + 330_000, pauses: [] } };
    assert.equal((await post("user-a-token", older)).status, 201);
    assert.equal((await post("user-a-token", newer)).status, 201);
    assert.equal((await post("user-b-token", requestBody("session-history-bbb1"))).status, 201);

    assert.equal((await list(null)).status, 401);
    const mine = await (await list("user-a-token")).json() as { verifications: { sessionId: string }[] };
    assert.deepEqual(mine.verifications.map((v) => v.sessionId), ["session-history-new1", "session-history-old1"]);
    const theirs = await (await list("user-b-token")).json() as { verifications: { sessionId: string }[] };
    assert.deepEqual(theirs.verifications.map((v) => v.sessionId), ["session-history-bbb1"]);
    const one = await (await list("user-a-token", "?limit=1")).json() as { verifications: unknown[] };
    assert.equal(one.verifications.length, 1);
    for (const bad of ["?limit=0", "?limit=101", "?limit=abc", "?limit=1.5"]) {
      assert.equal((await list("user-a-token", bad)).status, 400, bad);
    }
    // Summaries only: no coordinates leave the server.
    assert.ok(!JSON.stringify(mine).includes("12.97"));
  });
});

test("a run voided after review reads back as a plain rejection the app can decode, alone and in a list", async () => {
  await withServer(async (base, { repository }) => {
    const transport = new AuthedJsonTransport({ baseUrl: base.replace("/movement/verify", ""),
      loadAccessToken: async () => "user-a-token", performRefresh: async () => ({ kind: "rejected" }),
      error: (_status, code) => new Error(code) });
    const client = new MovementApiClient(transport);
    const kept = await client.submit(requestBody("session-void-keep1"));
    assert.equal(kept.verification.status, "verified");
    const voided = await client.submit(requestBody("session-void-gone1", 3));
    assert.equal(voided.verification.status, "verified");

    /* What the admin void does to the row: status and reasons change, the
       measurement and seal stay for the review record. */
    const row = await repository.findByUserSession("user-a", "session-void-gone1");
    assert.ok(row && row.distanceMeters !== null);
    Object.assign(row, {
      status: "rejected",
      rejectionReasons: [...row.rejectionReasons, "voided_by_review"],
      sealed: row.sealed ?? false,
      sealMethods: row.sealMethods ?? [],
      sealEventCount: row.sealEventCount ?? 0,
    });

    const one = await client.get("session-void-gone1");
    assert.equal(one.status, "rejected");
    assert.equal(one.distanceMeters, null);
    assert.deepEqual(one.traversedHexIds, []);
    assert.equal(one.sealed, null);
    assert.deepEqual(one.rejectionReasons, ["voided_by_review"]);

    const list = await client.list();
    assert.deepEqual(list.map((v) => [v.sessionId, v.status]).sort(), [
      ["session-void-gone1", "rejected"],
      ["session-void-keep1", "verified"],
    ]);

    /* The private row is untouched: only the public shape is normalised. */
    const after = await repository.findByUserSession("user-a", "session-void-gone1");
    assert.ok(after && after.distanceMeters !== null);
  });
});
