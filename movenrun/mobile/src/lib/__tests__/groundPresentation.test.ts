/**
 * The small pure models behind the redesigned screens: which picture stands for
 * an icon, which land a level shows, which days the streak strip fills, how the
 * loop film is walked, and what the first-loop card says.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ART_NAMES, artForIcon } from "../art";
import { LAND_STAGES, landName, landStage, nextLandAddition } from "../land";
import { loopMoment } from "../loopMoment";
import { LOOP_LAST_FRAME, LOOP_WALK_END } from "../loopFilm";
import { MOVE_STYLES, firstLoopDistance, firstLoopProgress, readMoveStyle } from "../moveStyle";
import { formatQuestDuration } from "../questText";
import { SESSION_QUEST_ID, countMovementSessions } from "../sessionQuest";
import { streakWeek } from "../streakWeek";

test("an icon finds its picture whatever its outline, and an unknown one stays a glyph", () => {
  assert.equal(artForIcon("shield"), "shield");
  assert.equal(artForIcon("shield-outline"), "shield");
  assert.equal(artForIcon("footsteps-sharp"), "shoe");
  assert.equal(artForIcon("cube-outline"), null);
  for (const icon of ["walk", "map", "flash", "disc", "people", "flame"]) {
    assert.ok(ART_NAMES.includes(artForIcon(icon)!), icon);
  }
});

test("land follows the level, stops at the last drawing and survives a bad level", () => {
  assert.equal(landStage(1), 1);
  assert.equal(landStage(3.9), 3);
  assert.equal(landStage(40), LAND_STAGES.length);
  for (const bad of [0, -2, Number.NaN]) assert.equal(landStage(bad), 1);
  assert.equal(landName(2), LAND_STAGES[1].name);
  assert.equal(nextLandAddition(1), LAND_STAGES[1].added);
  assert.equal(nextLandAddition(LAND_STAGES.length), null);
});

test("the streak strip is seven local days ending today, filled only by real completions", () => {
  const now = new Date(2026, 11, 23, 9, 30);
  const at = (day: number, hour = 12) => ({ completedAt: new Date(2026, 11, day, hour).toISOString() });
  const week = streakWeek([at(23, 1), at(21), at(21, 20), at(10)], now);
  assert.equal(week.length, 7);
  assert.deepEqual(week.map((d) => d.done), [false, false, false, false, true, false, true]);
  assert.equal(week.filter((d) => d.isToday).length, 1);
  assert.equal(week[6].isToday, true);
  assert.equal(week[6].weekday, "Wednesday");
  assert.equal(new Set(week.map((d) => d.key)).size, 7);
});

test("the loop film closes after the walk, never before it", () => {
  assert.ok(LOOP_WALK_END < LOOP_LAST_FRAME);
});

test("a stored move style is read back exactly, and anything else is no answer", () => {
  for (const { id } of MOVE_STYLES) assert.equal(readMoveStyle(id), id);
  for (const raw of [null, "", "cycle", "WALK"]) assert.equal(readMoveStyle(raw), null);
  assert.equal(new Set(MOVE_STYLES.map((s) => firstLoopDistance(s.id))).size, MOVE_STYLES.length);
  assert.equal(firstLoopDistance(null), firstLoopDistance("walk"), "no answer suggests the shortest loop");
});

test("the first-loop card steps aside once there is a place", () => {
  assert.deepEqual(firstLoopProgress({ movementSessions: 0, places: 0 }), { moved: false, looped: false });
  assert.deepEqual(firstLoopProgress({ movementSessions: 2, places: 0 }), { moved: true, looped: false });
  assert.equal(firstLoopProgress({ movementSessions: 2, places: 1 }), null);
});

test("warmups do not count as moves", () => {
  const record = (questId: string) => ({ questId, completedAt: "2026-12-23T10:00:00.000Z" });
  assert.equal(countMovementSessions([record(SESSION_QUEST_ID), record("desk-reset"), record(SESSION_QUEST_ID)]), 2);
});

test("a warmup's length reads as words", () => {
  assert.equal(formatQuestDuration(45), "45 sec");
  assert.equal(formatQuestDuration(120), "2 min");
  assert.equal(formatQuestDuration(90), "1 min 30 sec");
});

test("the loop-closed moment is earned by a shape, a crossing or a real way round", () => {
  const at = (latitude: number, timestamp: number) => ({ latitude, longitude: 77.2, timestamp, accuracy: 5 });
  // About 111 m apart: a straight walk that ends inside the start radius.
  const points = [at(28.5, 0), at(28.501, 300_000)];
  const home = { sealed: true, loops: 0, cameHome: true };
  assert.equal(loopMoment({ seal: home, hasShape: false, points, distanceM: 116 }), null);
  assert.equal(loopMoment({ seal: home, hasShape: false, points, distanceM: 900 }), "home");
  const crossed = { sealed: true, loops: 1, cameHome: false };
  assert.equal(loopMoment({ seal: crossed, hasShape: false, points, distanceM: 1200 }), "crossed");
  assert.equal(loopMoment({ seal: crossed, hasShape: true, points, distanceM: 1200 }), "shape");
  assert.equal(loopMoment({ seal: null, hasShape: false, points, distanceM: 1200 }), null);
});
