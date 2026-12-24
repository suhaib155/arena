import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path: string) => readFileSync(path, "utf8");

test("consumer Clubs uses real personal progress without fixture member or opponent claims", () => {
  const clubs = read("app/(tabs)/clubs.tsx");
  assert.doesNotMatch(clubs, /club\.memberCount|<RankRow|CityWarMap|City leaderboard/);
  assert.match(clubs, /label="Your sessions" value=\{String\(weekSessions\)\}/);
  assert.match(clubs, /heroView\.contributionLabel/);
  assert.match(clubs, /<FirstTimeGuide topic="clubs"/);
});

test("preview screens offer one-time education and intentional replay instead of caveat walls", () => {
  for (const [path, topic] of [["app/deed-showroom.tsx", "deeds"], ["app/club-territory.tsx", "clubs"]]) {
    const src = read(path);
    assert.match(src, new RegExp(`<FirstTimeGuide topic="${topic}"`));
    assert.match(src, new RegExp(`pathname: "\\/help", params: \\{ topic: "${topic}"`));
    assert.doesNotMatch(src, /No wallet<|No minting<|No real members<|No leaderboard</);
  }
});

test("account-free welcome requires affirmative legal acknowledgment without manufacturing sign-in", () => {
  const src = read("app/welcome.tsx");
  /* The question moved from a checkbox on the page into a sheet on the first
     tap. Both ways in still wait for the answer. */
  assert.match(src, /const locked = busy \|\| formBusy;/);
  assert.match(src, /if \(locked\) return/);
  assert.match(src, /if \(await confirmStart\(\)\) chooseLocalBeta\(\)/);
  assert.match(src, /confirmStart=\{confirmStart\}/);
  assert.match(src, /label="Start playing"[\s\S]*?disabled=\{locked\}/);
  const sheet = read("src/components/ConsentSheet.tsx");
  assert.match(sheet, /useState<AgeAnswer \| null>\(null\)/, "no age is pre-selected");
  assert.match(sheet, /if \(age !== "of-age" \|\| state\.busy\) return;/);
  assert.match(sheet, /disabled=\{age !== "of-age" \|\| !state\.hydrated\}/);
  assert.match(src, /firstRunStage === "account" && accepted/);
});
