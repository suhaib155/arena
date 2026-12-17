import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { usePathname, useRootNavigationState, useRouter } from "expo-router";
import { useAuthStore } from "@/store/useAuthStore";
import { decideConsentGate } from "@/lib/legalConsent";
import { createConsentCheckTracker } from "@/lib/consentCheck";

/**
 * Ask a signed-in player for the one time terms and privacy consent when the
 * server has no acceptance of this app's version on record. Never blocks the
 * game when the server cannot answer, but no longer gives up until the next
 * app start either: a failed check is tried again (at most every 30 seconds)
 * on the next screen change or return to the foreground, and an answer that
 * arrives while the player is on a screen the question must not cover is
 * acted on at the next screen. See `src/lib/consentCheck.ts`.
 */
const tracker = createConsentCheckTracker();

/** Screens the consent screen must not open over: first run and itself. */
const QUIET_PATHS = ["/welcome", "/opening", "/onboarding", "/consent", "/legal"];
const isQuiet = (path: string) => QUIET_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

export function useLegalConsentGate() {
  const router = useRouter();
  const pathname = usePathname();
  const navState = useRootNavigationState();
  const navigatorReady = Boolean(navState?.key);
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const client = useAuthStore((s) => s.client);
  /* Read when the answer arrives, not when the request started: the player
     may have moved on in between, and the answer must still be acted on. */
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const check = useCallback(() => {
    if (!navigatorReady || status !== "signedIn" || !userId || !client) return;
    if (isQuiet(pathRef.current)) return;
    if (!tracker.shouldStart(userId)) return;
    tracker.started(userId);
    client.getLegalConsent().then(
      (server) => {
        const now = useAuthStore.getState();
        if (now.status !== "signedIn" || now.user?.id !== userId) { tracker.finished(userId, "failed"); return; }
        if (decideConsentGate({ signedIn: true, server }) !== "show") { tracker.finished(userId, "settled"); return; }
        if (isQuiet(pathRef.current)) { tracker.finished(userId, "deferred"); return; }
        router.push("/consent");
        tracker.finished(userId, "settled");
      },
      () => { tracker.finished(userId, "failed"); },
    );
  }, [navigatorReady, status, userId, client, router]);

  useEffect(() => { check(); }, [check, pathname]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => { if (next === "active") check(); });
    return () => subscription.remove();
  }, [check]);

  /* A sign-out forgets the account, so signing back in asks again. */
  const lastUser = useRef<string | null>(null);
  useEffect(() => {
    const active = status === "signedIn" ? userId : null;
    if (lastUser.current && lastUser.current !== active) tracker.forget(lastUser.current);
    lastUser.current = active;
  }, [status, userId]);
}
