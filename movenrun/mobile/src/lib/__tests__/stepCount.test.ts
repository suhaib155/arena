/**
 * The step count rules: what one run sends, and when the app asks for motion
 * access. Pure functions only; the native pedometer lives in
 * services/stepCounter.ts and is not loaded here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  MAX_SESSION_STEPS,
  MOTION_ASK_RECORD,
  readMotionAsked,
  sanitizeSteps,
  sessionSteps,
  shouldAskMotion,
  toMotion,
} from "../stepCount";

test("only whole step counts the server accepts survive", () => {
  assert.equal(sanitizeSteps(0), 0);
  assert.equal(sanitizeSteps(4_210), 4_210);
  assert.equal(sanitizeSteps(MAX_SESSION_STEPS), MAX_SESSION_STEPS);
  for (const bad of [-1, 1.5, MAX_SESSION_STEPS + 1, Number.NaN, Number.POSITIVE_INFINITY, "120", null, undefined, {}]) {
    assert.equal(sanitizeSteps(bad), null, `${String(bad)} is not a step count`);
  }
});

test("a counter that was not watching sends no count, so absence is never judged", () => {
  assert.equal(sessionSteps({ watching: false, latest: null }), null);
  assert.equal(sessionSteps({ watching: false, latest: 900 }), null);
});

test("a counter that watched and heard nothing sends zero, the case the check exists for", () => {
  assert.equal(sessionSteps({ watching: true, latest: null }), 0);
  assert.equal(sessionSteps({ watching: true, latest: 3_400 }), 3_400);
  assert.equal(sessionSteps({ watching: true, latest: -5 }), null, "a nonsense reading is dropped, not sent");
});

test("the motion field is one total and nothing else", () => {
  assert.deepEqual(toMotion(1_234), { steps: 1_234 });
  assert.deepEqual(toMotion(0), { steps: 0 });
  assert.equal(toMotion(null), undefined);
  assert.equal(toMotion(undefined), undefined);
  assert.equal(toMotion(2.5), undefined);
  assert.deepEqual(Object.keys(toMotion(10)!), ["steps"]);
});

test("motion access is asked once, after sign-in, only when the phone has no answer yet", () => {
  const base = { signedIn: true, askedBefore: false, permission: "undetermined" as const, available: true };
  assert.equal(shouldAskMotion(base), true);
  assert.equal(shouldAskMotion({ ...base, signedIn: false }), false, "never during account choice or the intro");
  assert.equal(shouldAskMotion({ ...base, askedBefore: true }), false, "never a second time");
  assert.equal(shouldAskMotion({ ...base, permission: "granted" }), false);
  assert.equal(shouldAskMotion({ ...base, permission: "denied" }), false, "a no is respected");
  assert.equal(shouldAskMotion({ ...base, available: false }), false, "no step sensor, no prompt");
});

test("the stored record says only that the app asked", () => {
  assert.equal(readMotionAsked(MOTION_ASK_RECORD), true);
  assert.equal(readMotionAsked(null), false);
  assert.equal(readMotionAsked("granted"), false);
});

test("the step counter only counts during a GPS run and the ask writes its record before prompting", () => {
  const svc = readFileSync(join(process.cwd(), "src", "services", "stepCounter.ts"), "utf8");
  assert.match(svc, /Pedometer/);
  const write = svc.indexOf("setItem(MOTION_ASK_STORAGE_KEY");
  const ask = svc.indexOf("requestPermissionsAsync");
  assert.ok(write > -1 && ask > -1 && write < ask, "the record is written before the prompt, so a crash cannot ask twice");
  const session = readFileSync(join(process.cwd(), "app", "move", "session.tsx"), "utf8");
  assert.match(session, /evidenceSourceRef\.current === "gps"[\s\S]{0,200}SessionStepCounter|SessionStepCounter[\s\S]{0,400}evidenceSourceRef\.current === "gps"/,
    "a demo route never starts the counter");
});
