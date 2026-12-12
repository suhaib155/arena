/**
 * The phone's step counter, read during a movement session.
 *
 * The only file in the app that imports `expo-sensors` (a first-run guard
 * pins that). It uses the pedometer alone: no accelerometer, gyroscope or
 * magnetometer stream, and nothing runs outside a session the player started.
 *
 * Android asks for "physical activity" access and iOS for "motion & fitness"
 * access. The app asks once, right after the first sign-up or sign-in (see
 * `askMotionAccessOnce`), never during account choice or the intro.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Pedometer } from "expo-sensors";

import {
  MOTION_ASK_RECORD,
  MOTION_ASK_STORAGE_KEY,
  readMotionAsked,
  sessionSteps,
  shouldAskMotion,
  type MotionPermission,
} from "@/lib/stepCount";

async function stepSensorAvailable(): Promise<boolean> {
  try {
    return await Pedometer.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function getMotionPermission(): Promise<MotionPermission> {
  try {
    const res = await Pedometer.getPermissionsAsync();
    if (res.status === "granted") return "granted";
    if (res.status === "denied") return "denied";
    return "undetermined";
  } catch {
    return "undetermined";
  }
}

let asking: Promise<void> | null = null;

/**
 * Show the phone's motion access prompt once per install, for a signed-in
 * player whose phone has a step sensor and no answer yet. Records that it
 * asked BEFORE showing the prompt, so a crash or a killed app mid-prompt can
 * never turn this into a prompt on every launch. Never throws.
 */
export function askMotionAccessOnce(signedIn: boolean): Promise<void> {
  if (!signedIn) return Promise.resolve();
  if (asking) return asking;
  asking = (async () => {
    try {
      const askedBefore = readMotionAsked(await AsyncStorage.getItem(MOTION_ASK_STORAGE_KEY));
      if (askedBefore) return;
      const [available, permission] = await Promise.all([stepSensorAvailable(), getMotionPermission()]);
      if (!shouldAskMotion({ signedIn, askedBefore, permission, available })) {
        /* Already answered (or no sensor): nothing to ask now or later. */
        if (permission !== "undetermined" || !available) {
          await AsyncStorage.setItem(MOTION_ASK_STORAGE_KEY, MOTION_ASK_RECORD);
        }
        return;
      }
      await AsyncStorage.setItem(MOTION_ASK_STORAGE_KEY, MOTION_ASK_RECORD);
      await Pedometer.requestPermissionsAsync();
    } catch {
      /* Motion access is optional. A failure here must never block the app. */
    }
  })().finally(() => {
    asking = null;
  });
  return asking;
}

/**
 * Counts steps for one session, from Start to Finish.
 *
 * Starts watching only when the phone has a step sensor and the player
 * granted access; it never prompts. `steps()` is synchronous, so Finish can
 * read it without waiting. Steps keep counting through a pause: the server
 * compares them only with distance it measured outside pauses, so extra steps
 * can only help an honest run.
 */
export class SessionStepCounter {
  private subscription: { remove(): void } | null = null;
  private latest: number | null = null;
  private watching = false;
  private stopped = false;

  async start(): Promise<void> {
    try {
      if (!(await stepSensorAvailable())) return;
      if ((await getMotionPermission()) !== "granted") return;
      if (this.stopped) return;
      this.subscription = Pedometer.watchStepCount((result) => {
        if (typeof result?.steps === "number") this.latest = result.steps;
      });
      this.watching = true;
    } catch {
      this.watching = false;
    }
  }

  /** The session's total so far, or null when it is not counting. */
  steps(): number | null {
    return sessionSteps({ watching: this.watching, latest: this.latest });
  }

  stop(): void {
    this.stopped = true;
    this.subscription?.remove();
    this.subscription = null;
  }
}
