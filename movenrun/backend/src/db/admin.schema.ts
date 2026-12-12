/**
 * Admin panel tables (migration 0013_admin_access.sql). See src/admin/.
 *
 * All have row level security on and no policies: only the API, as the
 * tables' owner, reads or writes them. Imports only drizzle, like the other
 * schema modules.
 */
import { pgTable, text, integer, bigint, boolean, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { users } from "./identity.schema.js";
import { movementVerifications } from "./movement.schema.js";

export const adminMembers = pgTable("admin_members", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  totpSecretSealed: text("totp_secret_sealed"),
  totpEnabledAt: timestamp("totp_enabled_at"),
  totpLastStep: bigint("totp_last_step", { mode: "number" }),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  addedBy: text("added_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  disabledAt: timestamp("disabled_at"),
});

export const adminRecoveryCodes = pgTable("admin_recovery_codes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => adminMembers.userId, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  usedAt: timestamp("used_at"),
}, (t) => ({
  hashUq: uniqueIndex("admin_recovery_codes_hash_uq").on(t.codeHash),
  userIdx: index("admin_recovery_codes_user_idx").on(t.userId),
}));

export const adminSessions = pgTable("admin_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => adminMembers.userId, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  state: text("state").$type<"pending" | "active">().notNull(),
  playerSecurityVersion: integer("player_security_version").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
  stepUpAt: timestamp("step_up_at"),
  revokedAt: timestamp("revoked_at"),
}, (t) => ({
  tokenUq: uniqueIndex("admin_sessions_token_hash_uq").on(t.tokenHash),
  userIdx: index("admin_sessions_user_idx").on(t.userId),
}));

export const adminAuditLog = pgTable("admin_audit_log", {
  seq: bigint("seq", { mode: "number" }).primaryKey(),
  occurredAt: text("occurred_at").notNull(),
  actorUserId: text("actor_user_id"),
  actorRole: text("actor_role"),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  reason: text("reason"),
  outcome: text("outcome").notNull(),
  metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null> | null>(),
  prevHash: text("prev_hash").notNull(),
  entryHash: text("entry_hash").notNull(),
}, (t) => ({
  hashUq: uniqueIndex("admin_audit_log_entry_hash_uq").on(t.entryHash),
  targetIdx: index("admin_audit_log_target_idx").on(t.targetId),
  actorIdx: index("admin_audit_log_actor_idx").on(t.actorUserId),
}));

export const userModeration = pgTable("user_moderation", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  state: text("state").$type<"suspended" | "banned">().notNull(),
  reason: text("reason").notNull(),
  until: timestamp("until"),
  setBy: text("set_by").notNull(),
  setAt: timestamp("set_at").defaultNow().notNull(),
});

export const runReviews = pgTable("run_reviews", {
  verificationId: text("verification_id").primaryKey().references(() => movementVerifications.id, { onDelete: "cascade" }),
  decision: text("decision").$type<"approved" | "voided">().notNull(),
  reason: text("reason").notNull(),
  previousStatus: text("previous_status").notNull(),
  reviewedBy: text("reviewed_by").notNull(),
  reviewedAt: timestamp("reviewed_at").defaultNow().notNull(),
});

export const adminFlags = pgTable("admin_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
