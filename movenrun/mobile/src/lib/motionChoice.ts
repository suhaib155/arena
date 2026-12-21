/**
 * The account's motion sensor choice, as the phone currently knows it.
 *
 * The choice lives on the server (the consent record). This module only holds
 * the last answer for the account signed in now, so the step counter and the
 * upload path can ask "may I use the step count?" synchronously.
 *
 * Unknown means off. Nothing here is true until the server has said, for this
 * exact account, that motion sensors are on: not before the answer arrives,
 * not after sign-out, not for a different account, and not after the player
 * switches it off. Withdrawal is announced to listeners so a running session
 * stops counting at once.
 *
 * Kept free of `react-native` imports so it runs under the plain-Node suite.
 */
export interface ServerMotionAnswer {
  currentVersion: string;
  accepted: boolean;
  consent: { version: string; motionSensors: boolean } | null;
}

let current: { userId: string; enabled: boolean } | null = null;
// A new opt-in cannot restore an old in-flight count after withdrawal.
let withdrawalVersion = 0;
export function motionWithdrawalVersion(): number { return withdrawalVersion; }
const withdrawn = new Set<() => void>();

/** Reads a consent answer: on only when the current terms are accepted and
 *  the record for that version has motion switched on. */
export function motionEnabledFrom(answer: ServerMotionAnswer | null | undefined): boolean {
  if (!answer || !answer.accepted || !answer.consent) return false;
  return answer.consent.version === answer.currentVersion && answer.consent.motionSensors === true;
}

/**
 * Record what the server said for `userId`, or forget everything with null.
 * Switching off, signing out or changing account tells every listener.
 */
export function setAccountMotionChoice(userId: string | null, enabled: boolean): void {
  const before = current;
  current = userId === null ? null : { userId, enabled };
  const wasOn = before?.enabled === true;
  const stillOnForSame = wasOn && current !== null && current.enabled && current.userId === before!.userId;
  if (wasOn && !stillOnForSame) {
    withdrawalVersion += 1;
    for (const listener of [...withdrawn]) listener();
  }
}

/** Forget the choice (sign-out, account change). Same as switching off. */
export function clearAccountMotionChoice(): void {
  setAccountMotionChoice(null, false);
}

/** True only when the server said yes for exactly this account. */
export function motionAllowedFor(userId: string | null | undefined): boolean {
  return userId != null && current !== null && current.userId === userId && current.enabled;
}

/** Called once each time a yes stops being a yes. Returns an unsubscribe. */
export function onMotionWithdrawn(listener: () => void): () => void {
  withdrawn.add(listener);
  return () => { withdrawn.delete(listener); };
}

/** Test helper. */
export function resetMotionChoiceForTests(): void {
  current = null;
  withdrawn.clear();
}
