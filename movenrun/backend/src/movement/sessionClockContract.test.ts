/**
 * The app's session clock against the server's request schema.
 *
 * Each side was tested alone with whole-number times, so nobody noticed that
 * the real clock produced fractions the schema refuses: every walk of a
 * signed-in player came back as invalid_request. This runs the app's own
 * default clock, lifecycle and serialization into the real schema.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { submitMovementSchema } from "./http/validation.js";
import { createSessionClock } from "../../../mobile/src/lib/sessionClock.js";
import {
  finish, idleLifecycle, pause, requestStart, resume, sessionMetadata, trackerStarted,
} from "../../../mobile/src/lib/sessionLifecycle.js";

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 2));

test("a session timed by the app's real clock passes the server schema", async () => {
  for (let i = 0; i < 20; i++) {
    const clock = createSessionClock();
    let life = requestStart(idleLifecycle()).lifecycle;
    await tick();
    life = trackerStarted(life, { clientSessionId: `mv-clock-contract-${i}`, at: clock.now() }).lifecycle;
    const first = clock.now();
    await tick();
    life = pause(life, clock.now()).lifecycle;
    await tick();
    life = resume(life, clock.now()).lifecycle;
    await tick();
    const last = clock.now();
    life = finish(life, clock.now()).lifecycle;
    const session = sessionMetadata(life);
    assert.ok(session);
    assert.equal(session.pauses.length, 1);
    const parsed = submitMovementSchema.safeParse({
      sessionId: `mv-clock-contract-${i}`,
      startTime: first,
      endTime: last,
      points: [first, last].map((timestamp, n) => ({ lat: -30 + n / 1_000, lng: -140, accuracy: 8, timestamp })),
      session,
    });
    assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  }
});
