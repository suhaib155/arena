import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Zone } from "@/types";
import { LAND_STAGES, landStage } from "../land";
import { getLevelInfo, XP_PER_LEVEL } from "../leveling";
import {
  FULL_LAND_LEVEL, GUIDE_STEPS, levelUp, MAP_SIGNS, NEW_PLACE, placeAtRisk, placeLabel, placeLook, skipDay, visitPlace, WALK_CHOICES,
  type PracticePlace,
} from "../mapGuide";
import { applyDefend, CAPTURE_CONTROL, CAPTURE_DEFENSE, HEALTH_LABEL, zoneStatus } from "../territory";

const MOBILE = resolve(__dirname, "../../..");
const read = (file: string) => readFileSync(resolve(MOBILE, file), "utf8");
const DAY = 86_400_000;
const WON = Date.UTC(2026, 11, 1, 6);

const realPlace: Zone = {
  id: "practice", name: "Practice", state: "yours", controlPercent: CAPTURE_CONTROL, defensePercent: CAPTURE_DEFENSE,
  lastTouchedAt: new Date(WON).toISOString(), capturedAt: new Date(WON).toISOString(), lastDefendedAt: new Date(WON).toISOString(), lastFortifiedAt: null, fortifyCount: 0, isDeedPreview: false, isDemo: false,
};

test("the practice place fades and recovers exactly like a real one", () => {
  let practice: PracticePlace = NEW_PLACE;
  for (let day = 0; practice.defense > 0; day++) {
    const now = WON + day * DAY;
    const real = zoneStatus(realPlace, now);
    assert.equal(practice.day, day);
    assert.equal(practice.defense, real.defense, `defense on day ${day}`);
    assert.equal(placeLabel(practice), HEALTH_LABEL[real.health], `label on day ${day}`);
    assert.equal(visitPlace(practice).defense, applyDefend(realPlace, now).defensePercent, `a visit on day ${day}`);
    practice = skipDay(practice);
  }
  const empty = zoneStatus(realPlace, WON + practice.day * DAY);
  assert.equal(empty.defense, 0);
  assert.equal(placeLabel(practice), HEALTH_LABEL[empty.health], "the game stops before the label would change again");
});

test("the place is only saved by a visit that comes after it was at risk", () => {
  assert.equal(visitPlace(NEW_PLACE).saved, false);
  let place = NEW_PLACE;
  while (!placeAtRisk(place)) place = skipDay(place);
  assert.equal(place.wasAtRisk, true);
  const saved = visitPlace(place);
  assert.equal(saved.saved, true);
  assert.equal(placeAtRisk(saved), false);
  assert.equal(visitPlace(visitPlace(saved)).defense, 100, "defense stops at 100");
});

test("the drawing gets poorer as the place fades and bright again after a visit", () => {
  const looks: number[] = [];
  let place = NEW_PLACE;
  for (; place.defense > 0; place = skipDay(place)) looks.push(placeLook(place));
  looks.push(placeLook(place));
  assert.equal(looks[0], 3);
  assert.equal(looks.at(-1), 0);
  assert.deepEqual(looks, [...looks].sort((a, b) => b - a));
  assert.equal(placeLook(visitPlace(skipDay(skipDay(NEW_PLACE)))), 3);
});

test("the land walks through every stage by the real level rule, and stops at the last", () => {
  let level = 1;
  for (let steps = 0; steps < LAND_STAGES.length - 1; steps++) {
    assert.equal(getLevelInfo(steps * XP_PER_LEVEL).level, level);
    assert.equal(landStage(level), level);
    level = levelUp(level);
  }
  assert.equal(level, FULL_LAND_LEVEL);
  assert.equal(levelUp(level), FULL_LAND_LEVEL);
  assert.ok(GUIDE_STEPS.find((s) => s.game === "grow")!.detail.includes(`${XP_PER_LEVEL} XP`));
});

test("one walk wins, and the other is still worth walking", () => {
  assert.equal(WALK_CHOICES.filter((c) => c.right).length, 1);
  assert.equal(WALK_CHOICES.find((c) => c.right)!.choice, "round");
  for (const { answer } of WALK_CHOICES) assert.match(answer, /^Earns XP/);
});

test("the dots to find lie inside the picture and never share a touch area", () => {
  const src = read("src/components/guide/ReadGame.tsx");
  const share = Number(/Math\.min\(SPOT, size \* ([\d.]+)\)/.exec(src)![1]);
  const ratio = 569 / 640;
  assert.ok(src.includes("SCENE_RATIO = 569 / 640"));
  for (const { x, y } of MAP_SIGNS) assert.ok(x > share / 2 && x < 1 - share / 2 && y > share / 2 && y < 1 - share / 2);
  for (const a of MAP_SIGNS) for (const b of MAP_SIGNS) {
    if (a === b) continue;
    const apart = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) * ratio);
    assert.ok(apart >= share, `${a.sign} and ${b.sign} are too close`);
  }
});

test("every game has its screen, its pictures and two short sets of words", () => {
  assert.equal(new Set(GUIDE_STEPS.map((s) => s.game)).size, GUIDE_STEPS.length);
  const guide = read("src/components/guide/MapGuide.tsx");
  for (const { game, title, detail, done } of GUIDE_STEPS) {
    assert.match(guide, new RegExp(`\\b${game}: \\w+Game,`));
    for (const line of [title, done.title]) assert.ok(line.length <= 22, line);
    for (const line of [detail, done.detail]) assert.ok(line.length <= 74, line);
  }
  for (const file of readdirSync(resolve(MOBILE, "src/components/guide"))) {
    for (const [, art] of read(`src/components/guide/${file}`).matchAll(/require\("\.\.\/\.\.\/\.\.\/(assets\/[^"]+)"\)/g)) {
      assert.ok(existsSync(resolve(MOBILE, art)), art);
    }
  }
});

test("the guide is practice: it saves nothing, gives nothing and draws no hexagons", () => {
  for (const file of readdirSync(resolve(MOBILE, "src/components/guide"))) {
    const src = read(`src/components/guide/${file}`);
    assert.doesNotMatch(src, /@\/store|useGameStore|AsyncStorage|fetch\(|expo-location/, file);
    assert.doesNotMatch(src, /hexagon/i, file);
  }
  assert.doesNotMatch(read("src/lib/mapGuide.ts"), /from "@\/store|AsyncStorage|react-native/);
  assert.match(GUIDE_STEPS.at(-1)!.done.detail, /practice/i);
});

test("dragging has a plain button for a screen reader or Reduce Motion", () => {
  const walk = read("src/components/guide/WalkGame.tsx");
  assert.match(walk, /const byButton = reducedMotion \|\| screenReader;/);
  assert.match(walk, /label="Walk the loop"/);
});
