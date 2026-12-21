/**
 * The motion choice follows the account, not the phone's permission.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  clearAccountMotionChoice,
  motionAllowedFor,
  motionEnabledFrom,
  onMotionWithdrawn,
  resetMotionChoiceForTests,
  setAccountMotionChoice,
} from "../motionChoice";

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), "utf8");
const answer = (over: Partial<{ accepted: boolean; version: string; motionSensors: boolean; consent: null }> = {}) => ({
  currentVersion: "v2-2026-12-12",
  accepted: over.accepted ?? true,
  consent: over.consent === null ? null : { version: over.version ?? "v2-2026-12-12", motionSensors: over.motionSensors ?? true },
});

beforeEach(() => resetMotionChoiceForTests());

test("unknown is off: nothing is allowed before the server answers", () => {
  assert.equal(motionAllowedFor("account-a"), false);
  assert.equal(motionAllowedFor(null), false);
});

test("only a yes on the current terms version counts", () => {
  assert.equal(motionEnabledFrom(answer()), true);
  assert.equal(motionEnabledFrom(answer({ motionSensors: false })), false);
  assert.equal(motionEnabledFrom(answer({ accepted: false })), false);
  assert.equal(motionEnabledFrom(answer({ version: "v1-old" })), false, "a choice on older terms does not carry over");
  assert.equal(motionEnabledFrom(answer({ consent: null })), false);
  assert.equal(motionEnabledFrom(null), false);
});

test("a yes belongs to one account and ends with sign-out", () => {
  setAccountMotionChoice("account-a", true);
  assert.equal(motionAllowedFor("account-a"), true);
  assert.equal(motionAllowedFor("account-b"), false, "another account never inherits it");
  clearAccountMotionChoice();
  assert.equal(motionAllowedFor("account-a"), false);
});

test("switching off, signing out and changing account each tell a running counter once", () => {
  let told = 0;
  const off = onMotionWithdrawn(() => { told++; });
  setAccountMotionChoice("account-a", true);
  setAccountMotionChoice("account-a", true);
  assert.equal(told, 0, "repeating a yes is not a withdrawal");
  setAccountMotionChoice("account-a", false);
  assert.equal(told, 1);
  setAccountMotionChoice("account-a", true);
  setAccountMotionChoice("account-b", true);
  assert.equal(told, 2, "a different account is a withdrawal for the first");
  clearAccountMotionChoice();
  assert.equal(told, 3);
  clearAccountMotionChoice();
  assert.equal(told, 3, "nothing to withdraw");
  off();
});

test("no automatic motion prompt: the tab shell reads the choice and asks nothing", () => {
  const tabs = read("app", "(tabs)", "_layout.tsx");
  assert.ok(tabs.includes("useAccountMotionChoice()"));
  assert.ok(!/askMotionAccessOnce|requestPermissionsAsync|useMotionAccessOnce/.test(tabs));
  const hook = read("src", "hooks", "useAccountMotionChoice.ts");
  assert.ok(!/askMotionAccessOnce|requestPermissionsAsync|expo-sensors/.test(hook), "reading the choice never prompts");
});

test("the phone's motion access is asked only right after the player switches motion on", () => {
  for (const file of [["src", "components", "MotionSensorChoice.tsx"], ["app", "consent.tsx"]]) {
    const src = read(...file);
    const confirmed = src.indexOf("motionEnabledFrom(state)");
    const ask = src.indexOf("askMotionAccessOnce(true)");
    assert.ok(confirmed > -1 && ask > confirmed, `${file.join("/")}: asks only after the server confirms a yes`);
    assert.match(src, /if \(\w+\) void askMotionAccessOnce\(true\)/, `${file.join("/")}: asks only on a yes`);
  }
});

test("the step counter checks the account choice before the sensor and while counting", () => {
  const counter = read("src", "services", "stepCounter.ts");
  const start = counter.slice(counter.indexOf("async start()"));
  assert.ok(start.indexOf("this.allowed()") > -1 && start.indexOf("this.allowed()") < start.indexOf("getMotionPermission()"),
    "the choice is checked before the phone's permission is even read");
  assert.ok(counter.includes("onMotionWithdrawn(() => this.stop())"), "a withdrawal stops a running count");
  const session = read("app", "move", "session.tsx");
  assert.ok(session.includes("new SessionStepCounter(currentAccountMotionAllowed)"));
});

test("both upload paths ask the account choice before sending a count", () => {
  assert.ok(read("app", "move", "summary.tsx").includes("motionAllowed: currentAccountMotionAllowed"));
  assert.ok(read("src", "hooks", "useVerificationRetry.ts").includes("motionAllowed: currentAccountMotionAllowed"));
});
