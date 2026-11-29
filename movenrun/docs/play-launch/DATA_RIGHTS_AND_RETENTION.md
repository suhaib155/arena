# Data rights and retention procedure (DPDP Act s.11–s.14, Rules r.8, r.14)

How Team MovenRun answers a player's privacy request, how long each kind of
data is kept, and what is still open. Not legal advice.

## 1. One channel, one clock

- Channel: **info@movenrun.xyz**, subject line starting with "Privacy".
  The same address is the grievance contact (s.13) and the published business
  contact (s.8(9)).
- Published response period: **[D-2: owner sets, recommended 30 days; must
  not exceed 90 days (r.14(3))]**. It applies to privacy requests and data
  grievances only; general support keeps the "no fixed promise" rule.
- Log each request (date in, type, date answered) in the owner's private
  request log. Never put the requester's email in the repository.
- The player must first use this channel before going to the Data Protection
  Board (s.13(3)); the privacy policy says so.

## 2. Access (s.11)

1. Ask the player to sign in and use **Download my data** (after the code PR
   and a later app/website change) or, until then, reply from the account's
   sign-in email.
2. Operator path today: confirm the requester controls the account (the
   request comes from the account's Google email, or they sign in on the
   website), then call `GET /identity/account/data` with their session, or
   run the equivalent read-only query in Supabase. Send the JSON with a short
   cover note.
3. The report includes `sharedWith` (every processor and independent party,
   with location) and `heldElsewhere` (phone, sign-in provider, provider
   logs), which answers "who received my data".
4. Wallet-only accounts have no email. They sign in on the website to prove
   control; the request cannot be answered by email alone.

## 3. Correction and accuracy (s.12, s.8(3))

- Email address: comes from Google; the player changes it at Google and signs
  in again. MovenRun does not edit it by hand.
- A verified session the player believes is wrong (rejected, wrong
  distance): the operator looks at the stored summary and the rejection
  reasons; XP is the only consequence. A rejected session cannot be
  re-verified without its route, which the server never stored; say so.
- No data is shared with another Fiduciary, so the s.8(3) sharing case does
  not arise.

## 4. Erasure and retention (s.8(7), s.12, r.8)

Erasure is self-service: Delete account in the app and on the website.
`backend/src/identity/accountDeletion.ts` erases every database row for the
account in one transaction and queues the Supabase user, retried until the
provider confirms. Withdrawing consent = deleting the account (s.6(4)).

| Data | Kept for | Basis |
|---|---|---|
| Account, sign-in methods, email | Until deletion | Consent; purpose = account |
| Verified session summaries, map cells | Until deletion | Consent; purpose = progress |
| Sign-in sessions | 7 days past refresh expiry (30 days from issue), or deletion | Security |
| Security events | Until deletion; one anonymous `account_deleted` row kept | Security. **D-3: see §5** |
| Wallet sign-in challenges | 5 min expiry, cleared a day later | Single-use sign-in |
| Used Google sign-ins (no personal data) | 30 days | Replay protection |
| Phone queue of unsent sessions | 7 days max | Delivery |
| Provider logs | Provider's own terms | Provider |

Inactive accounts: the Third Schedule's erase-after-3-years-inactive rule
covers online gaming intermediaries with 50 lakh or more registered users in
India. MovenRun is capped at 1,000 accounts, so it does not apply. Re-check if
the cap is lifted. A voluntary inactivity rule is a product decision, not
required.

Website wording: the live policy promises no fixed deletion time and says
email deletions are handled by hand. Do not add a "30 days" promise unless
the manual path is operationally verified (owner rule).

## 5. Open: one-year log minimum (D-3)

r.6(1)(e) asks a Fiduciary to keep logs and personal data needed to detect,
investigate and remediate unauthorised access for **one year**; r.8(3) asks
for personal data, traffic data and logs to be kept for at least one year
for the Seventh Schedule purposes. Today:

- `security_audit_events` rows are deleted with the account;
- the API never stores network addresses;
- Render Free and Supabase Free keep their logs only for short periods.

Options are in `DPDP_COMPLIANCE.md` D-3. LAWYER question 1. Nothing changes
until the owner decides.

## 6. Nominee (s.14, r.14(4))

v1 procedure (no app change):

1. The player emails info@movenrun.xyz from the account's sign-in email (or,
   for wallet accounts, signs a request on the website when that exists) with
   the nominee's name and an email address.
2. The operator records it in the private request log, linked to the account
   id, and replies to confirm. The nominee's details are personal data of a
   third party: keep them only for this purpose, delete them with the account.
3. When a nominee writes, they send proof of death or incapacity. The
   operator checks it, then acts only on the player's rights (access, erasure).
   LAWYER: what proof is acceptable.

In-app nominee: `DPDP_AGE_CONSENT_NOMINEE_SPEC.md` §3.
