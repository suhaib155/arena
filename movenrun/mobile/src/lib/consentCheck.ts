/**
 * When to ask the server for this account's consent state.
 *
 * The old gate marked an account as "checked" before the answer arrived, and
 * threw the answer away if the screen changed while it was on its way. One
 * route change during the request, or one failed request, meant no consent
 * question until the next app start, while the account kept syncing.
 *
 * Here an account is settled only once an answer has actually been acted on.
 * A failed or unusable answer allows another try after `retryAfterMs`, on the
 * next screen change or return to the foreground. Only one request per
 * account is ever in flight. Kept free of `react-native` imports.
 */
export type ConsentCheckOutcome =
  /** The answer was acted on: the question was shown, or none was needed. */
  | "settled"
  /** The question is needed but cannot open over this screen. Ask again on the next screen. */
  | "deferred"
  /** No usable answer (offline, server error, account changed). Try again later. */
  | "failed";

export interface ConsentCheckTracker {
  shouldStart(userId: string): boolean;
  started(userId: string): void;
  finished(userId: string, outcome: ConsentCheckOutcome): void;
  /** Forget an account, for sign-out. */
  forget(userId: string): void;
}

export const CONSENT_RETRY_AFTER_MS = 30_000;

export function createConsentCheckTracker(opts: { now?: () => number; retryAfterMs?: number } = {}): ConsentCheckTracker {
  const now = opts.now ?? Date.now;
  const retryAfterMs = opts.retryAfterMs ?? CONSENT_RETRY_AFTER_MS;
  const settled = new Set<string>();
  const inFlight = new Set<string>();
  const failedAt = new Map<string, number>();
  return {
    shouldStart(userId) {
      if (settled.has(userId) || inFlight.has(userId)) return false;
      const failed = failedAt.get(userId);
      return failed === undefined || now() - failed >= retryAfterMs;
    },
    started(userId) {
      inFlight.add(userId);
    },
    finished(userId, outcome) {
      inFlight.delete(userId);
      if (outcome === "settled") { settled.add(userId); failedAt.delete(userId); }
      else if (outcome === "failed") failedAt.set(userId, now());
      else failedAt.delete(userId);
    },
    forget(userId) {
      settled.delete(userId);
      inFlight.delete(userId);
      failedAt.delete(userId);
    },
  };
}
