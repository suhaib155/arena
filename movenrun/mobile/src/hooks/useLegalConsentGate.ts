import { useEffect } from "react";
import { usePathname, useRootNavigationState, useRouter } from "expo-router";
import { useAuthStore } from "@/store/useAuthStore";
import { decideConsentGate } from "@/lib/legalConsent";

/**
 * Ask a signed-in player for the one time terms and privacy consent when the
 * server has no acceptance of this app's version on record. Checked once per
 * account per app start. Never blocks the game when the server cannot answer:
 * the question comes back at the next start. See `src/lib/legalConsent.ts`.
 */
const checkedThisStart = new Set<string>();

/** Screens the consent screen must not open over: first run, itself, and a
 *  running walk or mission with its result. It asks on the next screen instead. */
const QUIET_PATHS = ["/welcome", "/opening", "/onboarding", "/consent", "/legal",
  "/move", "/active", "/result"];

export function useLegalConsentGate() {
  const router = useRouter();
  const pathname = usePathname();
  const navState = useRootNavigationState();
  const navigatorReady = Boolean(navState?.key);
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const client = useAuthStore((s) => s.client);

  useEffect(() => {
    if (!navigatorReady || status !== "signedIn" || !userId || !client) return;
    if (QUIET_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    if (checkedThisStart.has(userId)) return;
    checkedThisStart.add(userId);
    let cancelled = false;
    let answered = false;
    client.getLegalConsent().then(
      (server) => {
        answered = true;
        if (cancelled) return;
        const stillSame = useAuthStore.getState();
        if (stillSame.status !== "signedIn" || stillSame.user?.id !== userId) return;
        if (decideConsentGate({ signedIn: true, server }) === "show") router.push("/consent");
      },
      () => { answered = true; /* Unreachable or older server: never block play; ask again next start. */ }
    );
    return () => {
      cancelled = true;
      /* The screen changed before the answer came: ask again on the next one. */
      if (!answered) checkedThisStart.delete(userId);
    };
  }, [navigatorReady, status, userId, client, pathname, router]);
}
