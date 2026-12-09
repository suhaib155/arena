# Reel look redesign (7 Dec 2026)

Branch `claude/project-thread-3amlgm`, draft PR #204. Head `2001ec9`. Not merged, not built with EAS, not deployed.

## What changed

The app now uses the look of the d-series marketing reels on every screen.

| Area | Change |
| --- | --- |
| Page | Soft sky wash with two colour blobs behind every screen (`Backdrop`, `Screen tone`). Lavender on Collections, mint on results and summary. |
| Logo | Outlined green pin and the Sora wordmark (`Logo`, `PinMark`) on the splash, intro and sign-up. |
| Headings | Two-tone headings: a dark first line and a coloured second line (`DisplayHeading accent`). |
| Controls | Pill buttons, white status pills, frosted pill tab bar with a highlighted active tab and a green Move button. |
| Shapes | Rounded tiles (`Emblem`, `GameBadge`) replace every hexagon on screen. `Hexagon.tsx` is gone. |
| Numbers | Ring meters (`RingMeter`) for level, streak, today's tasks and badges on Home and Profile. Space Grotesk tabular numerals for live stats. |
| Colour blocks | Mission card, Free Run, badge album and club mission are solid colour blocks (`GroundPanel`, `MissionCard`). |
| Intro | Three short steps, each with a picture: a loop that draws itself, a street map with coloured areas, and ring meters. |
| Weekly recap | Swipeable story slides in blue, violet, green and coral, with one big number each (`StorySlides`). |
| Copy | Short labels. Repeated disclaimer footers removed from 8 screens (recap, season objectives, questline, alerts, zone, route history, profile, Start Move). The location disclosure before the permission prompt and the legal page are kept. |

Onchain, Deed and wallet screens get the same foundation but stay switched off in the Play v1 build (`releaseScope`).

## Checks

- Type check clean. 1,063 tests pass, 0 fail (1,062 before this round, plus one new streak test).
- Tests updated where they pinned old wording: intro step copy and the season heading. Guards against ownership, money and token claims are unchanged.
- Independent review by a separate agent found no blockers. Fixed: slide width, gradient ids unique per screen, softer colour blobs behind white text, dead styles. Kept as owner decided: no repeated "local preview" footers.
- Screenshots: `docs/design/reel-look-7dec/` (before and after, web export, maps stubbed).

## Not done yet

- Coloured loop areas on the live Territory map (the map still uses the existing renderer).
- A device check of animations and contrast on a real phone.
