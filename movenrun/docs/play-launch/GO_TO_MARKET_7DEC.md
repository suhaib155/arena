# Go to market: Play v1 launch plan (7 Dec 2026)

Goal: MovenRun v1 (movement game, `io.movenrun.app`, India first, Delhi home
city, 1,000-account cap, free tier) live on Google Play as soon as Google's own
steps allow. Nothing here has been merged, deployed, built, paid for or
submitted. Every step marked **Owner** needs the owner's hand or written
approval.

## The honest timeline

Google's rules set the pace, not the code. For a new **Personal** developer
account Google requires a closed test with **at least 12 testers opted in for
14 continuous days** before you can even apply for production access
([Google help](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en),
re-checked 7 Dec 2026). So:

| Step | Who | Typical length | Earliest if started today |
|---|---|---|---|
| 1. Register the Play developer account, pay US$25, verify identity and phone | Owner | 1–7 days of Google review | ~9–14 Dec |
| 2. Database back on, backend release deployed, Google sign-in on | Owner approval, then engineering | 1 day | ~9 Dec |
| 3. Build the Play bundle (AAB) and pass the artifact gate | Owner approval, then GitHub Actions | 1 day | ~10 Dec |
| 4. Create the app in Play Console, paste declarations, internal test | Owner | 1 day | day after step 1 |
| 5. Closed test: 12+ testers, 14 continuous days | Owner + testers | 14 days | ~28 Dec |
| 6. Apply for production access | Owner | Google: often under a week, no promise | ~early Jan 2027 |
| 7. Publish with a staged rollout | Owner | same day | after step 6 |

The account (step 1) and the 12 testers (step 5) are the critical path.
Start both today; everything else fits inside the waiting time.

## Live state found on 7 Dec

| Check | Result | Evidence |
|---|---|---|
| Supabase project `movenrun` | **INACTIVE (paused)**. This is why the API has not answered since at least 5 Dec | Supabase management API read, 7 Dec 15:55 UTC |
| Render API service | Running, not suspended, live deploy `efd381b` (30 Oct), health check `/ready` | Render API read, 7 Dec |
| API `/health` and `/ready` from GitHub's network | 0 bytes in 120 s | Run 47858364903 on `ci/preship-probe-5dec` |
| Play developer account | None yet | Owner, 13 Oct and 19 Nov |
| EAS preview variables | 3 `EXPO_PUBLIC_*` variables still missing (last check 26 Nov) | Run 45865358907 |

## Launch line

| Part | Branch / commit | State |
|---|---|---|
| Mobile | `launch/play-v1-7dec` from `875f309` (owner-approved design checklist fixes on top of the Android RC `9fdc17d`) | Pinned. The frontend restyle work stays off this line unless the owner chooses it |
| Backend | `integration/backend-compat-5nov` at `4e957f9` (reviewed, not deployed) + error logging | Needs deploy approval |
| Website | `web/a5-website-repairs` at `15fd2e3` (Play declarations, #189) + Terms page | Needs promotion approval |

## Pre-ship blockers (5 Dec audit B1–B10) and what happened today

| # | Blocker | Status 7 Dec |
|---|---|---|
| B1 | Google / wallet sign-in off | Preflight passes; needs owner approval of X-05 and the dashboard steps in `X05_PROVIDER_ENABLEMENT_PREFLIGHT.md` |
| B2 | Live API behind the reviewed backend | Candidate `4e957f9` + logging ready; needs deploy approval |
| B3 | No backup | **Draft PR**: weekly encrypted `pg_dump` workflow (`ops/backup-uptime-7dec`). Owner adds two secrets |
| B4 | No real restore drill | Restore steps in `OPS_BACKUP_UPTIME.md`; run once after the first backup |
| B5 | Expired dependency exception, Dependabot off | Owner turns on Dependabot alerts; triage after |
| B6 | Server errors invisible | **Draft PR**: structured 5xx log line with no message, values or query strings (`ops/api-error-logging-7dec`) |
| B7 | No mobile error boundary | **Draft PR** into the launch line (`mobile/error-boundary-7dec`): calm fallback, Try again, Go to home, nothing leaves the phone |
| B8 | No uptime monitor; API down | Root cause found (paused database). **Draft PR**: hourly `/ready` check that opens a GitHub issue on failure; the hourly hit also keeps the free database from pausing again |
| B9 | Admin 2FA unconfirmed | Owner, from phone |
| B10 | No Terms page | **Draft PR**: `/terms/` page, footer links, sitemap, tests (`web/terms-7dec`) |

Each draft PR was written by one worker and checked by a separate reviewer.
Review findings were fixed before the PRs were opened (see the report).

## Store listing and declarations

Ready to paste: `STORE_LISTING.md`, `PLAY_CONSOLE_WORKSHEET.md`,
`PLAY_REGISTRATION_CHECKLIST.md`, `PLAY_INTERNAL_RELEASE_WORKFLOW.md`,
icon and feature graphic in `store-assets/`. Phone screenshots must come from
the Play-installed build (never concept art or the marketing reels).

Additions for an India-first launch:

- Countries: start with **India only** in production; widen later.
- Default language: English (India) `en-IN`, with an English (US) copy.
- Price: Free. Ads: No. In-app purchases: No.
- Contact email `info@movenrun.xyz`, website `https://movenrun.xyz`,
  privacy policy `https://movenrun.xyz/privacy/`, account deletion
  `https://movenrun.xyz/account-deletion/`, terms `https://movenrun.xyz/terms/`
  (after the website promotion).

## Closed test: finding 12 testers

Use a Google Group as the tester list (Play Console → Closed testing →
Testers → Google Groups) so people join with one link and their emails never
sit in a file. Aim for **15–20** people so that 12 remain opted in for all 14
days. Message to send them: `CLOSED_TEST_TESTER_KIT.md`.

## Not in v1

No tokens, balances, Deeds, onchain transactions, migration 0011, territory
economy activation or paid services. Wallet is a sign-in method only.
