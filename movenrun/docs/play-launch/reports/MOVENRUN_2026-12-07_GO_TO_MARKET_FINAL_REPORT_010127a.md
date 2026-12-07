# Go to market: launch preparation, 7 Dec 2026

Code: launch line `launch/play-v1-7dec` at `010127a` (mobile `875f309` +
plan docs). Plan: `../GO_TO_MARKET_7DEC.md`. Tester kit:
`../CLOSED_TEST_TESTER_KIT.md`.

## Outcome

- Root cause of the API outage found: the Supabase project is **paused
  (INACTIVE)**. Render is running `efd381b` and is not suspended. Owner must
  restore the project from the Supabase dashboard.
- Four pre-ship blockers now have reviewed draft PRs: #200 (B6 error
  logging), #201 (B3 backup, B8 uptime), #202 (B10 Terms), #203 (B7 error
  boundary). Nothing merged, deployed or promoted.
- Launch line pinned so the parallel frontend restyle stays off it.
- Critical path is outside the code: Play developer account and 12 closed
  testers for 14 days. Earliest realistic public date: early January 2027,
  if the account is registered this week. Google decides the last step.

## Team and handoffs

| Handoff | Owner | Inputs | Definition of done | Result | Confidence |
|---|---|---|---|---|---|
| Lead: state check | Lead | Memory, 5 Dec audit, open PRs, Render/Supabase reads, probe run 47858364903 | Live state known | Done; database paused | High |
| Worker 1 (cheaper model): B6 + B3/B8 | Worker 1 | Branch bases, privacy rules | Pushed branches, tests run | Done | High / medium-high |
| Worker 2 (cheaper model): B10 + B7 | Worker 2 | Branch bases, website copy rules | Pushed branches, tests run | Done | High / medium-high |
| Reviewer (did not write code) | Reviewer | Four diffs | Verdict per branch | 1 REJECT (B6 logged raw messages and parameter values), 3 approve with nits | High |
| Lead: rework | Lead | Review findings | Every finding fixed or sent to owner | Fixed: B6 (56877af), backup secret scope (2c4f168), Terms changes wording (9bbe261), Go to home (d8b9366). Owner: governing law | High |

## Failures and limits (log lines)

- Probe 7 Dec: `/health` and `/ready` 0 bytes in 120 s (database paused).
- Workflows in #201 are not run: they need owner secrets and a merge to `main`.
- Error boundary not seen on a device; unit tests only.
- One mobile type-check was mistyped before a commit; re-run after: clean.
- Production SQL, provider settings, deploys, builds: not touched (approval).

## Metrics

| Metric | Value |
|---|---|
| Team | 1 lead, 2 workers, 1 reviewer |
| Retries | 0 tool retries; 1 rework round after review |
| Escalations | Owner list in `GO_TO_MARKET_7DEC.md` |
| Rework | 4 fixes after review |
| Silent runs | None |
| Live changes | None. One read-only probe re-run on `ci/preship-probe-5dec` |
| Time saved | Reused the 5 Dec audit and the existing Play worksheets instead of re-auditing |
