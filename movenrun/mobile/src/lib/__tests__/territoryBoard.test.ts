import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_BOARD, agoLabel, centroid, contestPoint, flagArea, heldKm2, nearestPoint, parsePathPoints,
} from "../territoryBoard";

test("path points are read from M/L commands", () => {
  assert.deepEqual(parsePathPoints("M0 0 L10 0 L10 10 Z"), [[0, 0], [10, 0], [10, 10]]);
});

test("centroid of a square is its middle", () => {
  const [x, y] = centroid([[0, 0], [10, 0], [10, 10], [0, 10]]);
  assert.ok(Math.abs(x - 5) < 1e-9 && Math.abs(y - 5) < 1e-9);
});

test("nearest point picks the closest vertex", () => {
  assert.deepEqual(nearestPoint([[0, 0], [9, 9]], [8, 8]), [9, 9]);
});

test("every sample area is a closed road outline inside the board", () => {
  for (const a of SAMPLE_BOARD.areas) {
    assert.match(a.d, /Z\s*$/, `${a.id} closes`);
    const pts = parsePathPoints(a.d);
    assert.ok(pts.length >= 8, `${a.id} follows roads, not a box`);
    assert.ok(a.centre[0] > 0 && a.centre[0] < 100 && a.centre[1] > 0 && a.centre[1] < 100);
  }
});

test("the flag sits on your largest area and war stats add up", () => {
  assert.equal(flagArea(SAMPLE_BOARD.areas)?.id, "jamia");
  assert.equal(SAMPLE_BOARD.war.heldKm2, heldKm2(SAMPLE_BOARD.areas));
  assert.equal(SAMPLE_BOARD.war.areas, 2);
});

test("a contested area points at a vertex of its own outline", () => {
  const jamia = SAMPLE_BOARD.areas.find((a) => a.id === "jamia")!;
  const zakir = SAMPLE_BOARD.areas.find((a) => a.id === jamia.contestedBy)!;
  const p = contestPoint(jamia, zakir);
  assert.ok(parsePathPoints(jamia.d).some((q) => q[0] === p[0] && q[1] === p[1]));
});

test("alert stamps read short", () => {
  assert.equal(agoLabel(4), "4m");
  assert.equal(agoLabel(180), "3h");
  assert.equal(agoLabel(3000), "2d");
});

test("a replay outline fits its box and stays closed", async () => {
  const { fitPath } = await import("../territoryBoard");
  const p = fitPath(SAMPLE_BOARD.areas[0].d, 160, 10);
  assert.match(p, /Z$/);
  for (const [x, y] of parsePathPoints(p)) assert.ok(x >= 9.9 && x <= 150.1 && y >= 9.9 && y <= 150.1);
});
