import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createSessionClock } from "../sessionClock";
import { awayTooLong, joinsAcrossGlance, MAX_GLANCE_MS } from "../backgroundGlance";

const T = 1_756_000_000_000;

test("reading one message is a glance, a longer time away is a gap", () => {
  assert.equal(awayTooLong(12_000), false);
  assert.equal(awayTooLong(MAX_GLANCE_MS), false);
  assert.equal(awayTooLong(MAX_GLANCE_MS + 1), true);
});

test("a time that cannot be right is not a glance", () => {
  assert.equal(awayTooLong(-1), true);
  assert.equal(awayTooLong(Number.NaN), true);
});

test("neither a sleeping timer nor a clock set back makes a long spell look short", () => {
  let wall = T, mono = 0;
  const clock = createSessionClock(() => wall, () => mono);
  assert.equal(clock.resume(), null, "never left");
  clock.suspend();
  wall += 300_000; mono += 2_000;
  assert.equal(clock.resume(), 300_000, "the monotonic source slept");
  clock.suspend();
  wall -= 3_600_000; mono += 90_000;
  assert.equal(clock.resume(), 90_000, "the phone clock was set back");
  assert.equal(clock.resume(), null);
});

test("only a step made on foot joins the two sides", () => {
  assert.equal(joinsAcrossGlance(28, T, T + 20_000), true);
  assert.equal(joinsAcrossGlance(200, T, T + 20_000), false);
  assert.equal(joinsAcrossGlance(5, T, T), false);
});

test("the live screen breaks the route after a gap and keeps recording the spell as time away", () => {
  const screen = readFileSync(join(process.cwd(), "app/move/session.tsx"), "utf8");
  assert.match(screen, /if \(awayTooLong\(awayMs\)\) continuityBrokenRef\.current = true;\s*else glanceRef\.current = true;/);
  assert.match(screen, /!joinsAcrossGlance\([^)]*\)\) \{\s*continuityBrokenRef\.current = true;/);
  assert.match(screen, /recordGap\(gapsRef\.current, startedAt, at\)/);
});
