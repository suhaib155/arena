-- Admin panel: members and roles, two-step sign-in, short admin sessions, an
-- append-only audit log, player suspensions and bans, anti-cheat run reviews
-- and server-side kill switches.
--
-- Every table here has row level security ON and NO policies, like every
-- other MovenRun table (0006). The API connects as the tables' owner and is
-- the only thing that reads or writes them; Supabase's public REST roles
-- ("anon", "authenticated") see nothing and are also refused outright below.
-- The admin panel in the browser never talks to the database: it only calls
-- the API, which checks the admin's role on every request.
--
-- New tables only, plus one seeded row: nothing that exists is rewritten or
-- locked for long. Members, sessions, recovery codes, moderation and reviews
-- go away with the player's account (ON DELETE CASCADE), so account deletion
-- (accountDeletion.ts) keeps working. The audit log has no foreign key: it is
-- the record of what admins did and cannot be edited or deleted.

CREATE TABLE IF NOT EXISTS "admin_members" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "role" text NOT NULL CHECK ("role" IN ('viewer', 'moderator', 'admin', 'owner')),
  -- AES-256-GCM sealed TOTP secret (key ADMIN_TOTP_KEY lives only in the API environment).
  "totp_secret_sealed" text,
  "totp_enabled_at" timestamp,
  -- Last 30-second step a code was accepted for: a code is never accepted twice.
  "totp_last_step" bigint,
  "failed_attempts" integer DEFAULT 0 NOT NULL,
  "locked_until" timestamp,
  "added_by" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  "disabled_at" timestamp
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_recovery_codes" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "public"."admin_members"("user_id") ON DELETE CASCADE,
  -- Keyed hash only; the code itself is shown once and never stored.
  "code_hash" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "used_at" timestamp
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "admin_recovery_codes_hash_uq" ON "admin_recovery_codes" ("code_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_recovery_codes_user_idx" ON "admin_recovery_codes" ("user_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "public"."admin_members"("user_id") ON DELETE CASCADE,
  -- Keyed hash of the bearer token; the token itself is never stored.
  "token_hash" text NOT NULL,
  -- "pending" until the authenticator code is checked, then "active".
  "state" text NOT NULL CHECK ("state" IN ('pending', 'active')),
  -- The player account's security version at sign-in; a bump (ban, sign out
  -- everywhere) ends the admin session too.
  "player_security_version" integer NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp NOT NULL,
  "last_seen_at" timestamp DEFAULT now() NOT NULL,
  "step_up_at" timestamp,
  "revoked_at" timestamp
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "admin_sessions_token_hash_uq" ON "admin_sessions" ("token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_sessions_user_idx" ON "admin_sessions" ("user_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_audit_log" (
  -- Assigned by the API under a lock, so the hash chain has no gaps.
  "seq" bigint PRIMARY KEY NOT NULL,
  -- ISO time as text, exactly as hashed.
  "occurred_at" text NOT NULL,
  "actor_user_id" text,
  "actor_role" text,
  "action" text NOT NULL,
  "target_type" text,
  "target_id" text,
  "reason" text,
  "outcome" text NOT NULL,
  "metadata" jsonb,
  "prev_hash" text NOT NULL,
  "entry_hash" text NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "admin_audit_log_entry_hash_uq" ON "admin_audit_log" ("entry_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_audit_log_target_idx" ON "admin_audit_log" ("target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_audit_log_actor_idx" ON "admin_audit_log" ("actor_user_id");--> statement-breakpoint
-- Append only: the database itself refuses to change or remove audit entries.
CREATE OR REPLACE FUNCTION "admin_audit_log_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log is append-only';
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "admin_audit_log_no_update_delete" ON "admin_audit_log";--> statement-breakpoint
CREATE TRIGGER "admin_audit_log_no_update_delete" BEFORE UPDATE OR DELETE ON "admin_audit_log"
  FOR EACH ROW EXECUTE FUNCTION "admin_audit_log_append_only"();--> statement-breakpoint
DROP TRIGGER IF EXISTS "admin_audit_log_no_truncate" ON "admin_audit_log";--> statement-breakpoint
CREATE TRIGGER "admin_audit_log_no_truncate" BEFORE TRUNCATE ON "admin_audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "admin_audit_log_append_only"();--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_moderation" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "state" text NOT NULL CHECK ("state" IN ('suspended', 'banned')),
  "reason" text NOT NULL,
  -- End of a suspension; NULL for a ban.
  "until" timestamp,
  "set_by" text NOT NULL,
  "set_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "run_reviews" (
  "verification_id" text PRIMARY KEY NOT NULL REFERENCES "public"."movement_verifications"("id") ON DELETE CASCADE,
  "decision" text NOT NULL CHECK ("decision" IN ('approved', 'voided')),
  "reason" text NOT NULL,
  "previous_status" text NOT NULL,
  "reviewed_by" text NOT NULL,
  "reviewed_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_flags" (
  "key" text PRIMARY KEY NOT NULL CHECK ("key" IN ('movement_uploads_paused')),
  "enabled" boolean DEFAULT false NOT NULL,
  "updated_by" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
INSERT INTO "admin_flags" ("key", "enabled") VALUES ('movement_uploads_paused', false) ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
ALTER TABLE "admin_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_recovery_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_moderation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "run_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_flags" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- On Supabase, also take away every grant from the public API roles. On a plain
-- PostgreSQL server these roles do not exist and this does nothing.
DO $$
DECLARE r text; t text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      FOREACH t IN ARRAY ARRAY['admin_members', 'admin_recovery_codes', 'admin_sessions', 'admin_audit_log', 'user_moderation', 'run_reviews', 'admin_flags'] LOOP
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t, r);
      END LOOP;
    END IF;
  END LOOP;
END $$;
