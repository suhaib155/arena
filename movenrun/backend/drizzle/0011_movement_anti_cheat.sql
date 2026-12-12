-- Anti-cheat results for each movement verification. Both columns are
-- nullable: NULL means the row was stored before these checks existed.
-- "risk_flags" holds short server-side codes (for example "uniform_speed")
-- that lower a run's confidence without refusing it; they are never returned
-- to the app. "route_fingerprint" is a one-way hash of the route's shape with
-- timestamps left out. It holds no coordinates and is kept only so the exact
-- same route uploaded twice, from any account, can be refused. Adding nullable
-- columns and an index does not rewrite or lock existing rows for long.
ALTER TABLE "movement_verifications" ADD COLUMN IF NOT EXISTS "risk_flags" text[];--> statement-breakpoint
ALTER TABLE "movement_verifications" ADD COLUMN IF NOT EXISTS "route_fingerprint" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "movement_verifications_route_fingerprint_idx" ON "movement_verifications" ("route_fingerprint");
