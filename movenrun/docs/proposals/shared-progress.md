> **Status: proposal only.** Nothing here is built, flagged on or migrated. It needs its own approval, privacy review and migration plan before any code. It is kept apart from the Routes redesign (#223) and the nine launch fixes (#214 to #222).

# MovenRun · Shared progress across phones

**Item 8 · Product and API proposal for review · 20 December 2026**

**Decision requested.** Pilot shared **confirmed movement XP** and workout outcomes for signed-in players. Leave guest records, unsent routes, quest XP, personal maps and territory on the device in the first version. Tell players exactly what syncs. This design introduces a server-side progress record and changes which workout wins the daily award. It needs its own approval, migration, privacy review and feature flag. Keep the redesign independent.

## What the player should see

A player finishes a walk offline on Phone A. A says “Saved on this phone · Waiting to sync” after a successful durable save. Phone B continues showing the last confirmed total. When A reconnects and the server verifies the walk, both phones show the same confirmed XP at the next sync. A second eligible workout still appears in history. Its daily movement bonus is zero if another workout already got that day’s award.

| Player action or result | Phone copy | What changes |
|---|---|---|
| Guest saves | Saved on this phone | Local summary only. No background upload. |
| Durable write fails | Couldn’t save. Try again. | Keep the session in memory with Retry and Discard. Never claim it is stored. |
| Waiting for connectivity | Saved on this phone · Waiting to sync | On the recording phone only. Estimated XP stays separate. |
| Update or terms needed | Update to sync or Review terms to sync | Keep history available. Pause automatic submissions. |
| Server accepts eligible movement | Verified · +90 XP | Show the server award once. Do not replay a celebration on refresh. |
| Second verified workout | Workout verified · Daily XP already earned | Keep pace and distance. No extra daily XP, territory or defence. |
| Server rejects or withholds a reward | Saved · No XP awarded | Give a safe reason. Show a review action only if it works. |
| Local retry expires or payload is discarded | Saved locally · Verification unavailable | Remove temporary evidence. A later matching server receipt can supersede this local status. |
| Prior award reversed | Adjusted after review · −90 XP | Show the corrected total and reason once. Keep the activity history readable. |

Use the References for screens **29–38, 52, 55–56, 59 and 73**. Put the outcome beside the workout. Keep a single confirmed total on Play and show local estimates separately. Use a small status icon, a readable label and a number. A visible loop never implies a server award. Preview stamps may celebrate finishing. Synced achievements must be derived from confirmed data. No money, tokens, saleable land, wallets or public route feeds enter this work.

## Why a new record is needed

- [The current mobile client](https://github.com/suhaib155/arena/blob/e61a2b63dc8e97ee661ac1d7a54a166dc65f3f74/movenrun/mobile/src/services/movementApi.ts#L353) already submits with a stable session ID and can read one verification or a bounded history. These replies describe verification. They do not supply an authoritative, revisioned XP balance.
- [The local XP ledger](https://github.com/suhaib155/arena/blob/e61a2b63dc8e97ee661ac1d7a54a166dc65f3f74/movenrun/mobile/src/lib/movementXp.ts#L63) has a 50-entry bound and settles once. [The local game store](https://github.com/suhaib155/arena/blob/e61a2b63dc8e97ee661ac1d7a54a166dc65f3f74/movenrun/mobile/src/store/useGameStore.ts#L410) keeps existing verdicts. A later void needs a newer server revision that can supersede the earlier result.
- [PR #215](https://github.com/suhaib155/arena/blob/2470d5d0de50383d37104d942672af706c551fbe/movenrun/backend/src/movement/http/router.ts#L70) cleans up the public rejection shape. It cannot by itself withdraw XP on another phone. [PR #221](https://github.com/suhaib155/arena/blob/04e1184f8a90f179cfd4c685efe87a5168238b26/movenrun/mobile/app/move/summary.tsx#L296) separates saving from the local daily task. Carry that separation into the API.
- [The upload pipeline](https://github.com/suhaib155/arena/blob/e61a2b63dc8e97ee661ac1d7a54a166dc65f3f74/movenrun/mobile/src/services/verifySession.ts#L172) sends first and decides what to retain after the response. A killed app can miss both the response and the chance to persist a retry. A server receipt alone cannot recover evidence that never left a phone.

## One worked example

Start with 400 verified movement XP and two eligible workouts on one account day. Both phones may show pending estimates. The server is the only writer of confirmed totals.

| Revision | Event | A’s workout | B’s workout | Confirmed XP |
|---|---|---|---|---:|
| 40 | Neither upload has arrived | Local pending | Local pending | 400 |
| 41 | A verifies first | +90 | Local pending | 490 |
| 42 | B verifies later | +90 | Verified, +0 | 490 |
| 42 | A retries after a lost response | Unchanged | Unchanged | 490 |
| 43 | A is voided after review | Award reversed | Still verified, +0 | 400 |
| 43 | B reinstalls and signs in | Voided | Verified, +0 | 400 |

**Proposed daily rule.** The first eligible verification committed for a day wins. This is predictable under retries, though an offline morning walk can lose the daily slot to an evening run. Use the validated workout end time in the account’s configured time zone. Store the resolved day and zone with the award. Time-zone changes apply prospectively, without rewriting previously settled days. Agree the default and travel boundary before rollout. Test midnight, daylight-saving changes and two phones in different zones.

**Proposed void rule.** Reverse the award exactly once. Initially keep the slot consumed to prevent repeated reassignment. This is conservative and may disappoint a player with another legitimate workout. A later policy could promote the next eligible workout in a single audited adjustment. Choose one policy before enabling shared balances.

**Proposed scoring.** Keep the existing [preview formula](https://github.com/suhaib155/arena/blob/e61a2b63dc8e97ee661ac1d7a54a166dc65f3f74/movenrun/mobile/src/services/moveSession.ts#L174) as the starting point for parity tests. It rounds 60 XP per kilometre plus 3 XP per minute, bounded to 25–300. Apply the floor only after eligibility is established. Use server-measured qualifying distance and time, version the rule, and grant zero for rejected or ineligible sessions. Test stationary drift before enabling any daily bonus. Skipping optional motion must remain neutral. The example uses 1 km and 10 qualifying minutes. The server should never accept a caller-provided award or trust the size of a drawn shape.

## Minimal data contract

Keep three independent facts. **Local delivery** answers whether a workout can still be sent. **Verification** answers what the server concluded. **Award** answers whether that workout changed the confirmed balance.

| Record | Key and minimum data | Invariant |
|---|---|---|
| Local save receipt | Local owner scope, client session ID, end day, delivery state, retry reference, estimate and last seen revision | No coordinates, trail, H3 identifiers, secret or raw motion. Never silently turn guest history into account history. |
| Temporary evidence | Owner and session, protected payload, expiry, retry budget and motion-choice version | Kept only on the recording phone until settled, discarded or expired. A release must handle unavailable protected storage explicitly. |
| Server workout receipt | Unique owner plus client session ID, revision, adjudication, safe reason code, rule version, award state, net awarded XP, day and updated time | One workout can have multiple revisions. A newer revision wins even when it changes verified to voided. |
| Daily award slot | Unique owner plus mission kind plus day, winning session ID, status | Separate from the workout key. One movement award per account day. A scoring-version rollout cannot reset the slot. |
| Award journal and account summary | Immutable event ID, signed XP delta, receipt revision, reference to original grant for reversal, account sequence and confirmed total | Grant once and reverse at most once. Use the same transaction for the journal, summary, receipt and sync event. |

No GPS, polygons, route fingerprints, location cells or raw step counts belong in this progress response, analytics, notification or debug log. The existing verification service has its own data handling. Account deletion, data export and retention must include the new records and any backups. Update the “stored on your phone only” statement before enabling account XP.

### Reads and writes

1. Retain the existing `POST /movement/verify` and `GET /movement/verify/{sessionId}` contract for old clients. Reuse the authenticated owner and stable session ID. After a lost response, look up the same ID first. Reuse the same ID for every retry. Never credit the device’s previously displayed estimate.
2. Add an authenticated `GET /me/progress` snapshot, with confirmed movement XP, account revision, current daily state, a bounded first page of recent receipts and an opaque continuation. The server gets the owner from authentication. Include no caller-supplied account ID.
3. Use `GET /me/progress?cursor=…` for additional pages and incremental changes. Page a stable snapshot at a fixed upper revision. Keep a separate next-page token and a sync cursor issued only after the final page. Stage pages by owner. Publish the total and receipts together and persist the cursor in the same local commit. On an interrupted sync retry the same page. On an expired cursor rebuild from a fresh snapshot while preserving unsent local records.
4. Order corrections by a per-account sequence. Ignore stale snapshots, duplicate receipt revisions and late callbacks for a different sign-in. Accept a newer server receipt even if the phone previously showed “expired.” Replace the confirmed total with the server total. Never add a received total to a local balance.
5. Model a moderation void as a new revision from the same transaction as the adjustment. If verification and progress use different transactions, persist a durable event with the original verification or moderation write, deduplicate by event ID, and show pending until processed. Avoid an unrecorded second write after a successful commit.

Example of the final response after the correction above, with synthetic identifiers. The two changed receipts reflect their respective latest revisions.

```json
{
  "schemaVersion": 1,
  "asOfRevision": 43,
  "confirmedMovementXp": 400,
  "daily": { "day": "2026-12-20", "movementSlot": "consumed" },
  "receipts": [
    {
      "sessionId": "mv-example-walk-0001",
      "revision": 43,
      "day": "2026-12-20",
      "rulesVersion": 1,
      "verification": "voided",
      "award": "reversed",
      "netXp": 0,
      "adjustmentXp": -90,
      "reason": "voided_by_review"
    },
    {
      "sessionId": "mv-example-walk-0002",
      "revision": 42,
      "day": "2026-12-20",
      "rulesVersion": 1,
      "verification": "verified",
      "award": "no_award",
      "netXp": 0,
      "reason": "daily_already_awarded"
    }
  ],
  "nextPage": null,
  "syncCursor": "example-cursor-43"
}
```

### Offline and privacy rules

- Save a coordinate-free receipt and any allowed retry reference durably **before** sending. Persist the intended session ID once. Use a transactional local store or a recoverable write protocol. On recovery, resolve an uncertain send with the owner-scoped lookup before resubmitting evidence.
- Keep the existing three-route, seven-day and six-total-attempt bounds unless explicitly changed. On the fourth offline save, offer “Save summary only” or “Manage waiting workouts” before losing any pending evidence. Keep the coordinate-free receipt when evidence leaves. Do not retain route payloads as part of the new progress feature.
- Require current permission and account choice for optional motion. A withdrawal invalidates older queued and in-flight counts. Persist the consent version or equivalent withdrawal marker across restarts before relying on that guarantee. If cleanup fails, report it and suppress further motion use until resolved. Denied motion never blocks GPS-only activity.
- A failed consent check or unsupported legal version should pause new account uploads under a separately versioned compatibility plan. Avoid spending retries on background checks while blocked. History, sign-out and deletion remain available. Guest mode never sends a route.
- Clear owner-specific state on sign-out or deletion, cancel active work and prevent stale responses from repopulating it. Explain any waiting workouts before a voluntary sign-out where practical. If a phone never uploaded a workout and its local data is erased, shared progress cannot recover it.

## Implementation and release

**Build in stages.** First add durable local receipts and honest delivery states. Next, shadow-write server receipts, the grant journal and correction events behind a disabled flag. Compare totals with controlled fixtures before displaying them. Then pilot read-only sync with two signed-in devices. Enable the confirmed movement total only after successful reconciliation. Leave the old UI behind a rollback flag and preserve the journal when rolling back.

**Migration.** Keep existing on-device values visible as legacy local progress. Start confirmed balances at an explicit cutover. Do not sum local XP from multiple phones, promote a client total, or infer a historical grant solely from “verified.” Backfill only when an authoritative earning record and the applicable historical rule exist. Use a separate label for synced movement XP until quest and badge rules have their own design.

**Required demonstrations before pilot**

- Two phones save different workouts on the same day at the same time. History has two entries and the journal has one grant. An exact retry produces no new grant.
- A server response is lost. Restart, recover by session ID and display the award once. Kill the process before the first upload and after the server commits.
- Verify, then void, then replay the correction. A second phone, reinstall and stale offline cache converge on the same lower total without a duplicate deduction.
- Deny motion, withdraw during send, switch accounts during refresh and delete the account during pagination. No record appears under the wrong user. Revoked counts stay absent.
- Fill the queue, fail storage reads and writes, cross midnight offline, expire a cursor and resume a partial sync. No silent loss or extra XP. No map geometry appears in progress responses.
- Confirm the exact release client against both the old verification endpoints and the new progress response. Measure cold start, save latency and history scrolling on a lower-end Android phone. Rehearse disabling sync without losing receipts.

**Sign-off choices.** Confirm the scope of synced progress, time-zone policy, first-verified daily winner, reversal policy and migration boundary. Until then, leave these as design proposals. No public leaderboard, transferable reward or ownership claim should depend on a local estimate.

## Review notes, 21 December 2026

I checked the code claims above against the cited commits.

- The local XP ledger keeps at most 50 entries (`MAX_MOVEMENT_XP_ENTRIES`, `src/lib/movementXp.ts`). Confirmed.
- The preview formula is 60 XP per km plus 3 XP per minute, held between 25 and 300 (`src/services/moveSession.ts`). Confirmed.
- The upload pipeline sends first and only decides what to keep after the reply (`runSubmission` then `settleDurableState` in `src/services/verifySession.ts`). Confirmed, so a phone killed mid send can lose both the reply and the retry entry, as the proposal says.
- The retry bounds are three routes, six attempts in total including the first, and seven days from the end of the session (`src/lib/pendingVerification.ts`). Confirmed.
- The motion withdrawal guard added to #219 on 21 Dec is a counter in memory. It covers a withdrawal during a send but does not survive a restart. The proposal's call to persist a consent version or withdrawal marker before relying on that guarantee still stands.

Open decisions for the owner, unchanged from the proposal: what syncs in the first version, the time zone policy for the daily award, first verified wins, the reversal policy, and the migration cutover.
