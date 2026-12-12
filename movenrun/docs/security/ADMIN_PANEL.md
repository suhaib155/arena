# MovenRun admin panel

A web page at `/admin/` on the MovenRun site for running the game: look up
players, suspend or ban them, answer data requests, review runs the
anti-cheat flagged, pause run uploads in an incident, change sign-up limits,
manage the admin team and read a tamper-evident log of everything done.

Code: `backend/src/admin/` (API, mounted at `/admin`), `backend/drizzle/0013_admin_access.sql`
(tables), `website/admin/` (page).

## How it is locked down

- **Two separate checks to get in.** First the person signs in with their
  normal MovenRun account (Google or wallet). Then they must be on the admin
  team (`admin_members`) and give a 6-digit code from an authenticator app
  (TOTP, RFC 6238). Being a player is never enough.
- **Mandatory two-step sign-in.** A new team member sets up their
  authenticator on first sign-in and gets 10 one-time backup codes, shown once.
  Codes cannot be replayed. Five wrong codes lock the account's admin access
  for 15 minutes and end its admin sessions.
- **Short sessions.** 15 minutes idle, 1 hour at most. The token lives only in
  the browser tab's memory (never in storage or cookies), and closing the tab
  signs out. Signing out of MovenRun everywhere, a ban, or a role change ends
  admin sessions too.
- **Fresh code for dangerous actions.** Ban, restore, signing a player out,
  data download, delete, pausing uploads, sign-up limits and team changes
  each need a code entered in the last 5 minutes.
- **Least privilege, enforced on the server.** Every call checks the role in
  the API (`permissions.ts`); the page only greys buttons out to explain.
  Refused calls are logged.

  | Role | Can |
  | --- | --- |
  | Viewer | Read the overview, players (emails partly hidden), runs, consents, switches |
  | Moderator | Viewer, plus review runs and suspend players for a set time |
  | Admin | Moderator, plus full emails, ban, restore, sign players out, data download, pause uploads, audit log, see the team |
  | Owner | Everything, plus delete accounts, sign-up limits and manage the team |

  Nobody can act on their own account or change their own membership. Only an
  owner can act on the player account of someone on the admin team, and the
  last owner can never be removed or demoted.
- **Every action needs a reason and is logged.** `admin_audit_log` is
  append-only: database triggers refuse UPDATE, DELETE and TRUNCATE, and each
  entry is sealed with a hash of the one before, so the "Check nothing was
  changed" button finds any edit made around the triggers.
- **Secrets stay on the server.** Authenticator secrets are sealed with
  AES-256-GCM under `ADMIN_TOTP_KEY`; backup codes and session tokens are
  stored only as keyed hashes. The page never sees the database or the
  Supabase secret key. All admin tables have row level security on with no
  policies, and `anon` and `authenticated` have no grants, so the Supabase
  client keys cannot read them.
- **Web hardening.** Rate limits (10 sign-in attempts per 5 minutes, 120
  calls a minute), strict request validation, `no-store`, a strict Content
  Security Policy on `/admin/` (scripts from this site only), `noindex`, and
  `/admin/` is disallowed in `robots.txt`.
- **Kill switch fails safe for players.** If the switch can't be read, run
  uploads keep their last known state rather than breaking for everyone.

## Owner setup (once)

Nothing below has been done for you. Do the steps in order once the pull
request is merged.

1. **Make the key.** On your own computer run `openssl rand -base64 32`. Add
   the result as `ADMIN_TOTP_KEY` in the Render dashboard for the backend
   service (Environment). Keep a copy in your password manager: if it is lost,
   every admin has to set up their authenticator again.
2. **Apply the database change.** Migration `0013_admin_access` runs on the
   next deploy (the start command runs `db:migrate`). Try it on staging first.
3. **Fill the page's settings.** In `website/admin/index.html` replace
   `{{API_BASE_URL}}` and `{{SUPABASE_PUBLISHABLE_KEY}}` exactly as for the
   sign-in and account deletion pages.
4. **Allow the Google return address.** In Supabase, Authentication, URL
   Configuration, add `https://movenrun.xyz/admin/` to the redirect URLs.
   The admin page is on the main site, so `CORS_ORIGINS` needs no change; if
   you host it on another domain, add that origin there.
5. **Make yourself the owner.** Open `/admin/` and sign in with your MovenRun
   account. It says you're not on the team and shows your account id. In the
   Supabase SQL editor run:

   ```sql
   insert into admin_members (user_id, role) values ('<your account id>', 'owner');
   ```

   This is the only time anyone is added outside the panel.
6. **Set up your authenticator.** Sign in again. Scan or paste the key into an
   authenticator app (Google Authenticator, 1Password, Authy, and so on),
   enter the code, then save the 10 backup codes somewhere safe.
7. **Add the team** from the Team page, with the lowest role each person needs.

## If something goes wrong

- **An admin lost their phone:** an owner uses "Reset two-step" on the Team
  page. Their old codes stop working at once.
- **An admin account may be taken over:** an owner removes them from the team,
  then signs the player account out everywhere from Players.
- **The only owner lost their phone and backup codes:** in the SQL editor run
  `update admin_members set totp_secret_sealed = null, totp_enabled_at = null, totp_last_step = null where user_id = '<id>';`
  and `delete from admin_recovery_codes where user_id = '<id>';`, then sign in
  and set up again.
- **Turn the panel off completely:** remove `ADMIN_TOTP_KEY` from Render. Every
  admin call then answers `admin_not_configured`.
