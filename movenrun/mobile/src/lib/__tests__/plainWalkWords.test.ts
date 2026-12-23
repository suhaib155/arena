/** The refused-walk sentence and the share card's words. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { refusalReason } from "../refusalReason";
import { shareCardRoute, SHARE_CARD_STATUS } from "../shareCard";

const MOVENRUN = join(__dirname, "..", "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(MOVENRUN, ...p), "utf8");

test("every reason the server can give has its own sentence", () => {
  const sources = [
    ["backend", "src", "movement", "domain", "verification.ts"],
    ["backend", "src", "services", "gps.service.ts"],
    ["shared", "src", "domain", "evidence.ts"],
    ["shared", "src", "domain", "session.ts"],
  ].map((p) => read(...p)).join("\n");
  const given = [...sources.matchAll(/(?:reasons|problems)\.push\((["`])([^\n]*?)\1\)/g)].map((m) => m[2]!);
  given.push("Route measurement quality needs review");
  assert.ok(given.length >= 18, `found ${given.length}`);
  const missing = given.filter((r) => !/non-finite|malformed|not a list/.test(r) && refusalReason([r]).startsWith("This walk could not be checked."));
  assert.deepEqual(missing, []);
});

test("a refusal says that the walk is kept, and unknown reasons still get a sentence", () => {
  for (const reasons of [[], ["something new"], ["Implausible speed at index 4: 19.0 m/s"]]) {
    assert.match(refusalReason(reasons), /stays in your history/);
  }
  assert.match(refusalReason(["Short route stays too close to its start to rule out GPS drift"]), /too short/);
  assert.match(refusalReason([">30% points have accuracy > 50m"]), /GPS was too weak/);
  assert.match(read("mobile", "app", "move", "summary.tsx"), /verification\.kind === "rejected" \? refusalReason\(verification\.reasons\)/);
});

test("a block inside the hidden area is a complete route, not too little movement", () => {
  const of = (heldRouteDrawable: boolean | null, visiblePoints: number, distanceMeters: number) =>
    shareCardRoute({ heldRouteDrawable, visiblePoints, distanceMeters });
  assert.equal(of(true, 40, 900), "route");
  assert.equal(of(true, 0, 500), "hidden");
  assert.equal(SHARE_CARD_STATUS[of(true, 0, 500)], "Route complete");
  assert.equal(of(null, 0, 3200), "numbers", "an older walk is not judged");
  assert.equal(of(false, 0, 0), "none");
  assert.equal(SHARE_CARD_STATUS.none, "Not enough movement");
});

test("an older walk is never shown with another walk's route", () => {
  const proof = read("mobile", "app", "route", "proof.tsx");
  assert.match(proof, /new Date\(held\.finishedAt\)\.toISOString\(\) === at \? held : null/);
  assert.doesNotMatch(proof, /setSession\(getLastSession\(\)\)/);
});

test("the switch that shows the ends stays when everything is hidden", () => {
  assert.match(read("mobile", "app", "route", "proof.tsx"), /const holdsRoute = card === "route" \|\| card === "hidden";[\s\S]*\{holdsRoute \? \(\s*<Pressable/);
});
