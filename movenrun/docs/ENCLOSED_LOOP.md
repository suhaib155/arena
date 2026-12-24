# Enclosed loops

`shared/src/domain/enclosedLoop.ts` answers one question for the phone: did this
route go around some ground? The live line, the summary, the green shape and the
local capture all use that answer.

## In plain words

- Going around something and coming back to your own trail closes a loop. You do
  not have to touch the exact start: within 60 m is enough, up to 75 m with weak GPS.
- Walking up a street and back down it, a stroll to a bench, pacing and standing
  still do not.
- The loop must hold at least 2,000 m² and be at least 25 m wide on average. Weak
  GPS raises the width.
- A loop never runs across a pause or a stretch the phone did not see.
- Stopping to talk or wait, with the app open, does not break the route for up to
  30 minutes.
- A look at another app for up to 45 seconds does not break the route, if the next
  position is one an ordinary step reaches.

## Measurements

Simulated walks at 1.3 m/s, 100 per shape and accuracy, share of 100 that close.
The columns are the typical GPS error the phone reports.

| Route | 5 m | 8 m | 14 m | 20 m | 28 m |
|---|---|---|---|---|---|
| Block 120 x 60 m | 100 | 100 | 92 | 35 | 5 |
| Block 100 x 100 m | 100 | 100 | 100 | 88 | 17 |
| Block 250 x 150 m | 100 | 100 | 100 | 100 | 90 |
| Same, stopped 30 m short | 100 | 96 | 78 | 89 | 69 |
| Block at the end of a street walked twice | 100 | 100 | 100 | 100 | 97 |
| Block 100 x 40 m | 90 | 77 | 35 | 3 | 0 |
| 3 km run round 1000 x 500 m | 100 | 100 | 100 | 100 | 87 |
| There and back, same pavement | 0 | 0 | 0 | 0 | 0 |
| There and back, 15 m apart | 0 | 1 | 5 | 2 | 0 |
| There and back, 20 m apart | 0 | 9 | 9 | 2 | 0 |
| Three sides of a 200 m block, gap 110 m | 0 | 0 | 0 | 0 | 3 |
| Standing, pacing, one-way walks | 0 | 0 | 0 | 0 | 0 |

Accuracy that changes along the walk is harder: there-and-back walks on two sides
of a wide street, 20 m apart, closed in up to a third of such simulations, and on
the same pavement in up to 8 of 100.

These are simulations. About twenty recorded walks are needed before the numbers
can be called right, above all in narrow lanes and between tall buildings.

## What it does not change

Distance, XP and verification. The server keeps its own check
(`shared/src/domain/sealing.ts`, rules version 1), which also calls a walk there
and back closed; the phone no longer shows that verdict beside its own.
