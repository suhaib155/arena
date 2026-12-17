# MovenRun 29 Nov 2026: DPDP compliance and app hardening (code 4a1d6e0)

Not legal advice. Most DPDP duties are scheduled for 13 May 2027; this round
builds ahead of that and does not claim every duty applies today.

## Delivered (drafts, nothing merged, deployed or published)

| Branch | Contents | Checks |
|---|---|---|
| `privacy/dpdp-access-report-29nov` (4a1d6e0 + review fixes, base `integration/backend-compat-5nov`) | `GET /identity/account/data` right-of-access report (`backend/src/identity/accountData.ts`), processor list in code (`identity/privacy/processors.ts`), `docs/play-launch/PROCESSOR_REGISTER.md`; no migration | Backend strict 544/544 (unit 470, db 74, PostgreSQL), typecheck and API build clean |
| `privacy/dpdp-docs-29nov` (base `integration/backend-compat-5nov`) | `DPDP_COMPLIANCE.md` (20-item gap table), `BREACH_RESPONSE_RUNBOOK.md`, `DATA_RIGHTS_AND_RETENTION.md`, `DPDP_AGE_CONSENT_NOMINEE_SPEC.md` (spec only, UI frozen), `DPDP_COPY_DRAFT.md` (unpublished copy), `APP_HARDENING_GAP.md`, this report | Docs only |

## Gap table summary

7 Applies, 7 Partly, 6 N/A (SDF, DPO, DPIA, audit, Consent Manager,
legitimate uses). Biggest gap: children (DPDP child = under 18; the policy
says 13; a GPS route game is tracking, barred for children by s.9(3)). Others:
no published grievance period, no breach runbook, no collected processor
contracts, one-year log minimum vs erasure at deletion, nominee.

App hardening: server-side logic done; Hermes bytecode and no logs done;
R8/shrink later in its own tested PR; Play Integrity after Play registration;
pinning, HMAC, decoys not recommended; trademark is an owner action.

## Owner decisions

D-1 minimum account age (recommended 18+), D-2 published privacy response
period (recommended 30 days, cap 90), D-3 one-year security log after
deletion (ask a lawyer first), D-4 collect provider DPAs, plus trademark
filing (costs money) and when to enable R8.

## Lawyer list

See `DPDP_COMPLIANCE.md` "Needs a lawyer" (6 items).

## Handoff log

| Step | Role | Result |
|---|---|---|
| Read both guides, map the repo, build and test | Builder | Done. One retry: the database test moved to its own file so unit tests run without a database |
| Independent review of both branches | Reviewer (did not build) | ACCEPT WITH NOTES, confidence 0.8. Fixed: wallets added to the report, one read-only snapshot, stronger no-leak test, Expo row aligned, migration slot wording, nominee rule citation, wording in the hardening map |
| Re-test after fixes | Builder | Changed test files pass (10 unit, 1 PostgreSQL); typecheck clean |
