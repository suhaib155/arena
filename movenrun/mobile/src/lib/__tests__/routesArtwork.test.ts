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
  return [...source.matchAll(/require\("\.\.\/\.\.\/(assets\/[^"]+\.(?:png|webp))"\)/g)].map((m) => m[1]);
}

test("every collection badge has a painted medal and a clay one", () => {
  const files = requiredAssets(read("src/components/BadgeStamp.tsx"));
  const ids = [...read("src/lib/zoneCollections.ts").matchAll(/\{ id: "([a-z0-9-]+)", title:/g)].map((m) => m[1]);
  assert.ok(ids.length >= 13, "the badge list was found");
  for (const id of ids) {
    for (const name of [`${id}.webp`, `${id}-clay.webp`]) {
      const rel = `assets/art/medals/${name}`;
      assert.ok(files.includes(rel), `${name} is drawn`);
      assert.ok(existsSync(join(ROOT, rel)), `${name} exists`);
    }
  }
});

test("every picture the app requires is in the repo", () => {
  for (const file of ["Art", "Land", "LoopFilm", "SkyScene", "BadgeStamp"]) {
    const files = requiredAssets(read(`src/components/${file}.tsx`));
    assert.ok(files.length > 0, `${file} draws something`);
    for (const rel of files) assert.ok(existsSync(join(ROOT, rel)), `${rel} exists`);
  }
});

test("a stamp carries no reward, rarity or value", () => {
  // Code only: the header comment names these words to rule them out.
  const code = read("src/components/BadgeStamp.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /\b(rarity|rare|legendary|reward|MOVE|token|price|value)\b/i);
});

test("the loop-closed moment is gated on a closed route and holds still for reduced motion", () => {
  const celebration = read("src/components/LoopClosedCelebration.tsx");
  assert.match(celebration, /useReducedMotion\(\)/);
  assert.match(celebration, /<LoopFilm/);

  const summary = read("app/move/summary.tsx");
  assert.match(summary, /\{loopShape \? \(\s*<FadeSlideIn>\s*<LoopClosedCelebration/);
  // The words and the fill are one answer: the shape the loop rule returned.
  assert.match(summary, /seal\?\.sealed \? loopGeometryForRoute\(session\) : null/);
  assert.match(summary, /loops=\{loopShape\?\.rings\}/);
});

test("no artwork file is named for a hexagon or grid", () => {
  const all = [
    ...requiredAssets(read("src/components/BadgeStamp.tsx")),
    ...requiredAssets(read("src/components/LoopFilm.tsx")),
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

test("the title face is bundled with its licence", () => {
  const theme = read("src/theme.ts");
  for (const face of ["Bricolage_700Bold", "Bricolage_800ExtraBold"]) {
    assert.ok(existsSync(join(ROOT, `assets/fonts/bricolage/${face.replace("Bricolage", "BricolageGrotesque")}.ttf`)), `${face} is bundled`);
    assert.match(read("app/_layout.tsx"), new RegExp(face));
    assert.ok(theme.includes(`"${face}"`), `${face} drives titles`);
  }
  assert.match(read("assets/fonts/bricolage/OFL.txt"), /SIL Open Font License/i);
  assert.equal(existsSync(join(ROOT, "assets/fonts/lora")), false, "an unused face is not shipped");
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
  assert.doesNotMatch(read("app/territory/map.tsx"), />\{cell\.zone\.id\}/);
  assert.doesNotMatch(read("app/zone/[id].tsx"), />Common Zone</);
  assert.doesNotMatch(read("app/(tabs)/index.tsx"), /Preview zones/);
});

test("the opening film plays once, names no place and asks for no location", () => {
  const film = read("src/components/OpeningFilm.tsx");
  assert.match(film, /p\.loop = false/);
  assert.doesNotMatch(film, /p\.loop = true|\.replay\(|currentTime = 0/);
  assert.match(film, /addListener\("playToEnd", \(\) => \{ seen = true; onOver\(\); \}\)/);
  assert.match(film, /useState\(seen\)/, "coming back to the screen does not start it again");
  assert.doesNotMatch(film + read("app/welcome.tsx"), /Delhi|Lodhi|expo-location|requestForegroundPermissions/);
});
