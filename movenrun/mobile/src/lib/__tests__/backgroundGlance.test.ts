import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { awayTooLong, joinsAcrossGlance, MAX_GLANCE_MS } from "../backgroundGlance";

const T = 1_756_000_000_000;

test("reading one message is a glance, a longer time away is a gap", () => {
  assert.equal(awayTooLong(T, T + 12_000), false);
  assert.equal(awayTooLong(T, T + MAX_GLANCE_MS), false);
  assert.equal(awayTooLong(T, T + MAX_GLANCE_MS + 1), true);
});

test("without a fix before it, or with times that run backwards, it is a gap", () => {
  assert.equal(awayTooLong(0, T), true);
  assert.equal(awayTooLong(T, T - 1), true);
  assert.equal(awayTooLong(Number.NaN, T), true);
});

test("only a step made on foot joins the two sides", () => {
  assert.equal(joinsAcrossGlance(28, T, T + 20_000), true);
  assert.equal(joinsAcrossGlance(200, T, T + 20_000), false);
  assert.equal(joinsAcrossGlance(5, T, T), false);
});

test("the live screen breaks the route after a gap and keeps recording the spell as time away", () => {
  const screen = readFileSync(join(process.cwd(), "app/move/session.tsx"), "utf8");
  assert.match(screen, /if \(awayTooLong\(away\.lastFixMs, p\.timestamp\)\) \{\s*awayRef\.current = null;\s*continuityBrokenRef\.current = true;/);
  assert.match(screen, /!joinsAcrossGlance\([^)]*\)\) \{\s*continuityBrokenRef\.current = true;/);
  assert.match(screen, /recordGap\(gapsRef\.current, startedAt, at\)/);
});
