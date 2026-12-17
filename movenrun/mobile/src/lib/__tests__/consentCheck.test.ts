/**
 * The consent check is retried until an answer is acted on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createConsentCheckTracker } from "../consentCheck";

test("one request per account at a time, and none once the answer was acted on", () => {
  const t = createConsentCheckTracker({ now: () => 0 });
  assert.equal(t.shouldStart("a"), true);
  t.started("a");
  assert.equal(t.shouldStart("a"), false, "a second screen change does not start a second request");
  assert.equal(t.shouldStart("b"), true, "another account is separate");
  t.finished("a", "settled");
  assert.equal(t.shouldStart("a"), false);
});

test("a failed check is tried again after the wait, not only at the next app start", () => {
  let clock = 0;
  const t = createConsentCheckTracker({ now: () => clock, retryAfterMs: 30_000 });
  t.started("a");
  t.finished("a", "failed");
  assert.equal(t.shouldStart("a"), false, "no hammering on every screen change");
  clock = 30_000;
  assert.equal(t.shouldStart("a"), true);
});

test("an answer that arrives over a screen the question must not cover is asked again on the next screen", () => {
  const t = createConsentCheckTracker({ now: () => 0 });
  t.started("a");
  t.finished("a", "deferred");
  assert.equal(t.shouldStart("a"), true);
});

test("sign-out forgets the account, so signing back in checks again", () => {
  const t = createConsentCheckTracker({ now: () => 0 });
  t.started("a");
  t.finished("a", "settled");
  t.forget("a");
  assert.equal(t.shouldStart("a"), true);
});

test("the gate never drops an answer because the screen changed while it was on its way", () => {
  const gate = readFileSync(join(process.cwd(), "src", "hooks", "useLegalConsentGate.ts"), "utf8");
  assert.ok(!gate.includes("checkedThisStart"), "nothing is marked checked before the answer");
  assert.ok(!/cancelled = true/.test(gate), "a screen change does not throw the answer away");
  assert.ok(gate.includes("pathRef.current"), "the screen is read when the answer arrives");
  const start = gate.indexOf("tracker.started(userId)");
  const settle = gate.indexOf('tracker.finished(userId, "settled")');
  assert.ok(start > -1 && settle > start, "settled only after the answer");
  assert.match(gate, /AppState\.addEventListener\("change"/, "a return to the foreground tries again");
});
