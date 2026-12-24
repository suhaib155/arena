/**
 * Foreground-only movement trackers for the Move session screen.
 *
 * - `GpsTracker` wraps expo-location `watchPositionAsync` (foreground watch —
 *   no background tracking, no task manager). Points stay on-device.
 * - `DemoTracker` synthesizes a plausible walking loop for development, web
 *   testing, and the permission-denied fallback. It is always labeled as demo
 *   in the UI and demo sessions are never saved as progress.
 */
import * as Location from "expo-location";
import type { TrackPoint } from "@/lib/geo";
import { AcquiredForegroundWatch, TrackerStartError } from "@/lib/acquiredForegroundWatch";
export { TrackerStartError } from "@/lib/acquiredForegroundWatch";
import { ACQUISITION_WATCH, SESSION_WATCH } from "@/lib/trackingConfig";
import { gpsTimings, type GpsAcquisitionState } from "@/lib/gpsAcquisitionState";
import { distanceDiagnostics } from "@/lib/distanceDiagnostics";

export type TrackerMode = "gps" | "demo";

export interface MoveTracker {
  readonly mode: TrackerMode;
  /**
   * `onPoint` carries evidence — geometry that may become distance, a seal and
   * ground. `onDisplayFix` carries positions that may only be drawn: the
   * marker, the camera and the readiness the chip may claim. A tracker must
   * never route a point to both because it looks convenient; see
   * `lib/acquiredForegroundWatch.ts`.
   */
  start(onPoint: (p: TrackPoint) => void, onError?: (error: TrackerStartError) => void,
    onState?: (state: GpsAcquisitionState) => void,
    onDisplayFix?: (p: TrackPoint) => void): Promise<void>;
  stop(): void;
}

/** Android 12 and later can grant only the area the player is in, 1 to 3 km
 *  wide. The library still calls that "granted", but no route can come of it. */
function isApproximateOnly(res: Location.LocationPermissionResponse): boolean {
  return res.status === "granted" && res.android?.accuracy === "coarse";
}

/** Ask for foreground permission. Returns true when precise location is granted. */
export async function requestForegroundPermission(): Promise<boolean> {
  try {
    const res = await Location.requestForegroundPermissionsAsync();
    return res.status === "granted" && !isApproximateOnly(res);
  } catch {
    return false;
  }
}

export async function hasForegroundPermission(): Promise<boolean> {
  try {
    const res = await Location.getForegroundPermissionsAsync();
    return res.status === "granted";
  } catch {
    return false;
  }
}

/** Coarse foreground-permission status for the readiness screen. Read-only —
 *  does not request permission or change tracking behaviour. */
export type ForegroundPermission = "granted" | "approximate" | "denied" | "undetermined";

export async function getForegroundPermissionStatus(): Promise<ForegroundPermission> {
  try {
    const res = await Location.getForegroundPermissionsAsync();
    if (isApproximateOnly(res)) return "approximate";
    if (res.status === "granted") return "granted";
    if (res.status === "denied") return "denied";
    return "undetermined";
  } catch {
    return "undetermined";
  }
}

/** Whether device location services (the radio) are enabled. Unknown/errored
 *  is treated as enabled so we never raise a false "unavailable" alarm. */
export async function hasLocationServices(): Promise<boolean> {
  try {
    return await Location.hasServicesEnabledAsync();
  } catch {
    return true;
  }
}

export class GpsTracker implements MoveTracker {
  readonly mode = "gps" as const;
  private generation = 0;
  private watch = new AcquiredForegroundWatch({
    acquisitionSample: (point) => distanceDiagnostics.record(point,
      { accepted: false, reason: "acquiring", segmentMeters: 0 }, 0, 0),
    watch: (acquiring, onPoint, onError) => {
      const config = acquiring ? ACQUISITION_WATCH : SESSION_WATCH;
      return Location.watchPositionAsync({
        accuracy: config.accuracy as Location.Accuracy,
        timeInterval: config.timeInterval,
        distanceInterval: config.distanceInterval,
      }, (loc) => onPoint({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        /* Whole milliseconds, like the session clock: iOS reports fractions. */
        timestamp: Math.floor(loc.timestamp),
        accuracy: loc.coords.accuracy ?? null,
        speed: loc.coords.speed != null && loc.coords.speed >= 0 ? loc.coords.speed : null,
        ...(loc.mocked === true ? { mocked: true } : {}),
      }), onError);
    },
  });

  async start(onPoint: (p: TrackPoint) => void,
    onError?: (error: TrackerStartError) => void,
    onState?: (state: GpsAcquisitionState) => void,
    onDisplayFix?: (p: TrackPoint) => void): Promise<void> {
    this.stop();
    gpsTimings.reset();
    const generation = this.generation;
    try {
      if (!(await Location.hasServicesEnabledAsync())) throw new TrackerStartError("services_off");
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new TrackerStartError("permission_denied");
      if (isApproximateOnly(permission)) throw new TrackerStartError("precise_location_off");
      gpsTimings.permission();
      if (generation !== this.generation) throw new TrackerStartError("cancelled");
      await this.watch.start(onPoint, onError, (state) => {
        gpsTimings.state(state);
        onState?.(state);
      }, onDisplayFix);
    } catch (error) {
      if (error instanceof TrackerStartError) throw error;
      throw new TrackerStartError("tracker_error");
    }
  }

  stop(): void {
    this.generation += 1;
    this.watch.stop();
  }
}

/**
 * Emits a point every second along a rounded city-block loop at a brisk-walk
 * pace (~1.9 m/s) with light jitter. Anchored to a fixed park so the route
 * preview looks like a real run.
 */
export class DemoTracker implements MoveTracker {
  readonly mode = "demo" as const;
  private timer: ReturnType<typeof setInterval> | null = null;
  private t = 0;

  async start(onPoint: (p: TrackPoint) => void,
    _onError?: (error: TrackerStartError) => void,
    onState?: (state: GpsAcquisitionState) => void,
    onDisplayFix?: (p: TrackPoint) => void): Promise<void> {
    onState?.("ready");
    const lat0 = 40.7812;
    const lon0 = -73.9665;
    const mPerDegLat = 111_320;
    const mPerDegLon = mPerDegLat * Math.cos((lat0 * Math.PI) / 180);
    this.timer = setInterval(() => {
      this.t += 1;
      /* rounded-rectangle loop, ~600 m around, plus gentle wobble */
      const u = (this.t * 1.9) / 600; // loops per tick distance
      const a = u * 2 * Math.PI;
      const xm = 120 * Math.cos(a) + 18 * Math.cos(a * 3);
      const ym = 75 * Math.sin(a) + 12 * Math.sin(a * 2);
      const jx = (Math.random() - 0.5) * 1.6;
      const jy = (Math.random() - 0.5) * 1.6;
      const point: TrackPoint = {
        latitude: lat0 + (ym + jy) / mPerDegLat,
        longitude: lon0 + (xm + jx) / mPerDegLon,
        timestamp: Date.now(),
        accuracy: 8,
      };
      /* The demo route is its own display truth: the same synthesized point
         drives the marker and the route, because there is no separate warm-up
         to keep out of it. It is still labelled demo everywhere it appears. */
      onDisplayFix?.(point);
      onPoint(point);
    }, 1000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

export function createTracker(mode: TrackerMode): MoveTracker {
  return mode === "demo" ? new DemoTracker() : new GpsTracker();
}
