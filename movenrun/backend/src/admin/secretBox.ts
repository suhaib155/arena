/**
 * Encryption at rest for admin two-step secrets.
 *
 * A stolen database copy must not be enough to produce admin codes, so each
 * TOTP secret is sealed with AES-256-GCM under ADMIN_TOTP_KEY, a 32-byte key
 * that lives only in the API's environment (never in the database, the app or
 * the website). The stored form is "v1.<iv>.<tag>.<ciphertext>" in base64url.
 * The member's user id is bound in as associated data, so a sealed secret
 * copied onto another admin's row does not open.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface SecretBox {
  seal(plain: string, boundTo: string): string;
  open(sealed: string, boundTo: string): string;
}

/** Parse ADMIN_TOTP_KEY (base64 or base64url of exactly 32 bytes). Null when unset or malformed. */
export function parseSecretBoxKey(raw: string | undefined): Buffer | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9+/_-]{43,44}={0,1}$/.test(trimmed)) return null;
  const key = Buffer.from(trimmed.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return key.length === 32 ? key : null;
}

export function createSecretBox(key: Buffer): SecretBox {
  if (key.length !== 32) throw new Error("secret box key must be 32 bytes");
  return {
    seal(plain, boundTo) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
      cipher.setAAD(Buffer.from(boundTo, "utf8"));
      const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      return ["v1", iv.toString("base64url"), tag.toString("base64url"), body.toString("base64url")].join(".");
    },
    open(sealed, boundTo) {
      const parts = sealed.split(".");
      if (parts.length !== 4 || parts[0] !== "v1") throw new Error("unreadable sealed secret");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parts[1]!, "base64url"), { authTagLength: 16 });
      decipher.setAAD(Buffer.from(boundTo, "utf8"));
      decipher.setAuthTag(Buffer.from(parts[2]!, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(parts[3]!, "base64url")), decipher.final()]).toString("utf8");
    },
  };
}
