/**
 * Whether a walk is on screen that an account change would erase.
 *
 * A stored sign-in can turn out to be over at any moment: the server answers
 * late, or the app asks again when it returns to the foreground. Signing out
 * erases every route on the phone, and applied in the middle of a walk it used
 * to take that walk with it, without a word. So the news waits until the live
 * screen and its summary are closed. A sign-out the player asks for never
 * comes through here and still acts at once.
 */
let open = 0;
let waiting: (() => void)[] = [];

/** The live screen hands over to the summary by closing first; do not let go in between. */
const HANDOVER_MS = 1_000;

/** Call when a walk's screen opens; call the result when it closes. */
export function holdForWalk(): () => void {
  open += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    open -= 1;
    if (open === 0 && waiting.length > 0) {
      setTimeout(() => { if (open === 0) letGo(); }, HANDOVER_MS);
    }
  };
}

/** Resolves at once when no walk is open, otherwise when the last one closes. */
export function whenNoWalkIsOpen(): Promise<void> {
  if (open === 0 || signingIn > 0) return Promise.resolve();
  return new Promise((resolve) => { waiting.push(resolve); });
}

let signingIn = 0;

/** The player is signing in, and that must not hang on an open walk: until the
 *  returned function is called, nothing waits. */
export function doNotWaitForWalks(): () => void {
  signingIn += 1;
  letGo();
  return () => { signingIn -= 1; };
}

function letGo(): void {
  const done = waiting;
  waiting = [];
  for (const resolve of done) resolve();
}
