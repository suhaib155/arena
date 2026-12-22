import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import type { WalkDraft } from "@/lib/walkDraft";
import { discardWalkDraft, loadWalkDraft } from "@/services/walkDraftStore";
import { captureVerificationScope, isVerificationScopeCurrent, type VerificationScope } from "@/services/verificationPrivacy";
import { setLastSession } from "@/services/moveSession";
import { useAuthStore } from "@/store/useAuthStore";
import { useGameStore } from "@/store/useGameStore";

/**
 * The walk the app was closed on, if there is one for this player.
 *
 * Looked up when the screen gains focus, never on a timer and never from the
 * live session screen, so it cannot appear over a walk that is running.
 */
export function useUnfinishedWalk() {
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const restoreSettled = useAuthStore((s) => s.lastRestore !== null);
  /* Saved progress must be loaded first: it says whether this walk is in it. */
  const hydrated = useGameStore((s) => s._hydrated);
  const [walk, setWalk] = useState<WalkDraft | null>(null);
  const scope = useRef<VerificationScope | null>(null);

  useFocusEffect(useCallback(() => {
    if (!hydrated) return;
    let current = true;
    const look = () => {
      const asked = captureVerificationScope(null);
      void loadWalkDraft({ status, userId, restoreSettled }, {
        isSaved: (id) => useGameStore.getState().movementXp.some((entry) => entry.clientSessionId === id),
      }).then((found) => {
        if (!current) return;
        scope.current = asked;
        setWalk(isVerificationScopeCurrent(asked) ? found : null);
      });
    };
    look();
    const sub = AppState.addEventListener("change", (next) => { if (next === "active") look(); });
    return () => { current = false; sub.remove(); };
  }, [status, userId, restoreSettled, hydrated]));

  /* A sign-out or sign-in empties the card at once; the lookup above follows. */
  useEffect(() => { setWalk(null); }, [status, userId]);

  /** Hand the walk to the summary. False when it may no longer be shown. */
  const open = useCallback((): boolean => {
    const held = walk;
    setWalk(null);
    if (!held || !scope.current || !isVerificationScopeCurrent(scope.current)) return false;
    setLastSession(held.session);
    return true;
  }, [walk]);

  const discard = useCallback(() => {
    if (walk) void discardWalkDraft(walk.session.clientSessionId);
    setWalk(null);
  }, [walk]);

  return { walk, open, discard };
}
