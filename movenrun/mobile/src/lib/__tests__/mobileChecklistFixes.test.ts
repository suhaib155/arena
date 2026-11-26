/**
 * Mobile design checklist pass (splash, sign-in, map, settings, activity).
 *
 * Pure behaviour is tested directly; screen wiring is pinned by source, the
 * same way the rest of this suite pins React Native screens on plain Node.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { activityTimeLabel } from "../date";

const root = resolve(__dirname, "../../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

test("activity times stay relative for a week, then become dates", () => {
  const now = new Date(2026, 10, 26, 12, 0, 0);
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000;
  assert.equal(activityTimeLabel(ago(20_000), now), "just now");
  assert.equal(activityTimeLabel(ago(5 * MIN), now), "5m ago");
  assert.equal(activityTimeLabel(ago(3 * 60 * MIN), now), "3h ago");
  assert.equal(activityTimeLabel(ago(6 * 24 * 60 * MIN), now), "6d ago");
  assert.equal(activityTimeLabel(new Date(2026, 10, 14, 9, 0).toISOString(), now), "14 Nov");
  assert.equal(activityTimeLabel(new Date(2025, 0, 3, 9, 0).toISOString(), now), "3 Jan 2025");
  assert.equal(activityTimeLabel("not a date", now), "");
});

test("reset progress asks first, is styled as destructive and sits after everything else", () => {
  const src = read("app/(tabs)/profile.tsx");
  assert.ok(src.includes('"Reset all progress?"'), "a confirmation title");
  assert.ok(src.includes('{ text: "Cancel", style: "cancel" }'), "a safe cancel");
  assert.ok(src.includes('style: "destructive", onPress: () => { void runReset(); }'), "reset only from the destructive choice");
  assert.ok(!/onPress=\{runReset\}/.test(src), "no control resets without confirming");
  assert.ok(src.includes("color: ink.coral"), "destructive action in red");
  assert.ok(src.indexOf('accessibilityLabel="Reset progress"') > src.indexOf("How MovenRun works"), "destructive action last");
});

test("settings offer support, the app version, and an empty state that starts a move", () => {
  const src = read("app/(tabs)/profile.tsx");
  assert.ok(src.includes('title="Contact support"'));
  assert.ok(src.includes("mailto:${SUPPORT_EMAIL}"));
  assert.ok(src.includes('const SUPPORT_EMAIL = "info@movenrun.xyz"'));
  assert.ok(src.includes("MovenRun v{APP_VERSION}"));
  assert.ok(src.includes('actionLabel="Start Move"') && src.includes('onAction={() => go("/move")}'));
  assert.ok(!src.includes("Browse quests"), "the empty state no longer points at a screen that is not about moving");
  assert.ok(src.includes("activityTimeLabel(rec.completedAt)"));
});

test("a permanently refused map location offers Settings instead of a dead Locate me", () => {
  const hook = read("src/hooks/useMapArea.ts");
  const area = read("src/components/AreaMap.tsx");
  assert.ok(hook.includes("canAskAgain === false"));
  assert.ok(hook.includes("return { point, status, busy, locate, viewportGeneration, blocked };"));
  assert.ok(area.includes("area.blocked"));
  assert.ok(area.includes("Linking.openSettings()"));
  assert.ok(area.includes('label="Open settings"'));
});

test("splash shows a loading indicator only when startup takes longer than a second", () => {
  const src = read("app/_layout.tsx");
  assert.ok(src.includes("const SPLASH_SPINNER_DELAY_MS = 1000;"));
  assert.ok(src.includes("{slow ? <ActivityIndicator"));
  assert.ok(src.includes("clearTimeout(timer)"));
});

test("the wallet code field can be autofilled and submitted from the keyboard", () => {
  const src = read("src/components/SignInOptions.tsx");
  assert.ok(src.includes('autoComplete="one-time-code"'));
  assert.ok(src.includes('returnKeyType="go"'));
  assert.ok(src.includes("onSubmitEditing={() => { if (normalizeHandoffCode(code) !== null) void finish(); }}"));
});
