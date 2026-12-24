# Spec: age gate, sign-in notice and nominee (mobile + backend)

**Spec only.** The mobile UI is frozen; no screen in `mobile/` changes in this
round. This describes what to build once the owner lifts the freeze for it and
has decided D-1 (minimum age: 18+, decided 29 Nov 2026). Not legal advice.

## 1. Age gate (s.9, r.10)

Policy (D-1, decided by the owner 29 Nov 2026): **accounts are 18+**. Guest play stays available
and keeps every route on the phone.

Flow, before the sign-in buttons:

1. One question, on the sign-in screen: "Are you 18 or older?" with
   **Yes, I'm 18 or older** and **No**. No date of birth is collected
   (data minimisation).
2. Yes: show the sign-in notice (§2), then Google / Wallet as today.
3. No: "You can keep playing as a guest. Your progress stays on this phone.
   Accounts are for players 18 and older." The sign-in buttons stay hidden for
   the rest of the app session. Nothing is sent to the server.
4. Same question on the website sign-in and account deletion pages before a
   new account can be created. Deletion of an existing account is never
   blocked by the gate.

Backend (later, needs a new migration, owner approval and a numbered slot after
the pending 0011):

- `users.age_attested_at timestamptz null`, set when the sign-in request
  carries `ageAttested: true`. A new account without it is refused with a
  typed error `age_attestation_required`; existing accounts are asked once on
  next sign-in.
- Tests: refused without attestation; existing account prompted, not
  deleted; attestation never logged with an email.

Play Console: target audience 18+; content rating questionnaire answers
match. Store listing must not target minors.

Not chosen: 13–17 with verifiable parental consent (r.10 requires reliable
identity/age details of the parent or a virtual token such as DigiLocker).
Even with consent, s.9(3) bars tracking and behavioural monitoring of a
child, which is what a route game does.

## 2. Sign-in notice (s.5, r.3)

A short screen (or sheet) shown once per install before the first sign-in,
and linked from Account → Privacy afterwards. It must stand on its own,
without needing the full policy. Text: `DPDP_COPY_DRAFT.md` §1. Buttons:
**Continue** (goes to sign-in) and **Read the full privacy policy**. The
notice version and time accepted are kept on the phone only; the server
learns nothing new.

## 3. Nominee (s.14, r.14; LAWYER: confirm the sub-rule)

Account → Account security → **Nominee**:

- Fields: nominee name, nominee email. Optional relationship.
- Save, change, remove. Removing deletes the row.
- Backend (later, migration needed): table `account_nominees` (user_id PK
  references users on delete cascade, name, email, created_at, updated_at),
  RLS on, included in `accountDeletion.ts` erasure and in the account data
  report. Rate limit writes.
- Until built: the email procedure in `DATA_RIGHTS_AND_RETENTION.md` §6.

## 4. Download my data (s.11)

Account → Privacy → **Download my data**: calls
`GET /identity/account/data` (code PR) and offers the JSON through the
system share sheet. Website: same button on the account deletion page after
sign-in. Both need the freeze lifted / a website release.
