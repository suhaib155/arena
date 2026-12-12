import { useEffect } from "react";

import { askMotionAccessOnce } from "@/services/stepCounter";
import { useAuthStore } from "@/store/useAuthStore";

/**
 * Ask for motion access once, the first time a signed-in player reaches the
 * main app after signing up or signing in. Mounted on the tab shell, so it
 * never runs during account choice or the intro, and never for a local beta
 * player. The decision of whether to ask lives in `lib/stepCount.ts`.
 */
export function useMotionAccessOnce(): void {
  const signedIn = useAuthStore((state) => state.status === "signedIn");
  useEffect(() => {
    void askMotionAccessOnce(signedIn);
  }, [signedIn]);
}
