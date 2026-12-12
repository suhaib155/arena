/**
 * Legal consent records: proof that a signed-in player accepted a version of
 * the Terms of Use and the Privacy Policy, confirmed they are 18 or older, and
 * made a separate choice about motion sensors.
 *
 * Why the server keeps this: under India's DPDP Act 2023, s.6(10), the Data
 * Fiduciary has to be able to show that notice was given and consent was
 * obtained. A flag on the phone cannot show that, and it is lost when the app
 * is reinstalled. One row per account per document version is enough proof
 * and nothing more: no IP address, no device id, no location.
 *
 * Rules:
 *  - the user id always comes from the bearer session, never the body;
 *  - only the current document version can be accepted (an old app sending
 *    an old version is told to update, so nobody "accepts" text they never saw);
 *  - accepting is idempotent: accepting the same version twice keeps the first
 *    acceptance time;
 *  - motion sensors are optional and can be switched off at any time, as
 *    easily as they were switched on (DPDP s.6(4));
 *  - rows are erased with the account (accountDeletion.ts).
 */
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db } from "../../db/client.js";
import { legalConsents } from "../../db/identity.schema.js";

/**
 * The version of the Terms of Use and Privacy Policy the app shows today.
 * Change it only together with the documents (mobile `LEGAL_VERSION` and the
 * website pages). Every signed-in player is asked again after a change.
 */
export const CURRENT_LEGAL_VERSION = "v2-2026-12-12";

export interface LegalConsentRecord {
  documentVersion: string;
  ageConfirmed: boolean;
  motionSensors: boolean;
  acceptedAt: Date;
  updatedAt: Date;
}

export interface LegalConsentStore {
  /** The account's record for one document version, or null. */
  find(userId: string, documentVersion: string): Promise<LegalConsentRecord | null>;
  /** Record acceptance. Keeps the first acceptance time if one exists; updates the motion choice. */
  accept(userId: string, input: { documentVersion: string; motionSensors: boolean }): Promise<LegalConsentRecord>;
  /** Change only the optional motion choice on an existing acceptance. Null if there is none. */
  setMotion(userId: string, documentVersion: string, motionSensors: boolean): Promise<LegalConsentRecord | null>;
}

export const acceptConsentSchema = z
  .object({
    version: z.string().min(1).max(40),
    termsAccepted: z.literal(true),
    privacyAcknowledged: z.literal(true),
    ageConfirmed: z.literal(true),
    motionSensors: z.boolean(),
  })
  .strict();

export const motionConsentSchema = z.object({ motionSensors: z.boolean() }).strict();

/** What the API returns. Dates as ISO strings; no ids. */
export function toPublicConsent(record: LegalConsentRecord | null) {
  return {
    currentVersion: CURRENT_LEGAL_VERSION,
    accepted: record !== null && record.documentVersion === CURRENT_LEGAL_VERSION,
    consent: record
      ? {
          version: record.documentVersion,
          ageConfirmed: record.ageConfirmed,
          motionSensors: record.motionSensors,
          acceptedAt: record.acceptedAt.toISOString(),
          updatedAt: record.updatedAt.toISOString(),
        }
      : null,
  };
}

/** For tests and local development only. Mirrors the unique (user, version) rule. */
export function createInMemoryLegalConsentStore(now: () => Date = () => new Date()): LegalConsentStore & { size(): number; eraseUser(userId: string): number } {
  const rows = new Map<string, LegalConsentRecord & { userId: string }>();
  const key = (userId: string, version: string) => `${userId}\u0000${version}`;
  const view = ({ userId: _userId, ...record }: LegalConsentRecord & { userId: string }): LegalConsentRecord => ({ ...record });
  return {
    async find(userId, documentVersion) {
      const row = rows.get(key(userId, documentVersion));
      return row ? view(row) : null;
    },
    async accept(userId, { documentVersion, motionSensors }) {
      const k = key(userId, documentVersion);
      const existing = rows.get(k);
      const at = now();
      const row = existing
        ? { ...existing, motionSensors, updatedAt: at }
        : { userId, documentVersion, ageConfirmed: true, motionSensors, acceptedAt: at, updatedAt: at };
      rows.set(k, row);
      return view(row);
    },
    async setMotion(userId, documentVersion, motionSensors) {
      const k = key(userId, documentVersion);
      const existing = rows.get(k);
      if (!existing) return null;
      const row = { ...existing, motionSensors, updatedAt: now() };
      rows.set(k, row);
      return view(row);
    },
    size: () => rows.size,
    eraseUser(userId) {
      let count = 0;
      for (const [k, row] of rows) if (row.userId === userId) { rows.delete(k); count++; }
      return count;
    },
  };
}

export function createDrizzleLegalConsentStore(db: Db): LegalConsentStore {
  const columns = {
    documentVersion: legalConsents.documentVersion,
    ageConfirmed: legalConsents.ageConfirmed,
    motionSensors: legalConsents.motionSensors,
    acceptedAt: legalConsents.acceptedAt,
    updatedAt: legalConsents.updatedAt,
  };
  return {
    async find(userId, documentVersion) {
      const [row] = await db
        .select(columns)
        .from(legalConsents)
        .where(and(eq(legalConsents.userId, userId), eq(legalConsents.documentVersion, documentVersion)))
        .limit(1);
      return row ?? null;
    },
    async accept(userId, { documentVersion, motionSensors }) {
      const now = new Date();
      // One statement: the first acceptance time survives a retry or a second
      // device, and two devices accepting at once cannot create two rows.
      const [row] = await db
        .insert(legalConsents)
        .values({ id: randomUUID(), userId, documentVersion, ageConfirmed: true, motionSensors, acceptedAt: now, updatedAt: now })
        .onConflictDoUpdate({
          target: [legalConsents.userId, legalConsents.documentVersion],
          set: { motionSensors, updatedAt: now },
        })
        .returning(columns);
      return row;
    },
    async setMotion(userId, documentVersion, motionSensors) {
      const [row] = await db
        .update(legalConsents)
        .set({ motionSensors, updatedAt: new Date() })
        .where(and(eq(legalConsents.userId, userId), eq(legalConsents.documentVersion, documentVersion)))
        .returning(columns);
      return row ?? null;
    },
  };
}
