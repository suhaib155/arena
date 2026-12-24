# Store and launcher artwork sources

The launcher mark is a forest square with an ivory "M" and one
progress-green stroke. The feature graphic is the text-only MovenRun wordmark
beside a closed loop on a quiet street map. Neither uses hexagons, grids or the
old route-squiggle logo.

| Source | Exported files | Size | Alpha |
|---|---|---|---|
| `icon.svg` | `mobile/assets/icon.png` | 1024 × 1024 | no |
| `icon.svg` | `../play-icon-512.png` | 512 × 512 | no |
| `icon.svg` without the background square | `mobile/assets/adaptive-icon.png` | 1024 × 1024, mark inside the 66 % safe zone | yes |
| the same, single colour white | `mobile/assets/adaptive-monochrome.png` | 1024 × 1024 | yes |
| the same, scaled to about 82 % | `mobile/assets/splash-icon.png` | 1024 × 1024 | yes |
| `feature-graphic.svg` | `../feature-graphic-1024x500.png` | 1024 × 500 | no |

Colours: forest `#106C4D`, ivory `#F6F4F0`, progress green `#1ED760`.
`app.json` paints the adaptive icon and splash backgrounds forest, so the ivory
mark reads on both. `nativeAssets.test.ts` checks sizes, alpha and file size.
