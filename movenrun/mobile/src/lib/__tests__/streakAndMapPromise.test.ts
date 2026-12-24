import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { currentStreak } from "../date";
import { buildTerritoryAlerts } from "../territoryAlerts";
import { CONSENT_SUMMARY } from "../legalConsent";
import { resolveReadiness } from "../moveReadiness";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const screens = (dir: string): string[] => readdirSync(join(process.cwd(), dir)).flatMap((name) => {
  const path = join(dir, name);
  return statSync(join(process.cwd(), path)).isDirectory() ? screens(path) : path.endsWith(".tsx") ? [path] : [];
});

test("a streak lasts through the next day and is gone after a missed one", () => {
  assert.equal(currentStreak(5, "2026-12-23", "2026-12-23"), 5);
  assert.equal(currentStreak(5, "2026-12-22", "2026-12-23"), 5);
  assert.equal(currentStreak(5, "2026-12-21", "2026-12-23"), 0);
  assert.equal(currentStreak(5, "2026-12-31", "2027-01-01"), 5);
  assert.equal(currentStreak(0, null, "2026-12-23"), 0);
});

test("no screen shows the stored streak", () => {
  const offenders = screens("app").filter((path) => /\(s\) => s\.streak\)/.test(read(path)));
  assert.deepEqual(offenders, []);
});

test("the streak reminder comes on the day it is at risk, not after moving", () => {
  const has = (movedToday: boolean, streak: number) =>
    buildTerritoryAlerts({ zones: [], streak, movedToday }).alerts.some((alert) => alert.id === "streak");
  assert.equal(has(false, 3), true);
  assert.equal(has(true, 3), false);
  assert.equal(has(false, 0), false);
});

test("while Home and Map read the position by themselves, every location text says so", () => {
  assert.match(read("src/hooks/useMapArea.ts"), /void acquire\(\{ prompt: false \}\)/,
    "the automatic reading is gone: correct the texts below, then this test");
  const ask = resolveReadiness({ permission: "undetermined", locationServicesOn: true, blockedReason: null, online: true });
  for (const [where, text] of [["privacy policy", read("app/legal.tsx")], ["agreement", CONSENT_SUMMARY.join(" ")],
    ["permission box", ask.message], ["store listing", read("../docs/play-launch/STORE_LISTING.md")]] as const) {
    assert.match(text, /centre the map/, where);
    assert.match(text, /Home (or|and) Map/, where);
  }
});

test("this version's terms promise no token", () => {
  assert.doesNotMatch(read("app/legal.tsx"), /test token|real token|airdrop/i);
});

test("the server is not contacted before the player agrees", () => {
  assert.match(read("src/components/SignInOptions.tsx"), /if \(agreed && !disabled\) void client\?\.wakeServer\(\)/);
  assert.match(read("app/welcome.tsx"), /<SignInOptions compact agreed=\{accepted\} confirmStart=\{confirmStart\}/);
});

test("approximate location is named before the walk, with a way to change it", () => {
  const input = { permission: "approximate" as const, locationServicesOn: true, blockedReason: null, online: true };
  const first = resolveReadiness(input);
  assert.deepEqual([first.kind, first.canStartGps, first.primaryLabel], ["precise-required", false, "Use precise location"]);
  assert.equal(resolveReadiness({ ...input, preciseRefused: true }).primaryLabel, "Open Settings");
});
