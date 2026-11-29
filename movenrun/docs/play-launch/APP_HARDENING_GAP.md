# App hardening: security playbook vs MovenRun (29 Nov 2026)

A second guide (application security and anti-reverse-engineering, six
layers) mapped to the repo. MovenRun is an Expo / React Native app with a
server that decides every result, so some layers matter and some would add
risk without protection. Paths are under `movenrun/`.

| Layer | Status | Evidence | Recommendation |
|---|---|---|---|
| 1. Logic and secrets on the server | **Done** | Movement verification, sealing and XP settlement run in `backend/` (`compatibility.test.ts`). The app holds only public values: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_WEB_URL`. No service-role key, no signing secret in `mobile/` | Keep it so. The Google Maps key is in the APK by design: OWNER check that it is restricted to `io.movenrun.app` + the release SHA-1 (already an X-04 prerequisite) |
| 2. Build obfuscation | **Partly** | JS ships as Hermes bytecode (Expo SDK 54 default). No `console.*` in `mobile/src` (18 Oct search). Website ships no `.map` files (checked 29 Nov on `web/a5-website-repairs`). R8 / resource shrinking are **not** enabled (no `expo-build-properties`). Play upload as AAB with Play App Signing: planned, no Play account yet | Enable `android.enableProguardInReleaseBuilds` and `enableShrinkResourcesInReleaseBuilds` through `expo-build-properties` in a **separate PR after the first approved preview APK**, with a device test (R8 can break native modules). Not done now: it would add a dependency and change the one approved build (X-04) |
| 3. Signature lock, installer check, RASP | **Later** | Release signing is EAS-managed | Client-side checks are bypassable by the same people who repackage. The useful form is **Play Integrity API verified on the server** before a session counts; it needs a Play Console project. Add to the roadmap after Play registration. freeRASP: not now (new SDK, Data safety disclosure, false positives on rooted phones) |
| 4. Decoy code and opaque predicates against automated decompiler analysis | **Not recommended** | Core rules are server-side, not in the APK | Decoy code in the app protects nothing that matters and adds bugs. Skip |
| 5. SSL pinning, HMAC signing, asset encryption | **Partly done; pinning not recommended now** | Tokens in Android keystore (`expo-secure-store`); cleartext refused (`withAndroidHardening.js`); every request carries a short-lived bearer token checked by the server | Pinning: Render, Supabase and Vercel rotate certificates on their own schedule, and a stale pin locks every player out until an update. Revisit with a backup pin only on a custom API domain we control. HMAC with a key embedded in the app is extractable and adds nothing over server checks. Asset encryption: the app's art is not the product's value; skip |
| 6. Trademark, copyright, handles | **Owner action** | Domain movenrun.xyz held; full git history is a timestamped record | OWNER + trademark agent: search and file "MovenRun" word mark and logo in India, Class 9 (software) and Class 41 (games). Costs money: owner decision. Keep design source files (zip in project files) archived. Repo visibility decision is still open from the 15 Oct audit |

Nothing in this table was changed in code this round.
