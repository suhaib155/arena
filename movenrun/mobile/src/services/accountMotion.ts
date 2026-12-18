/**
 * The bridge between the signed-in account and its motion choice.
 *
 * `currentAccountMotionAllowed()` is the one question every motion path asks:
 * the step counter at start and while counting, the summary before it sends a
 * run, and the retry sweep before it resends a queued one. It is true only
 * when someone is signed in and the server said yes for that account.
 */
import { motionAllowedFor } from "@/lib/motionChoice";
import { useAuthStore } from "@/store/useAuthStore";

export function currentAccountMotionAllowed(): boolean {
  const state = useAuthStore.getState();
  return state.status === "signedIn" && motionAllowedFor(state.user?.id ?? null);
}
