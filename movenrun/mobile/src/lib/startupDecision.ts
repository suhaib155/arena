/**
 * Startup bootstrap — the single authoritative "where does the app open?"
 * decision.
 *
 * Startup used to be spread across three independent things: the game store's
 * hydration flag, a redirect effect that only knew about two booleans, and an
 * auth store that had never been asked whether a session existed. This module
 * folds all of it into one pure function so the whole startup matrix (cold
 * start, returning local user, returning signed-in user, rejected session,
 * backend down, backend absent) is decidable in a unit test.
 *
 * It performs no I/O and holds no secrets — the caller supplies already-known
 * facts and gets back a route plus a stable public error code.
 */
import type { AuthStatus } from "./authLifecycle";
import type { FirstRunState } from "./firstRun";

export type BootstrapStatus =
  | "hydrating"
  | "restoring-session"
  | "ready"
  | "recoverable-error";

/** Where startup sends the user. Mapped to concrete routes by the layout. */
export type StartupRoute =
  /** Keep the branded splash up — we are still deciding. */
  | "splash"
  /** Account choice (email or local beta). */
  | "account"
  /** The canonical three-step intro. */
  | "intro"
  /** The normal app. */
  | "app"
  /** Recoverable service failure with a stored session — retry, don't sign out. */
  | "service-error";

export interface StartupInput {
  /** Persisted gameplay state has finished loading from AsyncStorage. */
  hydrated: boolean;
  authStatus: AuthStatus;
  /** The restore attempt has finished (whatever its outcome). Distinguishes
   *  "not determined yet" from "tried and could not reach the service" — both
   *  of which leave `authStatus` at `unknown`. */
  restoreResolved: boolean;
  /** Stable public code from a recoverable restore failure, else null. */
  restoreErrorCode: string | null;
  firstRun: FirstRunState;
  /** `EXPO_PUBLIC_API_URL` is configured in this build. */
  backendConfigured: boolean;
  /** The user explicitly chose to continue without the account service after a
   *  recoverable failure. Transient (never persisted) and never set by the app
   *  on the user's behalf — stored credentials remain untouched either way. */
  serviceErrorAcknowledged: boolean;
}

/**
 * How long an established player waits for the account service before the app
 * opens anyway. The free server sleeps when idle and can take a minute to
 * answer; the map, GPS and the saved game need none of it.
 */
export const RESTORE_WAIT_MS = 4_000;

export interface StartupDecision {
  status: BootstrapStatus;
  route: StartupRoute;
  /** Stable public code, never a raw error message. Null unless recoverable. */
  errorCode: string | null;
}

/** Route implied purely by how far the user got through first run. */
function routeForStage(firstRun: FirstRunState): StartupRoute {
  switch (firstRun.stage) {
    case "ready":
      return "app";
    case "intro":
      return "intro";
    case "account":
      return "account";
  }
}

/**
 * Decide the startup destination. Total and deterministic for every input.
 *
 * Order matters:
 *  1. Nothing renders before persisted state exists (no signed-out flash, no
 *     flash of empty gameplay data).
 *  2. Nothing renders while a stored session is still being restored, for a few
 *     seconds at most once the player is past first run.
 *  3. A restore that failed *transiently* only blocks a user who actually had
 *     a session (`mode: "signed_in"`); everyone else continues into the local
 *     experience rather than being held hostage by an unreachable backend.
 *  4. Otherwise first-run stage decides, which is what makes a returning user
 *     — signed in or local beta — land straight on Home.
 */
export function decideStartup(input: StartupInput): StartupDecision {
  if (!input.hydrated) {
    return { status: "hydrating", route: "splash", errorCode: null };
  }

  /* The wait is over for an established player: open the app and let the
     restore finish behind it. Never during first run, where the account
     decides which screen comes next. */
  const openAnyway = input.serviceErrorAcknowledged && input.firstRun.stage === "ready";

  if (input.authStatus === "restoring" && !openAnyway) {
    return { status: "restoring-session", route: "splash", errorCode: null };
  }

  // `unknown` before the attempt finishes means we are still deciding; the
  // same `unknown` AFTER it finishes means the service could not be reached,
  // which is a resolved (retryable) state, not an endless splash.
  if (input.authStatus === "unknown" && !input.restoreResolved && !openAnyway) {
    return { status: "restoring-session", route: "splash", errorCode: null };
  }

  if (
    input.restoreErrorCode !== null &&
    input.backendConfigured &&
    input.firstRun.mode === "signed_in" &&
    !input.serviceErrorAcknowledged
  ) {
    // A session is stored and may still be valid — surface a retryable state
    // instead of silently demoting the user to signed-out.
    return { status: "recoverable-error", route: "service-error", errorCode: input.restoreErrorCode };
  }

  return { status: "ready", route: routeForStage(input.firstRun), errorCode: null };
}

/** Whether the splash should stay on screen for this decision. */
export function isDecidingStartup(decision: StartupDecision): boolean {
  return decision.route === "splash";
}
