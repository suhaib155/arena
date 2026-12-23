import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function component(name: string): string {
  return readFileSync(join(process.cwd(), "src", "components", `${name}.tsx`), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
}

function assertReadOnly(src: string): void {
  assert.doesNotMatch(src, /useGameStore|useAuthStore|AsyncStorage|setState|setTotalXp|awardXp|completeQuest|completeSession|fetch\s*\(/);
}

function assertMissionTruth(src: string): void {
  assertReadOnly(src);
  assert.match(src, /task: Task/);
  assert.match(src, /<ScalePress to=\{0\.98\} onPress=\{onPress\}/);
  assert.match(src, /<Text style=\{styles\.title\}>\{task\.title\}<\/Text>/);
  assert.match(src, /<Text style=\{styles\.detail\}>\{task\.detail\}<\/Text>/);
  assert.match(src, /<Text style=\{styles\.progress\}>\{progressLabel\}<\/Text>/);
  assert.match(src, /\{task\.reward > 0 \? <View style=\{\[styles\.pill, styles\.rewardPill\]\}><Text style=\{styles\.reward\}>\{task\.reward\} XP to earn<\/Text><\/View> : null\}/);
  assert.doesNotMatch(src, /XP earned|XP awarded|claim reward|reward unlocked/i);
}

test("MissionCard presents the real task and its pending objective reward without awarding it", () => {
  assertMissionTruth(component("MissionCard"));
});

for (const [name, file, guard, mutate] of [
  ["fake mission reward", "MissionCard", assertMissionTruth, (src: string) => src.replace("{task.reward} XP to earn", "{99999} XP to earn")],
  ["pending reward described as earned", "MissionCard", assertMissionTruth, (src: string) => src.replace("XP to earn", "XP earned")],
  ["reward mutation on press", "MissionCard", assertMissionTruth, (src: string) => src.replace("onPress={onPress}", "onPress={() => awardXp(task.reward)}")],
] as const) {
  test(`Shared presentation guard rejects ${name}`, () => {
    const src = component(file);
    const mutated = mutate(src);
    assert.notEqual(mutated, src, "mutation must exercise current source");
    assert.throws(() => guard(mutated), assert.AssertionError);
  });
}
