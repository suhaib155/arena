# MovenRun pre-ship audit against the 103-item production checklist

Date: 5 Dec 2026 (IST). Audit type: read-only. Nothing was merged, deployed,
published, migrated or switched on. Code commit in the file name: `4e957f9`, the newest reviewed backend
candidate. All four code lines audited are listed in §1, A3.

## 0. Executive summary (one screen)

**Verdict counts (103 items)**

| Verdict | Count |
|---|---|
| Pass | 23 |
| Partial | 44 |
| Fail | 11 |
| Not applicable | 25 |

Not applicable (25) = payments and billing (77–82), AI features (91–102),
plus webhooks (27, 28, 59), debouncing (29), autoscaling (30), CSRF (51) and
passwords (54). V1 does not use these, or the owner ruled them out (free
tier, 1,000-account cap).

**The most urgent finding:** on 5 Dec the live API did not answer for about
7 minutes (§3), and nothing alerted anyone. The likely cause is a paused
Supabase Free project, as on 29 Oct, but this is not confirmed. Owner check:
Supabase project status and Render events.

The checklist's own rule applies: a box counts only if the behaviour was
**tested**, and a missing test is not a pass. Several items are therefore
Partial even where the code looks right.

**Top 10 launch blockers** (in order). Each row groups related items, with the P0 item first.

| # | Blocker | Items | Owner | Effort |
|---|---|---|---|---|
| B1 | Sign-in providers are still OFF (X-05 not approved). Google sign-in, OAuth scopes, web account deletion and data rights cannot be tested end to end until they are ON | 57, 84, 65 | Owner approval, then engineering | S once approved |
| B2 | The live API (`efd381b`) is behind the Android candidate. The reviewed backend `4e957f9` (short routes, bridges, clock rule) is not deployed, so the phone test plan H-1..H-12 cannot pass | 67, 42 | Owner release gate, then engineering | S |
| B3 | No backup exists. Supabase Free has no automatic backups or point-in-time restore. No dated record shows a manual `pg_dump` was ever taken | 6, 103 | Owner | S (30 min) |
| B4 | A restore has never been done from a real Supabase dump. The only drill (E-37) used a local throwaway database and predates migration 0010 | 7, 103 | Engineering + owner | S |
| B5 | The dependency exception DEP-EXC-2026-001 expired on 21 Nov. The last mobile audit showed 78 advisories (1 critical, 47 high). Dependabot alerts are disabled and CI has no audit step | 61 | Engineering, owner sign-off | M |
| B6 | Server errors are invisible. The API error handler returns `internal_error` but logs nothing, and the app has no crash reporting | 34, 35 | Engineering | S |
| B7 | The mobile app has no error boundary. A render crash closes the app or shows a blank screen. The mobile freeze means this needs an owner grant | 39 | Owner grant, then engineering | S |
| B8 | **The API did not answer on 5 Dec** (about 7 min of tries, §3), and nothing reported it. There is no uptime monitor and no alert. The likely cause is a paused Supabase project, as on 29 Oct, but this is not confirmed | 36, 37 | Owner decision, then engineering | S |
| B9 | Admin accounts have no confirmed 2FA. The breach runbook lists Supabase, Render, Vercel and the mailbox as "2FA: OWNER confirm". GitHub, Expo and the Composio-connected accounts are not listed at all | 58, 62 | Owner | S (1 h) |
| B10 | There is no Terms of Service page. The DPDP privacy copy is drafted but not published, and D-2 (the privacy response period) is still open | 86 | Owner decision, then website PR | S–M |

Also before launch, with owner decisions: a fresh CORS check once the API
answers again (item 52); protection for `main` and the Vercel production
branch (item 63); a load test of staging (item 18); and recording the
single-environment risk (item 68).

## 1. Method and team

The work used a small team: one lead and two evidence collectors, each with
one narrow job, plus a separate reviewer who wrote none of the verdicts.

| Role | Job | Output |
|---|---|---|
| Lead | Read the PDF, decide every verdict, write the report | This file |
| Collector A | Repo evidence for items 1–36 and 38 (data, performance, operations) | File and line evidence, no verdicts |
| Collector B | Repo evidence for items 37–90 and 103 (reliability, security, workflow, privacy) | File and line evidence, no verdicts |
| Reviewer | Check the lead's verdicts against the evidence; it did not write any of them | Review notes in §6 |

**Handoff log**

| Handoff | Inputs | Definition of done | Result | Confidence |
|---|---|---|---|---|
| Lead → A | Worktrees for the backend/docs, deploy, mobile and website lines | Every item has evidence or "no evidence found" | Done | High for code, none for live state |
| Lead → B | Same | Same | Done | High for code, none for live state |
| Lead spot-check | Claims from A and B | Re-verify 6 key claims | 6 of 6 confirmed: no `timestamptz`, silent error handler, no ErrorBoundary, no 404 page, no Terms page, #197 not merged | High |
| Lead → GitHub Actions probe | Branch `ci/preship-probe-5dec` (read-only workflow, no secrets) | DNS, TLS, website headers, API CORS | See §3 | See §3 |
| Lead → Reviewer | Draft report + both evidence reports | Disagreements listed | See §6 | — |

