# Personal data breach runbook (DPDP Act s.8(6), Rules r.7)

For Team MovenRun. Use it for any **personal data breach**: unauthorised
processing, accidental disclosure, acquisition, sharing, use, alteration,
destruction or loss of access to personal data that affects its
confidentiality, integrity or availability. A leaked database URL, an exposed
service-role key, a provider incident that touches our project, and deleting
the wrong account's data all count.

Not legal advice. Before sending the first Board report, call the lawyer if
one is retained; do not wait for them to start the clock.

## 1. The clock

| When | What | Who |
|---|---|---|
| T0 | Breach becomes known (our own finding, a provider email, a player report) | Whoever sees it writes T0 in the breach log (§5) |
| T0 to T+1h | Contain (§2). Do not delete evidence | Owner |
| Without delay | Tell each affected player (§3) | Owner |
| Without delay | First intimation to the Data Protection Board (§4a) | Owner |
| Within 72h of T0 | Detailed report to the Board (§4b), unless the Board allows longer on a written request | Owner |
| After | Close-out in the breach log, fix, review this runbook | Owner |

## 2. Contain (first hour)

Pick what fits; record each step and time in the log.

- **Supabase key or database password exposed:** rotate in Supabase
  (Project Settings → API keys / Database), then update the Render
  environment by name only. Follow `X26_SIGNING_KEY_RUNBOOK.md` for JWT
  signing keys.
- **Render compromised or wrong deploy:** roll back to the last known-good
  deployment (`deploy/render-free-staging` history); suspend the service if
  data is leaking.
- **Account takeover wave:** set new-account quota to 0 (`account_capacity`),
  revoke sessions (`auth_sessions` status), disable the provider in Supabase
  Auth.
- **Website (Vercel) defaced or leaking:** roll back to the previous
  production deployment.
- **A provider's incident:** read their notice, find whether our project is
  named, ask them in writing for the affected data and time window.
- Keep logs: export Render and Supabase logs before they age out (Free plans
  keep them only briefly).

## 3. Tell affected players (r.7(1))

Send to each affected account's sign-in email (wallet-only accounts have no
email: post a notice on the website and in the app, and say so in the Board
report). Plain language, in English, signed "Team MovenRun".

Template:

> Subject: Important: a security incident affecting your MovenRun account
>
> On [date] we found that [what happened, in one sentence]. It affected
> [which of your data: e.g. your email address and saved session summaries].
> It happened between [start] and [end] and affected [where: e.g. our
> database host].
>
> What this may mean for you: [likely consequences, e.g. someone may know
> your email address and approximate areas you walked].
>
> What we have done: [containment and fixes].
>
> What you can do: [e.g. sign out all devices in Account security; watch for
> emails pretending to be MovenRun; we never ask for your password or
> wallet recovery phrase].
>
> Questions: reply to this email or write to info@movenrun.xyz.
>
> Team MovenRun

Required contents (r.7(1)): description of the breach (nature, extent,
timing, location); likely consequences; mitigation done or planned; safety
measures the player can take; contact for questions. The template covers all
five; do not remove a line.

## 4. Tell the Data Protection Board (r.7(2))

Use the Board's official online channel (find it from the Ministry of
Electronics and IT's DPDP pages before each use; record the URL used in the
log).

**4a. First intimation, without delay:** a description of the breach,
including its nature, extent, timing and location, and its likely impact.

**4b. Detailed report, within 72 hours:**

1. Updated description of the breach.
2. Broad facts: the events, circumstances and reasons that led to it.
3. Mitigation measures taken or proposed.
4. Any findings about the person who caused it.
5. Remedial measures taken to prevent it happening again.
6. A report on the player notifications sent (count, date, channel, a copy
   of the text).

If 72 hours is not enough, ask the Board in writing for more time before the
deadline and record the request.

## 5. Breach log

Keep one row per incident in the private evidence register
(`EVIDENCE_REGISTER.md` style, but in the owner's private storage if it names
players). Never put player emails in the repository.

| Field | Example |
|---|---|
| Id | BR-2026-001 |
| T0 (UTC and IST) | |
| Found by / how | |
| Data and accounts affected (counts only in repo) | |
| Containment steps with times | |
| Player notice sent (time, count, channel) | |
| Board intimation (time, reference) | |
| Board 72h report (time, reference) | |
| Root cause | |
| Fix and the commit or setting that carries it | |
| Closed (date) | |

Not every security event is a breach (a blocked sign-in attempt is not). Log
near misses too, marked "not a breach", with the reason: the Board can ask why
something was not reported.

## 6. Access register (r.6(1)(c), (g))

Who can reach personal data. Review every 6 months and after any team change.

| System | Who has access | How access is protected | Last reviewed |
|---|---|---|---|
| Supabase project tavxmwuwkeynbnzfwove | Owner | Owner's Supabase login (2FA: OWNER confirm) | 2026-11-29 (from records, not re-checked) |
| Render service movenrun-staging-api | Owner | Owner's Render login (2FA: OWNER confirm) | 2026-11-29 (from records) |
| Vercel project movenrun-website | Owner | Owner's Vercel login (2FA: OWNER confirm) | 2026-11-29 (from records) |
| Expo / EAS | Owner; GitHub Actions via EXPO_TOKEN | Secret in GitHub Actions only | 2026-11-29 (from records) |
| GitHub suhaib155/arena | Owner and connected automation | No player data in the repo | 2026-11-29 |
| info@movenrun.xyz mailbox | Owner | Mailbox login (2FA: OWNER confirm) | 2026-11-29 |

## 7. Drill

Once before Play launch, run a paper drill: pick a scenario ("service-role key
pushed to a public gist"), walk §2–§4 with a timer, fill a log row marked
DRILL. Record the date here.

- Drill: not yet run.
