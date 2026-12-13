/**
 * Tamper evidence for the admin audit log.
 *
 * The database already refuses UPDATE, DELETE and TRUNCATE on the log
 * (migration 0013 triggers). On top of that each entry stores the SHA-256 of
 * the previous entry's hash plus its own content, so an edit made by someone
 * with enough database rights to drop the triggers still shows up: every
 * later hash stops matching. `verifyAuditChain` walks the chain.
 */
import { createHash } from "node:crypto";

export interface AuditEntryContent {
  seq: number;
  at: string;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  reason: string | null;
  outcome: string;
  metadata: Record<string, string | number | boolean | null> | null;
}

export const AUDIT_GENESIS_HASH = "0".repeat(64);

/** Keys sorted, so the same content always hashes the same. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

export function auditEntryHash(prevHash: string, content: AuditEntryContent): string {
  return createHash("sha256").update(prevHash).update("\n").update(canonical(content)).digest("hex");
}

export interface StoredAuditEntry extends AuditEntryContent {
  prevHash: string;
  entryHash: string;
}

/** Null when intact, otherwise the sequence number of the first entry that does not match. */
export function verifyAuditChain(entries: StoredAuditEntry[]): number | null {
  let prev = AUDIT_GENESIS_HASH;
  for (const e of entries) {
    const { prevHash, entryHash, ...content } = e;
    if (prevHash !== prev || auditEntryHash(prev, content) !== entryHash) return e.seq;
    prev = entryHash;
  }
  return null;
}

/**
 * Metadata goes into the log as plain scalars only, with short values, so no
 * token, document or free-text dump can be stored there by mistake.
 */
export function cleanAuditMetadata(input: Record<string, unknown> | undefined): Record<string, string | number | boolean | null> | null {
  if (!input) return null;
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input).slice(0, 20)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key)) continue;
    if (/token|secret|password|totp|otp|recovery/i.test(key)) continue;
    if (value === null || typeof value === "boolean") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string") out[key] = value.slice(0, 200);
  }
  return Object.keys(out).length ? out : null;
}
