import { test } from "node:test";
import assert from "node:assert/strict";
import { VIEWPORT_LIMIT, viewportAreas, type WorldArea } from "../worldTerritory";
import { SAMPLE_WORLD_AREAS } from "../worldTerritorySample";

const area = (id: string, km2: number, minLat: number, minLng: number): WorldArea => ({
  id, label: id, areaKm2: km2, slot: 0, shape: "M0 0 L100 0 L100 100 L0 100 Z",
  box: { minLat, maxLat: minLat + 0.01, minLng, maxLng: minLng + 0.01 },
});

test("only areas that touch the viewport are returned", () => {
  const areas = [area("in", 1, 28.6, 77.2), area("out", 5, 40, -70)];
  const got = viewportAreas(areas, { minLat: 28, maxLat: 29, minLng: 77, maxLng: 78 });
  assert.deepEqual(got.map((a) => a.id), ["in"]);
});

test("largest areas come first so a zoomed-out view shows what matters", () => {
  const areas = [area("small", 0.1, 10, 10), area("big", 2, 10, 10), area("mid", 1, 10, 10)];
  const got = viewportAreas(areas, { minLat: 0, maxLat: 20, minLng: 0, maxLng: 20 });
  assert.deepEqual(got.map((a) => a.id), ["big", "mid", "small"]);
});

test("one viewport never returns more than the limit", () => {
  const many = Array.from({ length: VIEWPORT_LIMIT + 50 }, (_, i) => area(`a${i}`, i, 10, 10));
  const got = viewportAreas(many, { minLat: 0, maxLat: 20, minLng: 0, maxLng: 20 });
  assert.equal(got.length, VIEWPORT_LIMIT);
});

test("every sample area is a closed captured shape, not a box", () => {
  assert.ok(SAMPLE_WORLD_AREAS.length >= 5);
  for (const a of SAMPLE_WORLD_AREAS) {
    assert.match(a.shape, /^M[\d. ]+(L[\d. ]+)+ Z$/, a.id);
    assert.ok(a.shape.split("L").length >= 8, `${a.id} should have a real outline`);
  }
});
