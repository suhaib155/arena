/**
 * The one time terms and privacy consent: when the screen shows, what must be
 * ticked, what is sent, and that the screen, the gate and the choice in
 * Account security stay wired the way the privacy text describes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AGE_CONFIRMATION_LABEL,
  CONSENT_SUMMARY,
  EMPTY_CONSENT_CHOICES,
  canSubmitConsent,
  consentErrorMessage,
  consentRequestBody,
  decideConsentGate,
  type ServerConsentState,
} from "../legalConsent";
import { LEGAL_VERSION } from "../education";

const MOBILE = process.cwd();
const read = (...p: string[]) => readFileSync(join(MOBILE, ...p), "utf8");

const server = (over: Partial<ServerConsentState> = {}): ServerConsentState => ({
  currentVersion: LEGAL_VERSION,
  accepted: false,
  consent: null,
  ...over,
});

test("the app carries the version the server accepts", () => {
  assert.equal(LEGAL_VERSION, "v2-2026-12-12");
});

test("only a signed-in account without an acceptance of this version sees the screen", () => {
  assert.equal(decideConsentGate({ signedIn: true, server: server() }), "show");
  assert.equal(decideConsentGate({ signedIn: false, server: server() }), "not_needed", "guests agree on the welcome screen");
  assert.equal(decideConsentGate({ signedIn: true, server: server({ accepted: true }) }), "not_needed");
});

test("a server that cannot answer never blocks play", () => {
  assert.equal(decideConsentGate({ signedIn: true, server: null }), "not_needed");
});

test("a version mismatch does not ask for text the server will refuse", () => {
  assert.equal(decideConsentGate({ signedIn: true, server: server({ currentVersion: "v3-2027-01-01" }) }), "not_needed");
  assert.equal(decideConsentGate({ signedIn: true, server: server({ currentVersion: "v1-2026-11-02" }) }), "not_needed");
});

test("terms and the player's own 18+ confirmation are both required; motion sensors are not", () => {
  assert.equal(canSubmitConsent(EMPTY_CONSENT_CHOICES), false);
  assert.equal(canSubmitConsent({ termsAndPrivacy: true, ageConfirmed: false, motionSensors: true }), false);
  assert.equal(canSubmitConsent({ termsAndPrivacy: false, ageConfirmed: true, motionSensors: true }), false);
  assert.equal(canSubmitConsent({ termsAndPrivacy: true, ageConfirmed: true, motionSensors: false }), true);
});

test("nothing starts ticked", () => {
  assert.deepEqual({ ...EMPTY_CONSENT_CHOICES }, { termsAndPrivacy: false, ageConfirmed: false, motionSensors: false });
});

test("the request carries the version and the choices, and nothing about who the player is", () => {
  assert.equal(consentRequestBody(EMPTY_CONSENT_CHOICES), null);
  const body = consentRequestBody({ termsAndPrivacy: true, ageConfirmed: true, motionSensors: true });
  assert.deepEqual(body, {
    version: LEGAL_VERSION,
    termsAccepted: true,
    privacyAcknowledged: true,
    ageConfirmed: true,
    motionSensors: true,
  });
});

test("an outdated app is told to update rather than to retry", () => {
  assert.match(consentErrorMessage("conflict") ?? "", /update MovenRun/);
  assert.match(consentErrorMessage("request_failed") ?? "", /try again/);
  assert.equal(consentErrorMessage(null), null);
});

test("the notice is short and names location, fair play data and deletion", () => {
  const words = CONSENT_SUMMARY.join(" ").split(/\s+/).length;
  assert.ok(words <= 70, `keep the notice short (${words} words)`);
  const text = CONSENT_SUMMARY.join(" ");
  assert.match(text, /Never in the background/);
  assert.match(text, /one-way route code/);
  assert.match(text, /delete your account/);
  assert.match(AGE_CONFIRMATION_LABEL, /18 or older/);
});

test("the consent screen has required boxes, an optional motion choice and a way to say no", () => {
  const src = read("app", "consent.tsx");
  assert.match(src, /TERMS_CONFIRMATION_LABEL/);
  assert.match(src, /AGE_CONFIRMATION_LABEL/);
  assert.match(src, /Allow motion sensors \(optional\)/);
  assert.match(src, /disabled=\{!body \|\| !client\}/, "Agree stays off until the required boxes are ticked");
  assert.match(src, /Not now, sign out/, "saying no is always possible");
  assert.match(src, /<LegalLinks \/>/, "the full documents are one tap away");
  assert.match(src, /client\.acceptLegalConsent\(body\)/);
});

test("the root layout asks signed-in players and the screen cannot be swiped away", () => {
  const layout = read("app", "_layout.tsx");
  assert.match(layout, /\n  useLegalConsentGate\(\);\n/);
  assert.match(layout, /<Stack\.Screen name="consent" options=\{\{ gestureEnabled: false \}\} \/>/);
  const gate = read("src", "hooks", "useLegalConsentGate.ts");
  assert.match(gate, /decideConsentGate/);
  assert.match(gate, /status !== "signedIn"/);
  assert.match(gate, /"\/welcome", "\/opening", "\/onboarding", "\/consent", "\/legal"/, "never over first run or itself");
});

test("motion sensors can be switched off in Account security", () => {
  assert.match(read("app", "account", "security.tsx"), /<MotionSensorChoice \/>/);
  assert.match(read("src", "components", "MotionSensorChoice.tsx"), /setMotionSensorConsent\(!enabled\)/);
});

test("the in-app policy describes the fair play data, motion sensors, consent record and rights", () => {
  const legal = read("app", "legal.tsx");
  for (const phrase of [
    "risk flags and a one-way code",
    "Motion sensors are off unless you switch them on",
    "which version of these terms you accepted",
    "Data Protection Board of India",
    "MovenRun is for people 18 or older, with or without an account",
    "Our Grievance Officer is Suhaib Ashraf",
    "We reply within 90 days",
  ]) {
    assert.ok(legal.includes(phrase), `legal.tsx must say: ${phrase}`);
  }
});
