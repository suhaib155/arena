# INTVL research and loop replay (7 Dec 2026)

Code commit: `3d0d174` on `claude/project-thread-3amlgm` (base `875f309`, `mobile/checklist-fixes-26nov`). Not merged, not built with EAS, not deployed.

## Outcome

- Research: findings and adoption plan for the territory-game competitor, kept as a shared doc. Borrowed patterns only (no name, art, map style, colours, layouts or copy). Paid prize boosts and on-screen hexes rejected.
- App: a closed loop now replays on the summary (trail draws, inside fills, "Loop closed" chip, distance and km² count up, labelled Preview); the session loop chip pops on state change; a seven-day streak row sits under the player HUD; a "How loops work" card on Help and Territory teaches the rule with three drawn shapes.
- Tokens: player colour slots (player always Pulse Green), night surfaces, map colours, sky gradient, hero/stat/label type, named durations and easings. Space Grotesk 600 for numbers.
- New dependencies: `react-native-svg` 15.12.1 (Expo SDK 54 pin) and `@expo-google-fonts/space-grotesk` 0.4.1.

## Evidence

| Check | Result |
|---|---|
| `yarn lint` (tsc) | pass |
| `yarn test` | 1,062 pass, 0 fail (baseline 1,048) |
| Independent review | 0 blockers; 1 major (long rings) and 6 minor fixed in `3d0d174` |
| Visual check | web render of the new components at 390 px, screenshots in `docs/design/loop-replay-7dec/` |
| Review APK | GitHub runner workflow `review-apk.yml` (debug-signed, guest play, no Maps key) |

## Not done, and why

- Territory map still uses the hex overlay; replacing it with loop polygons needs loop shapes stored per zone (next round).
- Steal and protect need server polygon intersection; not built.
- Reduce Motion: the first frame can start before the OS setting resolves (pre-existing hook behaviour).
- Streak "today" does not roll over at midnight while the app stays open.
- Not device-tested on Android hardware.
