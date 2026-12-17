import { useEffect } from "react";
import { AppState } from "react-native";

import { clearAccountMotionChoice, motionEnabledFrom, setAccountMotionChoice } from "@/lib/motionChoice";
import { useAuthStore } from "@/store/useAuthStore";

/**
 * Keep the phone's copy of the account's motion choice current.
 *
 * Mounted on the tab shell. It asks nothing of the player: there is no
 * automatic motion prompt any more. It only reads the choice the player made
 * on the consent screen or in Account security, for the account signed in
 * now, again whenever the app comes back to the foreground (the choice may
 * have changed on another phone). Until the answer arrives, after sign-out and
 * on any account change, the choice is unknown, and unknown counts as off.
 */
export function useAccountMotionChoice(): void {
  const signedIn = useAuthStore((s) => s.status === "signedIn");
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const client = useAuthStore((s) => s.client);

  useEffect(() => {
    clearAccountMotionChoice();
    if (!signedIn || !userId || !client) return;
    let cancelled = false;
    const refresh = () => {
      client.getLegalConsent().then(
        (answer) => {
          const now = useAuthStore.getState();
          if (cancelled || now.status !== "signedIn" || now.user?.id !== userId) return;
          setAccountMotionChoice(userId, motionEnabledFrom(answer));
        },
        () => { /* Unreachable: keep what is known; unknown stays off. */ },
      );
    };
    refresh();
    const subscription = AppState.addEventListener("change", (next) => { if (next === "active") refresh(); });
    return () => {
      cancelled = true;
      subscription.remove();
      clearAccountMotionChoice();
    };
  }, [signedIn, userId, client]);
}
