/**
 * The building blocks of admin sign-in and the audit log: authenticator codes
 * (RFC 6238 test vectors), the sealed-secret box, the audit hash chain and
 * the role table.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { base32Decode, base32Encode, generateTotpSecret, otpauthUri, totpCode, totpStep, verifyTotp } from "./totp.js";
import { createSecretBox, parseSecretBoxKey } from "./secretBox.js";
import { AUDIT_GENESIS_HASH, auditEntryHash, cleanAuditMetadata, verifyAuditChain, type StoredAuditEntry } from "./auditChain.js";
import { ADMIN_ROLES, PERMISSIONS, STEP_UP_PERMISSIONS, can, canActOnPlayer, canManageMember, maskEmail, permissionsFor, type AdminPermission } from "./permissions.js";

const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

test("authenticator codes match the RFC 6238 SHA-1 vectors (last 6 digits)", () => {
  const vectors: [number, string][] = [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"]];
  for (const [seconds, expected] of vectors) assert.equal(totpCode(RFC_SECRET, totpStep(seconds * 1000)), expected, `t=${seconds}`);
});

test("base32 round trips and secrets are 160 bits", () => {
  const bytes = randomBytes(20);
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes);
  assert.equal(base32Decode(generateTotpSecret()).length, 20);
  assert.match(otpauthUri(RFC_SECRET, "abc"), /^otpauth:\/\/totp\/.*secret=.*issuer=MovenRun/);
});

test("a code is accepted once, one step either side, and never replayed", () => {
  const now = 1_800_000_000_000;
  const step = totpStep(now);
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step), now, null), step);
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), now, null), step - 1);
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 1), now, null), step + 1);
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 2), now, null), null, "too old");
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step), now, step), null, "same step again is a replay");
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), now, step), null, "an earlier step after a later one");
  assert.equal(verifyTotp(RFC_SECRET, "12345", now, null), null);
  assert.equal(verifyTotp(RFC_SECRET, "abcdef", now, null), null);
});

test("sealed secrets open only with the same key and the same account", () => {
  assert.equal(parseSecretBoxKey(undefined), null);
  assert.equal(parseSecretBoxKey("too-short"), null);
  const key = randomBytes(32);
  const box = createSecretBox(key);
  const sealed = box.seal("SECRET", "user-a");
  assert.ok(!sealed.includes("SECRET"));
  assert.equal(box.open(sealed, "user-a"), "SECRET");
  assert.throws(() => box.open(sealed, "user-b"), "bound to its account");
  assert.throws(() => createSecretBox(randomBytes(32)).open(sealed, "user-a"), "other key");
  const parts = sealed.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => box.open(parts.join("."), "user-a"), "tampered");
  const [v, iv, tag, body] = sealed.split(".");
  const shortTag = Buffer.from(tag, "base64url").subarray(0, 4).toString("base64url");
  assert.throws(() => box.open([v, iv, shortTag, body].join("."), "user-a"), "a cut-down tag is refused");
  assert.deepEqual(parseSecretBoxKey(key.toString("base64")), key);
});

function chain(n: number): StoredAuditEntry[] {
  const out: StoredAuditEntry[] = [];
  let prev = AUDIT_GENESIS_HASH;
  for (let seq = 1; seq <= n; seq += 1) {
    const content = { seq, at: new Date(seq * 1000).toISOString(), actorUserId: "a", actorRole: "owner", action: "x", targetType: null, targetId: null, reason: null, outcome: "ok", metadata: { n: seq } };
    const entryHash = auditEntryHash(prev, content);
    out.push({ ...content, prevHash: prev, entryHash });
    prev = entryHash;
  }
  return out;
}

test("the audit chain shows any edited, removed or reordered entry", () => {
  assert.equal(verifyAuditChain(chain(5)), null);
  const edited = chain(5);
  edited[2] = { ...edited[2], reason: "changed later" };
  assert.equal(verifyAuditChain(edited), 3);
  const removed = chain(5);
  removed.splice(1, 1);
  assert.equal(verifyAuditChain(removed), 3, "the first entry after the gap");
  const short = chain(5);
  short[1] = { ...short[1], entryHash: short[1].entryHash.replace(/^./, (c) => (c === "0" ? "1" : "0")) };
  assert.equal(verifyAuditChain(short), 2);
});

test("audit details keep plain facts and drop anything secret", () => {
  const cleaned = cleanAuditMetadata({ days: 3, accessToken: "x", totpSecret: "y", password: "z", note: "a".repeat(500), nested: { a: 1 } });
  assert.deepEqual(Object.keys(cleaned ?? {}).sort(), ["days", "note"]);
  assert.equal((cleaned?.note as string).length, 200);
});

test("each role holds everything below it and nothing above", () => {
  for (let i = 1; i < ADMIN_ROLES.length; i += 1) {
    const lower = new Set(permissionsFor(ADMIN_ROLES[i - 1]));
    const higher = new Set(permissionsFor(ADMIN_ROLES[i]));
    for (const p of lower) assert.ok(higher.has(p), `${ADMIN_ROLES[i]} has ${p}`);
    assert.ok(higher.size > lower.size);
  }
  const ownerOnly: AdminPermission[] = ["users.delete", "members.manage", "capacity.write"];
  for (const p of ownerOnly) {
    for (const role of ["viewer", "moderator", "admin"] as const) assert.equal(can(role, p), false, `${role} must not have ${p}`);
    assert.equal(can("owner", p), true);
    assert.ok(STEP_UP_PERMISSIONS.has(p), `${p} needs a fresh code`);
  }
  assert.equal(can("viewer", "users.read_contact"), false);
  assert.ok(Object.keys(PERMISSIONS).length > 10);
});

test("nobody acts on themselves, and only an owner acts on another admin", () => {
  assert.equal(canActOnPlayer({ userId: "a", role: "owner" }, { userId: "a", role: "owner" }), false);
  assert.equal(canActOnPlayer({ userId: "a", role: "admin" }, { userId: "b", role: null }), true);
  assert.equal(canActOnPlayer({ userId: "a", role: "admin" }, { userId: "b", role: "viewer" }), false);
  assert.equal(canActOnPlayer({ userId: "a", role: "owner" }, { userId: "b", role: "admin" }), true);
  assert.equal(canManageMember("a", "a"), false);
  assert.equal(maskEmail("sam@example.com"), "s***@example.com");
  assert.equal(maskEmail(null), null);
});
