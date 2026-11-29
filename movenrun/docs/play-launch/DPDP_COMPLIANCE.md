# DPDP compliance plan (India) — 29 Nov 2026

The Digital Personal Data Protection Act, 2023 ("the Act") and the DPDP Rules,
2025 ("the Rules") apply to MovenRun because it processes digital personal data
of people in India (home city Delhi). MovenRun is a **Data Fiduciary**; each
player is a **Data Principal**.

**Timing.** The Act is coming into force in stages. Most day-to-day duties
below are scheduled for **13 May 2027**; some provisions (the Board, Consent
Manager registration) started earlier. This plan builds now so v1 does not
have to be redone, and does not claim every duty applies today.

**Not legal advice.** This maps a founder guide (September 2026) to the code.
Items marked LAWYER need an Indian privacy lawyer before launch in India.

Status: **Applies** (needed, gap remains), **Done** (evidence in repo),
**Partly** (some done, gap named), **N/A** (does not apply to MovenRun now,
with the trigger that would change that).

## Gap table: the 20 guide items

| # | Item (Act / Rules) | Status | Evidence in repo | What remains | Where it is handled |
|---|---|---|---|---|---|
| 1 | Grounds for processing (s.4, s.7) | Partly | Consent ground: signing in is optional, guest play sends nothing (`DATA_INVENTORY.md`); location permission is a system prompt; account creation is the player's choice | Consent must follow a notice that meets r.3 (itemised data + purpose, how to withdraw, how to complain to the Board). Today the privacy policy is linked but there is no notice screen at sign-in | Notice text: `DPDP_COPY_DRAFT.md` §1. Screen: `DPDP_AGE_CONSENT_NOMINEE_SPEC.md` §2 (mobile UI frozen, spec only) |
| 2 | Certain legitimate uses (s.7) | N/A | MovenRun relies on consent for all player data | Do not stretch s.7 to cover analytics or marketing later | — |
| 3 | General duties of the Fiduciary (s.8(1)) | Applies | Processors listed in the privacy policy | MovenRun stays responsible for what Supabase, Render and Vercel do. Keep the register current | `PROCESSOR_REGISTER.md` (code PR) |
| 4 | Processors and contracts (s.8(2), r.6(1)(f)) | Applies | None collected | Owner accepts or downloads each provider's data processing addendum and keeps a copy | `PROCESSOR_REGISTER.md` contract column (OWNER) |
| 5 | Data accuracy (s.8(3)) | Partly | Movement summaries are computed by the server from the route, not typed in. No data is shared with another Fiduciary | Players can ask for correction by email. A verified session decides XP only; note how a wrong verification can be reviewed | `DATA_RIGHTS_AND_RETENTION.md` §3 |
| 6 | Reasonable security safeguards (s.8(5), r.6) | Partly | HTTPS only, tokens in Android keystore, hashed refresh tokens and codes, RLS on every table, no request-body logging, PKCE, single-use codes (`AUTH_SECURITY_REVIEW.md`, 15 Oct audit) | r.6(1)(e): keep logs for detection for one year. Today security events are deleted with the account and provider logs are short (Supabase Free, Render Free). Needs a decision (D-3) | `DATA_RIGHTS_AND_RETENTION.md` §5, decision D-3 |
| 7 | Technical and organisational measures (s.8(4), r.6(1)(g)) | Partly | One operator; dashboards behind owner accounts; secrets never in the repo | Write down who has access to what and review it every 6 months | `BREACH_RESPONSE_RUNBOOK.md` §6 (access register) |
| 8 | Breach notification (s.8(6), r.7) | Applies | Incident handling done once (X-26 key revocation), no written breach procedure | Runbook: notify affected players without delay, notify the Board without delay and give the detailed report within 72 hours; templates; breach log | `BREACH_RESPONSE_RUNBOOK.md` |
| 9 | Retention and purpose (s.8(7), r.8) | Partly | Retention per table in `DATA_INVENTORY.md`; account deletion erases DB rows and the Supabase user; cleanup jobs; the r.8 Third Schedule 3-year inactivity rule covers only gaming platforms with 50 lakh+ users | Confirm the one-year log minimum in r.8(3) against "deleted with the account" (D-3). Website "30-day manual deletion" wording is not used on the live site and stays out until operationally verified | `DATA_RIGHTS_AND_RETENTION.md` §4 |
| 10 | Children's data (s.9, r.10, r.12) | **Applies, biggest gap** | Privacy policy says "not directed at children under 13". The Act treats everyone under **18** as a child. No age question anywhere | A GPS route game is tracking; s.9(3) bars tracking and behavioural monitoring of children, and r.12 exemptions do not cover games. Owner decided 29 Nov (D-1): accounts 18+ only, age declaration before sign-in, guest play stays on the phone | `DPDP_AGE_CONSENT_NOMINEE_SPEC.md` §1, copy §2 |
| 11 | Right to access (s.11) | Partly → code PR | Email request only ("ask us for a copy") | New `GET /identity/account/data`: all DB data for the account, the providers it is shared with, and what is held elsewhere. App and website buttons later (UI frozen) | Code PR #197 (privacy/dpdp-access-report-29nov), procedure in `DATA_RIGHTS_AND_RETENTION.md` §2 |
| 12 | Grievance redressal (s.13, r.9, r.14(3)) | Applies | info@movenrun.xyz published; website deliberately promises no response time | The Rules require a **published** response period, at most 90 days. This conflicts with the owner's website rule "no fixed support response promises" for privacy requests only. Owner decision D-2 | `DATA_RIGHTS_AND_RETENTION.md` §1, copy §3 |
| 13 | Right to nominate (s.14, r.14) | Applies | Nothing | v1: nominate by email from the account's sign-in email, kept in an off-database register, deleted with the account. Later: in-app nominee (spec) | `DATA_RIGHTS_AND_RETENTION.md` §6, spec §3 |
| 14 | Consent Manager (s.2(g), s.6(7)-(9), r.4) | N/A | MovenRun is not a Consent Manager | Trigger: a player arrives through a registered Consent Manager; then honour consent given through it | — |
| 15 | Processing outside India (s.16, r.15) | Partly | Privacy policy names US hosting (Supabase us-east-1, Render US) | Say plainly that data is processed outside India; re-check government restrictions before launch | `PROCESSOR_REGISTER.md`, copy §1 |
| 16 | Significant Data Fiduciary (s.10) | N/A | 1,000-account cap, no notification | Trigger: a government notification naming MovenRun or its class | — |
| 17 | Data Protection Officer (s.10(2)(a)) | N/A | Not an SDF | Trigger: SDF notification. Until then the published contact is info@movenrun.xyz (s.8(9)) | — |
| 18 | DPIA (s.10(2)(c), r.13(1)) | N/A | Not an SDF | Voluntary short assessment recommended before territory/clubs go live (new location features) | — |
| 19 | Independent data audit (s.10(2)(b), r.13(1)) | N/A | Not an SDF | Trigger: SDF notification | — |
| 20 | Data Protection Board (s.18, s.27, s.33) | Applies | Incident records exist for X-26 in `EVIDENCE_REGISTER.md` | Keep a breach log with facts and decisions; privacy policy tells players they can complain to the Board after using the grievance route | `BREACH_RESPONSE_RUNBOOK.md` §5, copy §1 |

