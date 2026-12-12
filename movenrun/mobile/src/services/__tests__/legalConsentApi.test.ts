/**
 * The identity client's consent calls: each is authenticated, goes to the
 * right path and sends only what the server's strict schema allows.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSecureSessionStore } from "../../lib/secureSession";
import { createTestSecureBackend } from "../../lib/secureSession.testBackend";
import { IdentityApiClient } from "../identityApi";

const answer = { currentVersion: "v2-2026-12-12", accepted: true, consent: null };

async function signedInClient() {
  const store = createSecureSessionStore(createTestSecureBackend());
  await store.save({
    accessToken: "access-token-value",
    refreshToken: "refresh-token-value",
    accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  return new IdentityApiClient({ baseUrl: "https://identity.test", store });
}

function recordingFetch(seen: Array<{ url: string; method?: string; auth?: string; body?: unknown }>) {
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    seen.push({
      url: String(input),
      method: init?.method,
      auth: headers.authorization ?? headers.Authorization,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return { ok: true, status: 200, json: async () => answer } as Response;
  }) as typeof fetch;
}

test("consent calls are authenticated and carry only the allowed fields", async () => {
  const seen: Array<{ url: string; method?: string; auth?: string; body?: unknown }> = [];
  recordingFetch(seen);
  const client = await signedInClient();
  assert.deepEqual(await client.getLegalConsent(), answer);
  await client.acceptLegalConsent({
    version: "v2-2026-12-12", termsAccepted: true, privacyAcknowledged: true, ageConfirmed: true, motionSensors: false,
  });
  await client.setMotionSensorConsent(true);
  assert.deepEqual(seen.map((s) => [s.url, s.method ?? "GET"]), [
    ["https://identity.test/identity/legal/consent", "GET"],
    ["https://identity.test/identity/legal/consent", "POST"],
    ["https://identity.test/identity/legal/consent/motion", "POST"],
  ]);
  for (const s of seen) assert.match(s.auth ?? "", /^Bearer /);
  assert.deepEqual(Object.keys(seen[1].body as object).sort(), ["ageConfirmed", "motionSensors", "privacyAcknowledged", "termsAccepted", "version"]);
  assert.deepEqual(seen[2].body, { motionSensors: true });
});
