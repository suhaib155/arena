# Backup and uptime workflows

Two GitHub Actions workflows cover launch blockers B3 (backup) and B8 (uptime).

> Scheduled workflows only run once the workflow file is on the default branch
> (`main`). Until the owner merges the branch that adds them, the schedules do
> not fire. `workflow_dispatch` (Run workflow button) also needs the file on `main`.

## Uptime check (`.github/workflows/uptime-check.yml`)

- Runs hourly (minute 17) and on demand. It never runs more often: there is no
  keep-awake pinging, the host is allowed to sleep.
- GETs `https://movenrun-staging-api.onrender.com/ready`, up to 3 tries, 90 s
  each, to ride out a Render free cold start.
- On failure it opens an issue titled "API uptime check failing" (or comments
  on the open one) with the time and HTTP status only. The issue gives the
  owner a GitHub notification. On success it closes that issue.

## Database backup (`.github/workflows/db-backup.yml`)

- Runs weekly (Sunday 02:30 UTC) and on demand, in the `db-backup` environment.
- Needs secrets `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE`. If either is missing
  the run stops with a clear message and fails.
- Installs `postgresql-client-17` from the PGDG apt repository, runs
  `pg_dump --format=custom --no-owner` (privileges are kept), and pipes the
  dump straight through `gpg --symmetric --cipher-algo AES256`. The passphrase
  is passed on a file descriptor, never on a command line.
- Uploads only the encrypted file as an artifact, kept 7 days. The log shows
  only its byte size and SHA-256. The repository is public: nothing unencrypted
  is ever written to an artifact or the log.

## Owner setup (phone only)

1. Get the database URL: Supabase dashboard, open the project, tap **Connect**,
   choose **Session pooler**, copy the connection string and put your database
   password in place of the password placeholder.
2. Choose a long random passphrase and store it in your password manager. Without
   it a backup cannot be opened.
3. In GitHub (browser, desktop site view), open the `suhaib155/arena` repository,
   **Settings**, **Environments**, **New environment**, name it `db-backup`,
   **Configure environment**.
4. Under **Environment secrets**, **Add environment secret**: name
   `SUPABASE_DB_URL`, value the string from step 1. Add another named
   `BACKUP_PASSPHRASE` with the passphrase from step 2.
5. Merge the pull request that adds these files to `main`.
6. **Actions**, **Database backup**, **Run workflow** to test. Check that the run
   is green and the artifact `db-backup-encrypted` exists. Do the same for
   **Uptime check**.

## Restore

1. Open the run in the Actions tab, download the artifact `db-backup-encrypted`
   (it is a zip containing the `.dump.gpg` file) before it expires after 7 days.
2. Decrypt: `gpg --output backup.dump --decrypt backup-....dump.gpg` and enter the
   passphrase when asked.
3. Create a fresh Supabase project and copy its Session pooler connection string.
4. Restore: `pg_restore --no-owner --dbname="<new project connection string>" backup.dump`
   (use a PostgreSQL 17 `pg_restore`). Warnings about objects that already exist
   in Supabase-managed schemas are expected.
5. Point the API's database settings at the new project.
6. Delete the decrypted `backup.dump` afterwards.

## Scheduled runs pause on quiet repositories

GitHub turns off scheduled workflows in a public repository after 60 days with
no repository activity. If the hourly check or the weekly backup stops
appearing under Actions, open the workflow there and choose **Enable workflow**.
