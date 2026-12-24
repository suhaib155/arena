/**
 * The one time terms and privacy consent asked after sign-in.
 *
 * The welcome screen already asks every player, guest or not, to agree on
 * this device before anything starts. Once a player has an account, the
 * server keeps its own record of which version they accepted and when, so
 * MovenRun can show what was agreed (DPDP Act 2023, s.6(10)). This module
 * decides when the consent screen appears and builds what it sends.
 *
 * Rules:
 *  - Only signed-in players see it; guests are covered by the welcome screen.
 *  - It shows when the server says this account has not accepted the version
 *    this app carries. New accounts see it once; existing accounts see it at
 *    their next start after the terms change.
 *  - If the server cannot answer (offline, older server, outage), the game is
 *    never blocked. The question is asked again at the next start.
 *  - If the server carries a different version from this app, the app does
 *    not ask, because it would show text the server will not accept.
 *  - Terms, privacy notice and the player's own 18+ confirmation are required.
 *    Motion sensors are a separate optional choice, off unless switched on.
 *
 * Kept free of `react-native` imports so it runs under the plain-Node suite.
 */
import { LEGAL_VERSION } from "./education";

export interface ServerConsentRecord {
  version: string;
  ageConfirmed: boolean;
  motionSensors: boolean;
  acceptedAt: string;
  updatedAt: string;
}

export interface ServerConsentState {
  currentVersion: string;
  accepted: boolean;
  consent: ServerConsentRecord | null;
}

export type ConsentGate = "not_needed" | "show";

export function decideConsentGate(input: {
  signedIn: boolean;
  server: ServerConsentState | null;
  appVersion?: string;
}): ConsentGate {
  const appVersion = input.appVersion ?? LEGAL_VERSION;
  if (!input.signedIn || !input.server) return "not_needed";
  if (input.server.currentVersion !== appVersion) return "not_needed";
  return input.server.accepted ? "not_needed" : "show";
}

export interface ConsentChoices {
  termsAndPrivacy: boolean;
  ageConfirmed: boolean;
  motionSensors: boolean;
}

export const EMPTY_CONSENT_CHOICES: Readonly<ConsentChoices> = Object.freeze({
  termsAndPrivacy: false,
  ageConfirmed: false,
  motionSensors: false,
});

/** Accept stays disabled until every required box is ticked by the player. */
export function canSubmitConsent(choices: ConsentChoices): boolean {
  return choices.termsAndPrivacy === true && choices.ageConfirmed === true;
}

export interface AcceptConsentBody {
  version: string;
  termsAccepted: true;
  privacyAcknowledged: true;
  ageConfirmed: true;
  motionSensors: boolean;
}

/** The request body, or null while a required box is still empty. */
export function consentRequestBody(choices: ConsentChoices, version: string = LEGAL_VERSION): AcceptConsentBody | null {
  if (!canSubmitConsent(choices)) return null;
  return { version, termsAccepted: true, privacyAcknowledged: true, ageConfirmed: true, motionSensors: choices.motionSensors === true };
}

/** Messages for each way the accept request can end. */
export function consentErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code === "conflict") return "These terms have changed. Please update MovenRun from Google Play, then try again.";
  if (code === "unauthenticated") return "Your session ended. Please sign in again.";
  return "Couldn’t save your choice. Check your connection and try again.";
}

/**
 * The short notice shown on the consent screen. Short and on its own screen,
 * because people read and remember a brief standalone notice far better than
 * a link to a long policy (Ebert, Ackermann and Scheppler 2021). The full
 * Terms and Privacy Policy are one tap away.
 */
export const CONSENT_SUMMARY: readonly string[] = Object.freeze([
  "Location: used during a move, and to centre the map on Home and Map. Never in the background.",
  "Fair play: we check saved moves for cheating and keep a flag and a one-way route code. Raw GPS points are not stored.",
  "Your account: your email or wallet address and your verified moves. No ads.",
  "You can delete your account at any time in Account security.",
]);

export const MOTION_SENSOR_EXPLAINER =
  "Optional. Lets MovenRun compare your phone’s step count with the distance of a move, to catch rides passed off as runs. Only a step total for each move is used. You can switch this off at any time in Account security.";

/** The one place the age limit is written for the app's own questions. */
export const MINIMUM_AGE = 18;
export const AGE_CONFIRMATION_LABEL = `I am ${MINIMUM_AGE} or older.`;
export function underAgeNotice(): string {
  return `MovenRun is not available for people under ${MINIMUM_AGE} yet.`;
}

/** The three lines everyone reads before the first move, guest or not. */
export const FIRST_NOTICE: readonly { art: "pin" | "phone" | "shield"; text: string }[] = Object.freeze([
  { art: "pin", text: "Location measures your move and shows your map while the app is open. Never in the background." },
  { art: "phone", text: "As a guest, your moves stay on this phone. If you sign in, saving a move sends its route to MovenRun to check the distance." },
  { art: "shield", text: "No ads. You can delete your account at any time in Account security." },
]);
export const TERMS_CONFIRMATION_LABEL = "I agree to the Terms of Use and have read the Privacy Policy.";