Count: 7 Applies, 7 Partly, 6 N/A, 0 fully Done (item 11 moves to Done when the code PR merges and the app or website shows it).

## Other Rules duties the guide does not list

| Duty | Status | Plan |
|---|---|---|
| Notice language (s.5(3)): English or any Eighth Schedule language at the player's option | Applies | English first (owner: English, Delhi). Offer Hindi later; LAWYER: whether English-only is enough for v1 |
| Withdrawal as easy as giving consent (s.6(4)) | Done for accounts | Delete account in the app and on the website; sign out; location permission in phone settings |
| Business contact published (s.8(9)) | Done | info@movenrun.xyz on the website and in the privacy policy |
| Erase when consent is withdrawn and tell processors (s.8(7), s.12(3)) | Done | `accountDeletion.ts` erases DB rows in one transaction and queues the Supabase user; the website and app show pending until both finish |

## Owner decisions

- **D-1 Minimum age. DECIDED 29 Nov 2026 by the owner: accounts 18+
  (self-declared), guests any age, no child accounts in v1.** The alternative (13–17 with verifiable parental
  consent through DigiLocker-style tokens, and no tracking) is incompatible
  with a GPS route game. Also sets the Play "target audience" to 18+.
- **D-2 Published response period** for privacy requests and grievances.
  Recommended: "within 30 days" (legal cap 90). Support email for everything
  else keeps the "no fixed promise" rule.
- **D-3 One-year log minimum.** Options: (a) keep a pseudonymous security log
  (event type, time, hashed account id, no email or route) for one year after
  deletion; (b) keep today's "deleted with the account" and accept the gap
  until a lawyer confirms. Recommended: ask the lawyer, build (a) as a draft
  migration only if they confirm. No migration is written in this round.
- **D-4 Contracts.** Owner downloads/accepts the DPAs in `PROCESSOR_REGISTER.md`.

## Needs a lawyer

1. Whether r.8(3) / r.6(1)(e) one-year log retention overrides erasure of
   security events at deletion (D-3).
2. Whether self-declared age is "due diligence" enough for 18+ accounts, given
   guest play still loads the Google Maps SDK (Google receives device data).
3. Whether Google (Maps SDK, Sign-In) is a processor or an independent
   Fiduciary for MovenRun's purposes.
4. Whether English-only notice is enough for v1.
5. The exact Board breach-report format once the Board publishes one.
6. Whether the website's sign-in pages (wallet address) need their own notice.

## Application security playbook

The second guide (application security and anti-reverse-engineering) is
mapped in `APP_HARDENING_GAP.md`.
