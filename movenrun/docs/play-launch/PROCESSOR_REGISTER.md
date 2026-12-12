# Processor register (DPDP Act s.8(2), s.16; Rules r.6(1)(f))

Who processes personal data for MovenRun, what they get, where, and the
contract that covers it. The code copy of this list is
`backend/src/identity/privacy/processors.ts`; it feeds the account data report
(`GET /identity/account/data`). `accountData.test.ts` fails if the keys below
and the keys in code differ.

Not legal advice. Links show where these documents usually live; confirm each one before relying on it. The role column and every "Contract" cell need the owner's
confirmation, and the role reading needs a lawyer's sign-off.

Roles. **processor**: handles data only on MovenRun's behalf, so MovenRun stays
responsible for it (s.8(1)) and needs a valid contract with security terms
(s.8(2), r.6(1)(f)). **independent**: also uses the data for its own purposes
under its own terms. MovenRun discloses it but cannot direct its processing.

| Key | Party | Role | Data | Location (cross-border) | Contract to accept / keep on file | Status |
|---|---|---|---|---|---|---|
| `supabase` | Supabase, Inc. | processor | Account, sign-in record (Google email, name, picture link or wallet address), sessions, verified session summaries, security events | United States, AWS us-east-1 | Supabase Data Processing Addendum (signed through the dashboard: Organization → Legal Documents) | OWNER: request/sign and save a PDF |
| `render` | Render Services, Inc. | processor | API requests in transit, route points in memory during verification, network address in logs | United States | Render Data Processing Addendum (part of Render's terms; check render.com/legal) | OWNER: confirm it covers the Free plan, save a copy |
| `vercel` | Vercel Inc. | processor | Website request logs (network address, browser) | Global edge; US company | Vercel Data Processing Addendum (vercel.com/legal/dpa, incorporated into terms) | OWNER: save a copy |
| `google-sign-in` | Google LLC (Sign-In through Supabase) | independent | Google account email, name, picture link, Google id | US and global | Google Terms of Service and Google API Services User Data Policy, accepted with the OAuth client | OWNER: OAuth consent screen app name, support email and privacy link must match the website |
| `google-maps` | Google LLC (Maps SDK for Android) | independent | Map area, device and SDK details, IP, SDK crash data, Maps SDK id, map interactions | US and global | Google Maps Platform Terms + Google Maps Platform Data Processing Terms (cloud.google.com/terms/maps-platform/data-processing-terms) | OWNER: accept the data processing terms in the Cloud console if offered; legal: confirm role |
| `google-play` | Google LLC (Google Play) | independent | Install and Android vitals data | US and global | Google Play Developer Distribution Agreement | Pending: no Play developer account yet |
| `expo` | 650 Industries, Inc. (Expo, EAS Build) | processor | No player data. Build configuration and the app signing keystore (EAS-managed credentials) | United States | Expo Terms of Service and Expo data processing terms (find on expo.dev legal pages) | OWNER: save a copy |

## Not processors

- The player's own wallet app (MetaMask, Coinbase Wallet, Trust Wallet): the
  player's app, it signs one plain-text message, MovenRun sends it nothing else.
- GitHub (source code and CI): holds no player data. CI uses synthetic data
  only; keep it that way.
- Google Fonts on the website: the browser fetches fonts from Google, so Google
  sees the visitor's IP. Disclosed in the privacy policy. Self-hosting the fonts
  would remove it (a website change, not made).

## Cross-border transfer (s.16, r.15)

All processing happens outside India, mostly in the United States. The Act
allows transfer to any country unless the Central Government restricts it by
notification. As of 29 Nov 2026 the repo records no such restriction for the
United States; re-check before launch and at every review. MovenRun is not a
Significant Data Fiduciary, so the r.13(4) localisation limit does not apply.
Disclosure: privacy policy "Service providers" section (draft text in
`DPDP_COPY_DRAFT.md`).

## Review

Review this register when a dependency, provider, region or plan changes, and
at least every 6 months. Record the date and who reviewed it in the line below.

- 2026-11-29: created from DATA_INVENTORY.md and the live privacy policy. Contracts not yet collected.
