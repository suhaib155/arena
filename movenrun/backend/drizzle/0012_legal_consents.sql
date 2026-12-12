-- Proof of consent to the Terms of Use and Privacy Policy. One row per account
-- per document version: when it was accepted, that the player confirmed they
-- are 18 or older, and their separate, optional choice about motion sensors.
-- India's DPDP Act (s.6(10)) puts the burden of showing consent on the app,
-- so the phone's local flag alone is not enough. No IP address, device id or
-- location is stored. Rows are deleted with the account (accountDeletion.ts).
-- A new, empty table: creating it locks nothing that already exists.
CREATE TABLE IF NOT EXISTS "legal_consents" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "public"."users"("id"),
  "document_version" text NOT NULL,
  "age_confirmed" boolean NOT NULL,
  "motion_sensors" boolean DEFAULT false NOT NULL,
  "accepted_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_consents_user_version_uq" ON "legal_consents" ("user_id","document_version");--> statement-breakpoint
ALTER TABLE "legal_consents" ENABLE ROW LEVEL SECURITY;