**Failures and limits (log lines)**

- `2026-12-05 01:47 IST` The remote shell connector returned 403 on two attempts
  (two connections). Stopped after the second identical error, as the method
  requires. Live checks moved to a read-only GitHub Actions run.
- This container's proxy blocks `movenrun.xyz`, `onrender.com` and
  `dns.google`. No live check ran from here.
- The GitHub API refuses branch-protection reads (403). Branch protection is
  **unknown**, not absent.
- Supabase, Render, Vercel, Expo and GitHub dashboard settings were not read
  (owner-only, or the guard refuses them). Every claim about them is labelled
  as coming from the docs.
- Test counts are taken from earlier recorded runs (5 Nov: backend 533/533,
  shared 177, mobile 1,037; 29 Nov: backend 544/544 on #197). No suite was
  re-run this time, because no reviewed code changed after those runs.

**Assumptions** (raise them if any is wrong)

- A1. "Launch" means Play internal testing, then production for v1 (Movement
  Game, guest play plus Google and wallet sign-in, 1,000-account cap, free
  tier). Payments, tokens, AI and gameplay activation are out of scope.
- A2. The Render service `movenrun-staging-api` and Supabase project
  `tavxmwuwkeynbnzfwove` serve players at launch, so "staging" is production.
- A3. Code lines audited: backend and docs `privacy/dpdp-docs-29nov` @
  `7c9c1db` (contains `integration/backend-compat-5nov` @ `4e957f9`); live API
  `deploy/render-free-staging` @ `efd381b`; mobile
  `mobile/checklist-fixes-26nov` @ `875f309`; website
  `web/a5-website-repairs` @ `15fd2e3` (#189 merged).

**Contradictions found**

- C1. `DPDP_COMPLIANCE.md:31` says there is no written breach procedure, but
  `BREACH_RESPONSE_RUNBOOK.md` exists on the same branch.
- C2. Mobile `package.json` says version `0.0.1`, while `app.json` says
  `1.0.0`.
- C3. E-37 restore drill says "10 migration hashes", but the repo has 11
  migrations (0000–0010).
- C4. The integration branch `integration/backend-compat-5nov` does **not**
  contain the Android head `9fdc17d` (#193). The mobile and backend lines are
  still split.
- C5. `FREE_HOSTING_READINESS` says rate limits live in process memory, which
  resets on every Render wake. The 1,000-account cap is enforced in the
  database, so it is not affected.

## 2. Item-by-item verdicts

Legend: **P** Pass, **Pt** Partial, **F** Fail, **NA** Not applicable.
Priority: **P0** blocks launch, **P1** before launch if possible, **P2** first
month, **P3** later. Effort: S under a day, M 1–3 days, L more than 3 days.
Paths are under `movenrun/`.

### Database and data management

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 1 | Indexes | Pt | Indexes on every lookup and sweep column (`backend/drizzle/0000`–`0010`). No query plans recorded. | The daily-cap query (`movement/repositories/drizzle/store.ts:115`) filters on `user_id, created_at` but only has a `user_id` index. Add a composite index in the next migration and run `EXPLAIN` on the 5 hottest queries. | P2 | S | Eng |
| 2 | N+1 queries | Pt | A code read found no per-row queries in request paths. Loops exist only in maintenance (`supabaseSignIn.service.ts:329,501`), capped at 50 rows per run. | No test counts queries per request. Add a query-count assertion to the movement and identity route tests. | P3 | S | Eng |
| 3 | Connection pooling | Pt | `db/client.ts:25`: pg Pool max 10, connect 5 s, statement 10 s, through the Supabase session pooler (`HOSTING_SUPABASE_FREE.md:33`). | Never measured under concurrency. Confirm in the load test (item 18) that max 10 stays inside the Free pooler limit. | P2 | S | Eng |
| 4 | Migrations | P | 11 versioned files, `CHECKSUMS.sha256`, `migrationChecksums.test.ts` (append-only), migrate-on-start (`render.yaml`). Live hashes matched 11/11 on 29–31 Oct. | — | — | — | — |
| 5 | Migration rollbacks | Pt | No down scripts. Rule: drop script before any player exists, then fix forward after (`LIVE_SETUP_OPERATOR_GUIDE.md:40-63`). 0011 has up and down hashes. | Fix-forward is acceptable only with a fresh backup. Add "pg_dump before every migration deploy" as a hard step in the release checklist. | P1 | S | Eng + owner |
| 6 | Backups | F | Free plan: "No automatic backups or point-in-time recovery" (`FREE_HOSTING_READINESS.md:46`). Manual weekly `pg_dump` is documented, but no dump was ever recorded. | **B3.** Owner takes the first encrypted `pg_dump` (command in the guide, keep privileges) and stores it off Supabase. Then weekly, and before every deploy. A scheduled GitHub Action could do it later, but it needs a DB secret (owner decision). | **P0** | S | Owner |
| 7 | Testing a restore | Pt | E-37: restore drill on a local throwaway PG16 database (rows, hashes and RLS restored; `--no-privileges` grant finding fixed). | **B4.** Restore the first real dump into a throwaway database (local CI Postgres is fine) and check row counts, 11 hashes, RLS and the hook grant. | **P0** | S | Eng |
| 8 | Transactions | P | Erasure (`identity/accountDeletion.ts:79`), admission (`stores.ts:569`), movement (`store.ts:105`), all tested. | — | — | — | — |
| 9 | Race conditions | P | Advisory locks for admission and per-user movement. Concurrent retry test (`movementVerification.test.ts:176`). Cap race proven with 20 concurrent hook calls. | — | — | — | — |
| 10 | Row locking | P | `FOR UPDATE` on the user row during erasure (`accountDeletion.ts:82`). 10 s statement timeout bounds waits. | No `lock_timeout`. The open erasure-timeout decision applies to the gameplay line (g34), not v1. | P3 | S | Eng |
| 11 | Unique constraints | P | Partial unique indexes for identities, wallets, refresh hash and nonce (`0001`). `UNIQUE(user_id, client_session_id)` (`0003`). Concurrent-write test exists. | — | — | — | — |
| 12 | Foreign keys | Pt | Only 5 FKs, all no-action. Newer tables (`movement_verifications`, sign-in exchange and deletion tables) have none. Erasure deletes children explicitly in one transaction. | Add FKs (or a nightly orphan check) for `movement_verifications.user_id` in a later migration. | P3 | S | Eng |
| 13 | Soft deletes and purge | Pt | Hard delete plus provider deletion queue. Purges for sessions, exchanges, challenges and handoffs. Retention table in `DATA_RIGHTS_AND_RETENTION.md`. | No purge for `security_audit_events`. Log retention D-3 and X-25 are undecided. Decide, then add the purge job. | P2 | S | Owner → Eng |
| 14 | Pagination | P | The only list endpoint is limited to 1–100, default 50 (`movement/http/router.ts:157`). | Add a cursor when history exceeds 100 rows. | P3 | S | Eng |

### Performance and infrastructure

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 15 | Timezones | Pt | Every column is `timestamp` **without** time zone (0 `timestamptz` in 11 migrations). Server day cap is a rolling 24 h. App stores ISO UTC strings and uses local midnight for daily quests. | Correct only while the server and DB session run in UTC. Set `TZ=UTC` in `render.yaml` and add a test that fails if `SHOW timezone` is not UTC. A migration to `timestamptz` later. | P2 | S | Eng |
| 16 | Caching | P | JWKS in-memory cache (10 min TTL, 1 h max stale, `supabaseAuth.ts:18`), tested in `jwksOutage.test.ts`. `no-store` on identity responses. Redis is not needed at 1,000 accounts. | — | — | — | — |
| 17 | Cache invalidation | P | JWKS refreshes on TTL or an unknown `kid` (key rotation). X-26 rotated keys live. | — | — | — | — |
| 18 | Load testing | F | Plan only (`FREE_HOSTING_READINESS.md:146`: 5 virtual users, 2 min, p95 < 1 s). Never run. | Run the planned small test against staging from a GitHub runner, with owner approval because it hits the live service. Record p95, error rate and pool behaviour. | P1 | S | Owner approval → Eng |
| 19 | Cold starts | Pt | 90 s wait plus `/health` wake in the website (`account-auth.js:55,71`) and app (`identityApi.ts:146,382`). E-28 cold-host check passed 3/3. | On 5 Dec the API gave no answer after about 7 min (§3), far beyond the 90 s the clients allow. Supabase Free also pauses after a week with no use (29 Oct). Covered by B8. Also show players a clear "server is waking up" message when the 90 s wait runs out. | P1 | S | Eng |
| 20 | Timeouts | Pt | Server: DB 5 s / 10 s, Supabase and JWKS 10 s, HTTP 20 s / 30 s (`api/server.ts:17`). Movement client 20 s. | App `signInProviders.ts:66,88` (logout, PKCE token exchange) uses bare `fetch` with no timeout, so a hung network leaves sign-in spinning. Add an `AbortController` (service file, not UI). | P2 | S | Eng |
| 21 | Retries with backoff | P | Deletion queue backs off exponentially, capped at 1 day. App queue: 6 attempts with backoff (`pendingVerification.ts:65,218`). One refresh-and-retry on 401. | No jitter on the app backoff. Add it after launch. | P3 | S | Eng |
| 22 | Idempotency | P | `client_session_id` unique. Replays return the stored result (201 vs 200). Google exchange is single-use. Tested. | — | — | — | — |
| 23 | Queues | P | Database-backed queues for provider deletions and provider events. App retry queue in AsyncStorage. No heavy request-path work. | — | — | — | — |
| 24 | Background jobs | P | `api/maintenance.ts` runs on wake and after requests, tested in `maintenance.test.ts`. Tasks listed in `api/app.ts:49-59`. | Jobs run only while the API is awake, which is the documented decision D-31. | — | — | — |
| 25 | Dead letter queues | Pt | Pending deletions back off up to a day but never reach a terminal state. An hourly report logs any that are older than a day. | Add a terminal "needs a person" state after N attempts and surface it in the monitoring sheet. | P3 | S | Eng |
| 26 | Cron jobs | Pt | No external cron on Free. Jobs run in process and log fixed lines. Monitoring is a manual log read. | Failures are not alerted. Fold into B8. | P2 | S | Eng |
| 27 | Webhooks | NA | Verifier and event store exist, but webhooks are not mounted (`wiring.ts:61 webhooksEnabled:false`) and the production handler list is empty. | Re-audit when a provider webhook is turned on. | — | — | — |
| 28 | Webhook retries | NA | Duplicate-safe (`UNIQUE(provider, provider_event_id)`, ON CONFLICT) and tested, but not mounted. | — | — | — | — |
| 29 | Debouncing | NA | No search or rapid-input features. Retry and refresh are single-flight. | — | — | — | — |
| 30 | Autoscaling | NA | Owner decision D-29: Render Free, one instance, 1,000-account cap. | Revisit if the cap is raised. | — | — | — |
| 31 | CDN | Pt | Website served from the Vercel edge (live probe: `server: Vercel`, `iad1` edge id). App assets ship inside the APK. | No test from outside the US checks edge latency. Low value at this scale. | P3 | S | Eng |
| 32 | Image optimisation | Pt | The website uses SVG only, with width and height set. App assets total 216 KB. | Configured, not tested. Add a website test that fails on raster images over 100 KB. | P3 | S | Eng |
| 33 | Bundle size | Pt | Website JS about 75 KB and CSS 63 KB, unminified. Hermes bundle 4.4 MB. R8 and resource shrinking are not enabled (`APP_HARDENING_GAP.md` layer 2). | Enable R8 in its own PR after the approved preview APK, with a device test. No size gate in CI. | P2 | S | Eng |
| 34 | Error tracking | F | No crash or error reporting in the app or the API. The API error handler (`api/app.ts:104-107`) returns `internal_error` and logs nothing. | **B6.** Log every 500 as one line (route, error class, stack, no body or token) now. After Play registration, use Android vitals for crashes. Any crash SDK needs a Data safety update, so it is an owner decision. | **P0** | S | Eng |
| 35 | Structured logs | F | Plain `console` lines, no JSON and no request IDs. Logs hold no PII (`FREE_HOSTING_READINESS.md:170`). | Add a request ID (echoed as `x-request-id`) and JSON lines, together with B6. | P1 | S | Eng |
| 36 | Uptime monitoring | F | Deliberately none: "Do not add an uptime pinger" (`LIVE_SETUP_OPERATOR_GUIDE.md:327`), to keep the free host asleep. **On 5 Dec the API did not answer for about 7 min (§3), and nothing reported it.** | **B8.** Owner decision: an external check of `/ready` every 30–60 min that emails on failure. It wakes the host a little but stays within the free hours. Alternatively a scheduled GitHub Action. | **P0** | S | Owner → Eng |
| 37 | Alerts | F | No alerting. Capacity is only logged at 800/900/950/1000 (`POST_LAUNCH_MONITORING.md:25`). | Same fix as 36. Also email on capacity ≥ 900 and on deletions waiting more than a day. | P1 | S | Eng |
| 38 | Health checks | P | `/health` (no DB) and `/ready` (14 tables, 503 on failure), tested in `runtime.test.ts`. Render health path is `/ready`. Smoke run 41232297629 passed. | — | — | — | — |

### Reliability and system management

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 39 | Error boundaries | F | No `ErrorBoundary` anywhere in the app (`app/`, `src/`). Only `+not-found.tsx`. | **B7.** Export an Expo Router `ErrorBoundary` from the root layout with a "Try again" screen. This needs an owner grant because the mobile UI is frozen. | **P0** | S | Owner → Eng |
| 40 | Friendly error pages | Pt | API returns generic JSON with no stack (`api/app.ts:103-107`). The app has `+not-found`. The website has no custom 404 page; the live probe got the 79-byte Vercel default. | Add `website/404.html` in the next reviewed website PR. | P3 | S | Eng |
| 41 | Status page | F | None. | At this scale, a short "Service status" line on the support page linked to the monitor (item 36) is enough. | P3 | S | Eng |
| 42 | Rollbacks | Pt | Render: rollback deployment recorded and owner-verified 31 Oct. Vercel: rollback deployment ID kept for X-21. Play: staged rollout halt (`POST_LAUNCH_MONITORING.md:32`). | No single written runbook covers all three, and the Vercel rollback was never rehearsed. Write a one-page rollback runbook. | P2 | S | Eng |
| 43 | Feature flags | Pt | Compile-time `RELEASE_FEATURES` in the app (clubs, competition, deeds and wallets all false). Backend env flags. | No runtime flag service. Enough for v1. | P3 | M | Eng |
| 44 | Kill switches | Pt | Sign-up switch `account_capacity.max_new_per_hour = 0` fails closed (`stores.ts:574-590`), tested locally (B2 plan). Providers can be toggled in Supabase. | Not yet tested on live (it is part of X-05). No runtime switch pauses movement verification without a redeploy. | P2 | S | Eng |
| 45 | Circuit breakers | Pt | 10 s timeouts, JWKS retry gap and 1 h stale cache act as a breaker for sign-in verification. | No breaker on Supabase admin calls. Acceptable at this scale. | P3 | S | Eng |
| 46 | Fallbacks | P | 503 + `Retry-After` for provider outage (#188, tested). JWKS stale cache. Offline movement retry queue. Message when no map key is present. | — | — | — | — |
| 47 | Postmortems | Pt | `BREACH_RESPONSE_RUNBOOK.md` (draft #198) and the X-26 incident record. | No blameless postmortem template. Write one for the 29 Oct Supabase pause as the first. Fix C1. | P3 | S | Eng |

### Security

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 48 | Input validation | P | zod on every mounted route (`identity/http/validation.ts`, `movement/http/validation.ts`), tested (`authThreats.test.ts`). | — | — | — | — |
| 49 | SQL injection | Pt | Drizzle queries and `sql` template tags only. No `sql.raw` outside tests. | No injection test. Add a test that sends quote and comment payloads to the identity and movement routes against real Postgres. | P3 | S | Eng |
| 50 | XSS | P | Strict CSP with no `unsafe-inline` (`website/vercel.json`), enforced in the W1 e2e test. Names render as text (E-31). | `docs/assets/docs.js:159` builds HTML from a same-origin static index without escaping. Low risk. Switch it to `textContent`. | P3 | S | Eng |
| 51 | CSRF | NA | Bearer tokens only. No cookies on the website or API. | — | — | — | — |
| 52 | CORS | Pt | Explicit allowlist that refuses `*` (`middleware/security.ts:14`). `CORS_ORIGINS=https://movenrun.xyz`, and the apex is now primary (§3). Smoke run 41232297629 (31 Oct) passed. | The 5 Dec preflight could not run because the API was down. Re-run it from the apex, `www` and a foreign origin once the API is back. | P1 | S | Eng |
| 53 | SSRF | Pt | The server never fetches a user-supplied URL. Outbound hosts are fixed in config. | Shown by design, not by a test. Add a source test that fails if a route passes request data to `fetch`. | P3 | S | Eng |
| 54 | Password hashing | NA | No passwords: Google and wallet only. OTP and refresh tokens are stored as HMAC hashes with a pepper (`identity/crypto/secure.ts:55`). | — | — | — | — |
| 55 | Session expiry | P | Access token 10 min, refresh 30 days. Revoke one, others or all (`router.ts:331-360`), tested. | — | — | — | — |
| 56 | Token rotation | P | Refresh rotation uses compare-and-set. Signing keys rotated live (X-26 closed 16 Oct). | — | — | — | — |
| 57 | OAuth scopes | Pt | `openid email profile` with PKCE (`GOOGLE_AUTH_ACCEPTANCE_29OCT.md:34`). | Never tested live because providers are OFF. **B1.** | **P0** | S | Owner → Eng |
| 58 | 2FA | Pt | Users: Google and wallet carry their own MFA. Admins: the runbook lists "2FA: OWNER confirm" for Supabase, Render, Vercel and the mailbox (`BREACH_RESPONSE_RUNBOOK.md:130`). | **B9.** Owner turns on and confirms 2FA for GitHub, Supabase, Render, Vercel, Expo, Google Cloud, the domain registrar, the mailbox and Composio, then records it in the access register. | **P0** | S | Owner |
| 59 | Webhook signatures | NA | HMAC verifier with timestamp, key-id pinning and timing-safe compare exists and is tested, but no webhook is mounted. | — | — | — | — |
| 60 | Upload limits | P | No file uploads. JSON limits are 32 KB for identity and 2 MB for movement (`api/app.ts:95`), mapped to 413. | — | — | — | — |

### Deployment and development workflow

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 61 | Dependency updates | F | Dependabot alerts are **disabled** (GitHub API, 5 Dec). No audit step in CI. Mobile audit showed 78 advisories, 1 critical and 47 high (`X04_PREVIEW_BUILD_RUNBOOK.md:58`). DEP-EXC-2026-001 expired 21 Nov. | **B5.** Turn on Dependabot alerts (owner setting, free). Re-run the audit on the APK candidate and prove each high or critical advisory is unreachable or fixed. Then renew the exception with a sign-off, or upgrade. Add an audit step to CI that fails on new critical advisories. | **P0** | M | Eng + owner |
| 62 | Least privilege | Pt | RLS on every table with no policies (`0006`). CI workflows use `contents: read`. Hook grants are limited. Secrets live only in dashboards. | The API connects as the table owner. The repo is **public**. Composio holds broad tokens. Create a limited DB role for the API, decide on repo visibility (open since 15 Oct), and review Composio scopes. | P2 | M | Owner + Eng |
| 63 | Git branches | Pt | The deploy branch moves only to owner-approved SHAs, guarded by `renderBlueprint.test.ts`. | Protection on `main` is unknown (the API refused the read). The Vercel production branch was `main`, which holds the old site (risk noted 5 Nov). Owner protects `main` and the deploy branch and confirms the Vercel production branch. | P1 | S | Owner |
| 64 | Code review | Pt | Independent review on each milestone PR (for example #188, #189, #194: "ACCEPT WITH NOTES"). | No required-review rule, and there is only one human. Accept and record, or add a required review on the deploy branch. | P3 | S | Owner |
| 65 | Tests | P | Backend 533/533 (5 Nov) and 544/544 on #197, shared 177, mobile 1,037, website 35. Critical flows covered: auth threats, JWKS outage, deletion, movement end to end, compatibility. | No live end-to-end sign-in test (B1). | — | — | — |
| 66 | CI/CD | Pt | Backend, mobile and contract checks on PRs. Android artifact gate. EAS workflows are manual. Deploys are manual by design (owner gate). | Mobile checks run on every PR, but on push only for `main`. The EAS preview build is still blocked by the 3 missing `EXPO_PUBLIC_*` variables. | P1 | S | Owner (EAS vars) |
| 67 | Staging | Pt | One Render service plus one Supabase project, used as both staging and production. | **B2.** Deploy the reviewed `4e957f9` (or a later reviewed merge that includes the Android head) through the owner release gate, then run phone plan H-1..H-12 on the approved APK. | **P0** | S | Owner gate → Eng |
| 68 | Dev vs prod | F | One Supabase project, one API host, one set of keys. Tests run on CI Postgres, never against live. | A second free Supabase project is not available (the owner's other project uses the slot). Record this as an accepted risk before launch, or pay for a second project. | P1 | S | Owner decision |
| 69 | Preview deploys | Pt | Vercel previews were used for #189 (the deployment ids are recorded). EAS preview profile. Review APK workflow (`review-apk.yml`). | Previews are SSO-protected, so content could not be read without a bypass (5 Nov). Four unused Vercel projects fail on every push. Owner removes the unused projects. | P3 | S | Owner |
| 70 | Seed data | Pt | Synthetic players (E-37/E-39), synthetic walks (`movement/testing/syntheticWalks.ts`), CI migrations. | No one-command seed script for a fresh database. | P3 | S | Eng |
| 71 | Versioning | Pt | `app.json` 1.0.0. Remote `versionCode` auto-increments. OpenAPI 1.0.0. | `package.json` says 0.0.1 (C2). Routes have no version prefix. Align versions and tag each release. | P3 | S | Eng |
| 72 | Changelogs | F | No CHANGELOG. | Start `CHANGELOG.md` and Play "What's new" text with v1.0.0. | P3 | S | Eng |
| 73 | Infrastructure as code | Pt | `render.yaml`, `vercel.json`, `eas.json`, workflows and checksummed migrations. | Supabase Auth settings (providers, hook, URLs) are configured only in the dashboard. Export them as a checked document after X-05. | P3 | S | Eng |
| 74 | DNS | P | Live probe (§3): the apex is primary, `www` and `http` redirect with 308, TTL 30 min, CAA set. This matches `CORS_ORIGINS` and the sitemap host. | Lower the TTL to 300 s before any host move. | — | — | — |
| 75 | SSL renewal | P | Live probe (§3): website certificate valid to 7 Feb 2027 (Let's Encrypt), API to 17 Feb 2027 (Google Trust Services). Both renew automatically through the providers. CAA allows those issuers. The DB connection uses `verify-full`. | Add certificate expiry to the monitor in B8. | — | — | — |

### Email, payments and billing

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 76 | SPF, DKIM, DMARC | Pt | The app sends no email (OTP dropped). Live probe (§3): SPF present (Hostinger), DMARC `p=none`, DKIM not found at common selectors. | Turn on DKIM in Hostinger and confirm the selector. Then move DMARC to `p=quarantine` with a report address. This stops spoofing of the support address. | P2 | S | Owner |
| 77 | Stripe webhooks | NA | No payments in v1. | — | — | — | — |
| 78 | Failed payments | NA | No payments in v1. | — | — | — | — |
| 79 | Refunds | NA | No payments in v1. | — | — | — | — |
| 80 | Proration | NA | No payments in v1. | — | — | — | — |
| 81 | Sales tax, VAT, GST | NA | No payments in v1. | — | — | — | — |
| 82 | Invoices | NA | No payments in v1. | — | — | — | — |
| 83 | Usage limits | P | Cap of 1,000 accounts and 50 new per hour under an advisory lock (`stores.ts:570`), tested with a 20-way race. Rate limits (`middleware/rateLimit.ts`). 30 movement verifications a day. | Rate-limit counters reset on wake (C5). The cap and quota are in the database, so they are unaffected. | — | — | — |

### User data and privacy

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 84 | Account deletion | Pt | `POST /identity/account/delete`, a single erasure transaction plus the provider retry queue, tested. Website page and copy (#189 merged). Account stays erased after a restore. | Not tested end to end on live, because sign-in providers are OFF (B1). Run one live deletion after X-05 and record it. | P1 | S | Eng |
| 85 | Data export | Pt | `GET /identity/account/data` in draft #197 (tested, not merged, not deployed). | Merge and deploy after review. DPDP duties start in May 2027, and Play does not require export. | P2 | S | Owner gate |
| 86 | Privacy policy and Terms | Pt | `website/privacy/` is live. In-app legal screen. DPDP copy drafted (`DPDP_COPY_DRAFT.md`), not published. | **B10.** No Terms of Service page. D-2 (response period) is open. Publish Terms and the DPDP privacy copy in one reviewed website PR. | **P0** | M | Owner (lawyer) → Eng |
| 87 | Cookie consent | Pt | No cookies, trackers or analytics (`privacy/index.html:35,68`), so no consent banner is needed. | The website still loads Google Fonts from Google, a third-party request. Self-host the fonts to remove that third-party request. | P3 | S | Eng |
| 88 | Analytics | Pt | No analytics by design. Monitoring uses Android vitals and server counts. | No funnel. Add aggregate server counts (sign-ups, first session, first verified walk) with no personal data. | P3 | M | Eng |
| 89 | Accessibility | Pt | About 80 `accessibilityLabel`s in app code (100 matches including tests), plus `accessibilityLabels.test.ts`. Colour tokens test readable contrast. Website tests `lang`, skip link and `aria-live`. | No TalkBack or keyboard pass on a device. Add it to the phone test plan. | P2 | S | Eng |
| 90 | SEO basics | Pt | Titles, descriptions, OG tags, `sitemap.xml` (16 URLs, apex host, which matches the live primary), `robots.txt`. Sign-in is `noindex`. | No page-level SEO test. No `lastmod`. | P3 | S | Eng |

### AI application development

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 91 | Prompt injection | NA | The product has no AI features. The repo contributor guide forbids AI APIs in the app. |
| 92 | Token costs | NA | Same. |
| 93 | Spend caps | NA | Same. Billing caps still matter for the free hosts: see item 18 and Vercel build caps. |
| 94 | Context limits | NA | Same. |
| 95 | Model fallbacks | NA | Same. |
| 96 | Streaming | NA | Same. |
| 97 | Provider rate limits | NA | Same. |
| 98 | Evals | NA | Same. |
| 99 | Hallucination checks | NA | Same. |
| 100 | Embeddings | NA | Same. |
| 101 | Vector search | NA | Same. |
| 102 | Caching AI answers | NA | Same. |

### Bonus

| # | Item | Verdict | Evidence | Gap and fix | Pri | Effort | Owner |
|---|---|---|---|---|---|---|---|
| 103 | Disaster recovery drills | Pt | E-37 local drill. The real Supabase pause recovery on 29 Oct. Render rollback verified 31 Oct. X-26 key rotation. | No drill covers secrets (Render env, EAS keystore), DNS or a full rebuild. After B3 and B4, write and time one drill: new Supabase project from dump, Render env from the owner's vault, DNS switch. | P2 | M | Owner + Eng |

## 3. Live probe (read-only GitHub Actions)

Two runs on branch `ci/preship-probe-5dec`: run 47415583420, then run
47416936022. Both were on 5 Dec, about 01:38–01:52 IST. The workflow has
read-only permissions and no secrets.

| Check | Result | Items |
|---|---|---|
| **API `/health`** | **Did not answer.** Three tries of 100 s each, then 120 s with verbose output. DNS resolves (Cloudflare to Render origin) and TLS connects, but **0 bytes** come back in about 7 min in total. `/ready` also gave no answer in 60 s. | 19, 36, 38, 67 |
| Website apex | `https://movenrun.xyz/` returns 200 from Vercel. `www` and `http` return 308 to the apex. **The apex is now primary**, so the 17 Oct `www` problem is gone. | 52, 74, 90 |
| DNS TTL | 1,799 s (30 min) on the apex A records | 74 |
| CAA | letsencrypt.org, pki.goog, sectigo.com | 75 |
| TLS | Website: Let's Encrypt, valid to 7 Feb 2027. API: Google Trust Services, valid to 17 Feb 2027. Both renew automatically through the providers. | 75 |
| Headers | CSP (no `unsafe-inline`), `X-Frame-Options: DENY` and HSTS (2 years, no `includeSubDomains`) on every page | 50 |
| Legal pages | `/privacy/` 200, `/account-deletion/` 200, `/support/` 200, **`/terms/` 404** | 84, 86 |
| Unknown page | 404 with the 79-byte Vercel default body (no branded page) | 40 |
| Email DNS | SPF `v=spf1 include:_spf.mail.hostinger.com ~all`, MX Hostinger, **DMARC `p=none`**. No DKIM found at the common selectors (`google`, `default`, `resend`, `selector1`, `s1`). Hostinger may use a different selector, so this is unconfirmed. | 76 |

**What the API result probably means.** The API connects but never answers,
and the start command runs `db:migrate` before the server starts. This matches
29 Oct, when the Supabase Free project paused after a week with no use and
the service could not start. The cause is **not confirmed**: dashboard reads
are owner-only, and the connector route failed twice. **Owner check:** in
Supabase, see whether the project is paused (and restore it if so). In Render,
see the latest events for `movenrun-staging-api`. Nothing was changed from
here. This makes B8 urgent: the API was down and nothing reported it.

API CORS, oversized-body and unauthenticated-delete checks could not run while
the API was down. The 31 Oct smoke run (41232297629) still stands for CORS.

## 4. Launch blockers vs post-launch

**Launch blockers (P0):** 6, 7, 34, 36, 39, 57, 58, 61, 67, 86 (B1–B10).
They map to: X-05 provider approval, a backend release gate, backup and
restore, server error logging, uptime and alerts, the mobile error boundary,
admin 2FA, dependency triage, and Terms plus privacy copy.

**Before launch if possible (P1):** 5, 18, 19, 35, 37, 52, 63, 66, 68, 84.

**First month (P2):** 1, 3, 13, 15, 20, 26, 33, 42, 44, 62, 76, 85, 89, 103.

**Later (P3):** 2, 10, 12, 14, 21, 25, 31, 32, 40, 41, 43, 45, 47, 49, 50, 53,
64, 69, 70, 71, 72, 73, 87, 88, 90.

**Engineering work that is ready to start without new owner approval** (draft
PRs only, nothing deployed): B6 + item 35 (error and request logging), item 15
(`TZ=UTC` test), item 20 (app fetch timeouts, service code only), item 1
(index migration as a draft, not applied), item 61 (CI audit step), and items
40, 50 and 87 (website fixes for the next website review).

**Owner-only actions** (each about 10–30 minutes, from a phone):
B3 the first `pg_dump`, B9 2FA on every admin account, turning on Dependabot
alerts, branch protection, and recording item 68 as
an accepted risk. Approvals needed: X-05, the backend release gate (B2), the
mobile error boundary grant (B7), the monitor decision (B8), and the load test
(item 18).

## 5. Tracked metrics for this run

| Metric | Value |
|---|---|
| Team | 1 lead, 2 evidence collectors, 1 reviewer |
| Retries | Remote shell connector: 2 attempts, both 403, stopped. Probe workflow: 2 runs (the second added API detail) |
| Escalations | None. Owner items listed in §4 |
| Rework | Lead re-checked 6 collector claims, 0 corrected. Reviewer rejected the first draft; 10 verdict or wording fixes applied |
| Silent runs | None |
| Live changes | None. One read-only CI branch was pushed: `ci/preship-probe-5dec` |
| Time saved | Reused earlier ledgers instead of re-auditing: security audit 15 Oct, DPDP 29 Nov, app hardening gap, free hosting readiness, post-launch monitoring, evidence register, live setup guide |

## 6. Independent review

First pass (separate reviewer, 5 Dec): **REJECT**. The reasons, and what
was done about each:

| Finding | Action |
|---|---|
| Executive counts did not match §2 | Fixed. Counts are now taken from the table by script: 23 / 44 / 11 / 25 = 103 |
| Items 2, 31, 32, 49, 53 and 69 were Pass without a test (the checklist's rule) | All six changed to Partial, each with a test to add (P3) |
| Item 75 relied on an empty §3 | §3 filled from the probe. Certificate dates now come from a live check, so it stays Pass |
| Item 87 was NA but carried a gap | Changed to Partial (Google Fonts request) |
| Item 66 wording was misleading | Corrected (mobile checks run on every PR) |
| Item 89 label count | Corrected to about 80 in app code (100 including tests) |
| Model-tier and tooling names in §1 and §5 | Removed |
| Blocker rows mix P0 and P1 items | Clarified: each row lists its P0 item first |

The lead made two more changes after the probe: item 19 moved from Pass to
Partial (the API did not answer on 5 Dec), and item 74 moved from Partial to
Pass (the apex is primary on the live site).

Second pass: the lead re-checked the counts and the priority lists against §2
by script (103 items, no gaps, lists match). The reviewer did not see the
second pass, so it is labelled **ACCEPT WITH NOTES (lead re-check only)**.
