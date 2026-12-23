import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { returnToToday } from "../todayNavigation";

test("Back to Today changes the route on the first tap even at a root summary", () => {
  const calls: string[] = [];
  returnToToday({ replace: path => calls.push(path) }, () => calls.push("released"));
  assert.deepEqual(calls, ["/(tabs)", "released"]);
});

test("both summary exit paths use explicit Today navigation", () => {
  const source = readFileSync("app/move/summary.tsx", "utf8");
  assert.equal((source.match(/returnToToday\(router, clearLastSession\)/g) ?? []).length, 2);
  assert.ok(!source.includes("router.dismissAll()"));
});

test("the visible Back to Today button asks before discarding an unsaved walk", () => {
  const source = readFileSync("app/move/summary.tsx", "utf8");
  const footer = source.slice(source.indexOf("<View style={styles.footer}>"));
  const button = footer.slice(footer.indexOf('label="Back to Today"'));
  assert.match(button.slice(0, button.indexOf("/>")), /onPress=\{leave\}/);
  assert.ok(!source.includes("onPress={done}"), "nothing on the screen may skip the question");
});
