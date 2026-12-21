/**
 * Artwork guards for the Routes stamps and the loop-closed moment: every image
 * a component requires exists at each density, every stamp belongs to a real
 * collection badge, and the celebration only appears behind a rebuilt loop.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

function requiredAssets(source: string): string[] {
  return [...source.matchAll(/require\("\.\.\/\.\.\/(assets\/[^"]+\.png)"\)/g)].map((m) => m[1]);
}

test("every badge stamp exists at 1x, 2x and 3x", () => {
  const files = requiredAssets(read("src/components/BadgeStamp.tsx"));
  assert.ok(files.length >= 14, "13 badge stamps and the locked stamp");
  for (const rel of files) {
    for (const suffix of ["", "@2x", "@3x"]) {
      const path = join(ROOT, rel.replace(/\.png$/, `${suffix}.png`));
      assert.ok(existsSync(path), `${rel} ${suffix || "@1x"} exists`);
    }
  }
});

test("stamps are keyed by real collection badge ids", () => {
  const stamp = read("src/components/BadgeStamp.tsx");
  const defs = read("src/lib/zoneCollections.ts");
  const ids = [...stamp.matchAll(/^\s+"([a-z0-9-]+)": require\(/gm)].map((m) => m[1]);
  assert.equal(ids.length, 13);
  for (const id of ids) assert.ok(defs.includes(`id: "${id}"`), `${id} is a badge`);
});

test("a stamp carries no reward, rarity or value", () => {
  // Code only: the header comment names these words to rule them out.
  const code = read("src/components/BadgeStamp.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /\b(rarity|rare|legendary|reward|MOVE|token|price|value)\b/i);
});

test("the loop-closed layers exist and the moment is gated on a rebuilt loop", () => {
  const celebration = read("src/components/LoopClosedCelebration.tsx");
  const files = requiredAssets(celebration);
  assert.equal(files.length, 6);
  for (const rel of files) assert.ok(existsSync(join(ROOT, rel)), `${rel} exists`);
  assert.match(celebration, /useReducedMotion\(\)/);
  assert.match(celebration, /extrapolate: "clamp"/);

  const summary = read("app/move/summary.tsx");
  assert.match(summary, /\{loopShape \? \(\s*<FadeSlideIn>\s*<LoopClosedCelebration/);
});

test("no artwork file is named for a hexagon or grid", () => {
  const all = [
    ...requiredAssets(read("src/components/BadgeStamp.tsx")),
    ...requiredAssets(read("src/components/LoopClosedCelebration.tsx")),
  ];
  for (const rel of all) assert.doesNotMatch(rel, /hex|grid/i);
});

test("the player UI draws no hexagons or grid icons", () => {
  const { readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
  const walk = (dir: string): string[] =>
    readdirSync(join(ROOT, dir)).flatMap((name) => {
      const rel = `${dir}/${name}`;
      if (name === "__tests__" || name === "node_modules") return [];
      return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : /\.tsx?$/.test(name) ? [rel] : [];
    });
  assert.equal(existsSync(join(ROOT, "src/components/Hexagon.tsx")), false, "the hexagon component is gone");
  for (const rel of [...walk("app"), ...walk("src")]) {
    const code = read(rel);
    assert.doesNotMatch(code, /<Hexagon\b|components\/Hexagon/, `${rel} draws a hexagon`);
    assert.doesNotMatch(code, /"(grid|apps)-outline"/, `${rel} uses a grid icon`);
  }
});

test("Lora is bundled with its licence and drives titles", () => {
  for (const face of ["Lora_400Regular", "Lora_400Regular_Italic", "Lora_700Bold"]) {
    assert.ok(existsSync(join(ROOT, `assets/fonts/lora/${face}.ttf`)), `${face} is bundled`);
    assert.match(read("app/_layout.tsx"), new RegExp(`${face}: require\\("\\.\\./assets/fonts/lora/${face}\\.ttf"\\)`));
  }
  assert.match(read("assets/fonts/lora/OFL.txt"), /SIL Open Font License/);
  const theme = read("src/theme.ts");
  assert.match(theme, /display: \{\s*fontFamily: "Lora_700Bold"/);
  assert.match(theme, /title: \{\s*fontFamily: "Lora_700Bold"/);
});

test("the summary and profile show no grid cell counts or cell names", () => {
  const summary = read("app/move/summary.tsx");
  assert.doesNotMatch(summary, /Areas traversed|Common Zone|zone\{zonesTouched/);
  assert.match(summary, /loopShape \? "Closed loop" : "Your route"/);
  const profile = read("app/(tabs)/profile.tsx");
  assert.doesNotMatch(profile, /zones to explore|\$\{zones\.length\} zones/);
  assert.doesNotMatch(read("app/territory/map.tsx"), /Preview zones/);
});

test("no screen prints a map cell id or the grid name for a place", () => {
  assert.doesNotMatch(read("src/components/ZoneCard.tsx"), /\{zone\.id\}/);
  assert.doesNotMatch(read("app/zone/[id].tsx"), />Common Zone</);
  assert.doesNotMatch(read("app/(tabs)/index.tsx"), /Preview zones/);
});

test("the finish celebration's trail dots never sit on a regular hexagon", () => {
  const src = read("app/move/captured.tsx");
  const m = src.match(/const VERTEX_ANGLES = \[([^\]]*)\]/);
  assert.ok(m, "the trail dot angles are declared");
  const angles = m![1].split(",").map((a) => Number(a.trim()));
  const steps = angles.slice(1).map((a, i) => a - angles[i]!);
  assert.ok(!(angles.length === 6 && steps.every((d) => d === 60)), "six dots at 60 degree steps draw a hexagon");
});
