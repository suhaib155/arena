/**
 * Anti-cheat checks for one submitted movement session.
 *
 * Pure: no I/O, no clock, no randomness. Everything here reads only the points
 * the phone uploaded, so a tampered client gains nothing by lying about a
 * field the server does not read.
 *
 * Two kinds of result, kept apart on purpose:
 *
 *  - **Rejections** are things a person on foot cannot do: hold a pace faster
 *    than the world record for that length of time, report a location the
 *    phone itself marked as coming from a mock-location app, or upload a route
 *    whose points are copied from earlier in the same run. A rejected session
 *    earns nothing.
 *
 *  - **Flags** are signs of a scripted or replayed track that an honest phone
 *    can occasionally produce too (an unusually smooth run, a phone that always
 *    reports the same accuracy). A flagged session still verifies and still
 *    shows the player their run, but the flags are stored server-side and
 *    lower the stored confidence, so anything that later pays out can require
 *    a clean session. Flags are never returned to the client: telling a
 *    probing client which signal fired tells it what to tune.
 *
 * Where the ideas come from (the MovenRun section of the 12 Dec 2026 research
 * report): speed limits per activity and location jumps (GPS spoofing in
 * location-based games, doi:10.1007/978-3-030-65299-9_17; the RunIt territory
 * app's spoofing checks, doi:10.64448/myresearchgo.vol.2.issue.11.22) and
 * machine-like movement patterns (auto-walker detection,
 * doi:10.3390/s25041002). The auto-walker paper's own method reads the phone's
 * motion sensors. The app now sends one number from them, the step counter's
 * total for the session, and the server compares it with the distance the GPS
 * track covered: a fake location app on a phone lying on a desk draws a route
 * with almost no steps behind it. Phones that send no count are not judged on
 * it. The GPS stand-ins below still look for the same machine regularity in
 * the track itself.
 *
 * Gaps are handled the way the rest of the movement domain handles them
 * (research report method 5, doi:10.2196/preprints.28857): any gap that is
 * not evidence, a pause or a dropped signal, earns no distance and no cells,
 * so the sustained pace windows measure only what was actually observed. The
 * gap pair itself is still held to the per-fix on-foot speed gate by the
 * quality check, and a long fast jump across a dropped signal is flagged. A
 * dropped signal is never on its own a reason to refuse a run.
 */
import { createHash } from "node:crypto";
import { haversineMeters } from "@movenrun/shared/geo";
import { hasEvidenceBreak, hasExplicitBreak } from "@movenrun/shared/evidence";
import type { MovementMode } from "@movenrun/shared/session";

import type { MovementObservation, ObservedPoint } from "./types.js";

/* ── speed limits per activity ────────────────────────────────────────────── */

export interface SustainedSpeedLimit {
  /** Length of the rolling window in seconds. */
  windowSeconds: number;
  /** Highest average speed over any window of that length, metres/second. */
  maxAverageMps: number;
}

/**
 * Hard limits: a little above the men's world record average for a race of
 * roughly that duration, so no person on foot is ever rejected by them.
 *
 *   30 s  → 10.5 m/s  (200 m record averages ~10.4)
 *  120 s  →  8.5 m/s  (800 m record averages ~7.9)
 *  600 s  →  7.0 m/s  (3000 m record averages ~6.8)
 * 1800 s  →  6.5 m/s  (10 km record averages ~6.3)
 * 3600 s  →  6.3 m/s  (half marathon record averages ~6.2)
 *
 * The per-fix 12 m/s cap in the shared measurement policy catches a single
 * jump; these catch a car or scooter that never jumps but keeps going.
 */
export const SUSTAINED_SPEED_LIMITS: Readonly<Record<MovementMode, readonly SustainedSpeedLimit[]>> =
  Object.freeze({
    onFoot: Object.freeze([
      { windowSeconds: 30, maxAverageMps: 10.5 },
      { windowSeconds: 120, maxAverageMps: 8.5 },
      { windowSeconds: 600, maxAverageMps: 7.0 },
      { windowSeconds: 1800, maxAverageMps: 6.5 },
      { windowSeconds: 3600, maxAverageMps: 6.3 },
    ]),
  });

/**
 * Soft limit: 18 km/h held for ten minutes is a 3:20 per km pace. A few club
 * runners can do it; a bicycle or a slow car does it without trying. Flag, do
 * not reject.
 */
export const FAST_ON_FOOT_FLAG: Readonly<Record<MovementMode, SustainedSpeedLimit>> = Object.freeze({
  onFoot: { windowSeconds: 600, maxAverageMps: 5.0 },
});

/* ── thresholds for the pattern checks ────────────────────────────────────── */

export const ANTI_CHEAT_POLICY = Object.freeze({
  /** Exact coordinate repeats (to ~1 cm) of a non-adjacent earlier point. */
  repeatRejectShare: 0.25,
  repeatRejectMinPoints: 30,
  repeatFlagShare: 0.05,
  repeatFlagMinRepeats: 5,
  /** Coordinate rounding used for repeat detection: 7 decimals ≈ 1 cm. */
  repeatDecimals: 7,

  /** Per-segment speed so even that it looks generated (coefficient of variation). */
  uniformSpeedMaxCv: 0.03,
  uniformSpeedMinSegments: 30,
  uniformSpeedMinSeconds: 300,

  /** Interior points lying on the line through their neighbours (metres). */
  straightToleranceMeters: 0.05,
  straightMinPoints: 60,
  straightFlagShare: 0.5,

  /** Phones report accuracy that moves around; a mock app often does not. */
  constantAccuracyMinPoints: 60,
  constantAccuracyMaxDistinct: 2,

  /** Real fixes carry 7+ decimals; typed or scripted ones often carry few. */
  roundedMaxDecimals: 5,
  roundedMinPoints: 30,
  roundedFlagShare: 0.8,

  /** Speed change between consecutive segments, m/s². A sprint start peaks
   *  near 9 for a moment; repeated spikes above this look stitched together. */
  maxAccelerationMps2: 8,
  accelerationFlagMinEvents: 3,

  /** A pause followed by a position that implies this speed (faster than a
   *  bus in town). Paused travel is allowed, so the bar is high. */
  breakJumpMps: 12,
  /** A dropped signal, NOT paused, followed by a position that implies more
   *  than anyone can hold for half an hour on foot. */
  bridgeJumpMps: 6.5,
  breakJumpMinMeters: 2_000,

  /** Step check: only judged once the GPS track covers this much ground,
   *  so a short warm-up or a slow-to-wake step sensor cannot trip it. */
  stepCheckMinMeters: 500,
  /** Ground covered per counted step above which the steps cannot explain
   *  the distance. A sprinter's stride peaks near 2.5 m and a distance
   *  runner's sits under 2 m, so 3 m leaves room for a step counter that
   *  misses some steps. */
  maxMetresPerStep: 3,

  /** Points needed before a route fingerprint means anything. */
  fingerprintMinPoints: 10,
  /** Fingerprint rounding: 6 decimals ≈ 11 cm. */
  fingerprintDecimals: 6,
});

/* ── result vocabulary ────────────────────────────────────────────────────── */

/** Stable, stored codes for soft signals. Never returned to the client. */
export const RISK_FLAGS = [
  "fast_for_on_foot",
  "uniform_speed",
  "too_straight",
  "constant_accuracy",
  "rounded_coordinates",
  "repeated_points",
  "sharp_acceleration",
  "jump_across_break",
  "too_few_steps",
] as const;
export type RiskFlag = (typeof RISK_FLAGS)[number];

export function isRiskFlag(value: unknown): value is RiskFlag {
  return typeof value === "string" && (RISK_FLAGS as readonly string[]).includes(value);
}

/** How much each flag lowers stored confidence. Two strong flags ≈ untrusted. */
export const RISK_FLAG_WEIGHTS: Readonly<Record<RiskFlag, number>> = Object.freeze({
  fast_for_on_foot: 0.35,
  uniform_speed: 0.4,
  too_straight: 0.4,
  constant_accuracy: 0.2,
  rounded_coordinates: 0.25,
  repeated_points: 0.35,
  sharp_acceleration: 0.2,
  jump_across_break: 0.15,
  too_few_steps: 0.45,
});

/** Public rejection wording. Plain, and specific enough for an honest player
 *  to understand, without naming thresholds. */
export const ANTI_CHEAT_REJECTIONS = Object.freeze({
  mockLocation: "Location came from a mock location app",
  sustainedSpeed: "Pace was faster than is possible on foot",
  repeatedPoints: "Route repeats points copied from earlier in the same run",
  replayedRoute: "Same route as a run that was already submitted",
  overlappingRun: "Overlaps another run already saved on this account",
});

export interface AntiCheatAssessment {
  /** Non-empty means reject. Public wording. */
  rejections: string[];
  /** Soft signals, stored server-side only. Sorted, unique. */
  flags: RiskFlag[];
  /** Confidence ceiling implied by the flags (1 when clean). */
  confidenceCeiling: number;
}

/** Points as the anti-cheat pass reads them. `mocked` is the phone's own
 *  mock-location marker (Android), when the build reports it. */
export type AssessedPoint = ObservedPoint & { mocked?: boolean };

/* ── the assessment ───────────────────────────────────────────────────────── */

export function assessMovement(
  observation: MovementObservation,
  mode: MovementMode = "onFoot",
): AntiCheatAssessment {
  const points = observation.points as AssessedPoint[];
  const pauses = observation.session?.pauses ?? [];
  const rejections: string[] = [];
  const flags = new Set<RiskFlag>();

  if (points.some((p) => p.mocked === true)) rejections.push(ANTI_CHEAT_REJECTIONS.mockLocation);

  const stretches = splitAtEvidenceBreaks(points, pauses);

  const limits = SUSTAINED_SPEED_LIMITS[mode];
  if (stretches.some((s) => limits.some((l) => maxWindowAverage(s, l.windowSeconds) > l.maxAverageMps))) {
    rejections.push(ANTI_CHEAT_REJECTIONS.sustainedSpeed);
  }
  const fast = FAST_ON_FOOT_FLAG[mode];
  if (stretches.some((s) => maxWindowAverage(s, fast.windowSeconds) > fast.maxAverageMps)) {
    flags.add("fast_for_on_foot");
  }

  const repeats = countExactRepeats(points);
  if (points.length >= ANTI_CHEAT_POLICY.repeatRejectMinPoints &&
      repeats / points.length >= ANTI_CHEAT_POLICY.repeatRejectShare) {
    rejections.push(ANTI_CHEAT_REJECTIONS.repeatedPoints);
  } else if (repeats >= ANTI_CHEAT_POLICY.repeatFlagMinRepeats &&
      repeats / points.length >= ANTI_CHEAT_POLICY.repeatFlagShare) {
    flags.add("repeated_points");
  }

  if (hasUniformSpeed(stretches)) flags.add("uniform_speed");
  if (isTooStraight(stretches)) flags.add("too_straight");
  if (hasConstantAccuracy(points)) flags.add("constant_accuracy");
  if (hasRoundedCoordinates(points)) flags.add("rounded_coordinates");
  if (countSharpAccelerations(stretches) >= ANTI_CHEAT_POLICY.accelerationFlagMinEvents) {
    flags.add("sharp_acceleration");
  }
  if (hasJumpAcrossBreak(points, pauses)) flags.add("jump_across_break");
  if (stepsCannotExplainDistance(stretches, observation.motion)) flags.add("too_few_steps");

  const sorted = [...flags].sort();
  const penalty = sorted.reduce((sum, flag) => sum + RISK_FLAG_WEIGHTS[flag], 0);
  return {
    rejections,
    flags: sorted,
    confidenceCeiling: Math.max(0, Math.round((1 - Math.min(1, penalty)) * 100) / 100),
  };
}

/**
 * A time-independent fingerprint of the route's shape.
 *
 * Two honest runs never produce the same coordinates to ~11 cm at every fix,
 * even on the same loop, because GPS error differs run to run. A replay of a
 * recorded file with its timestamps shifted produces exactly the same
 * fingerprint. Null for a route too short for the comparison to mean anything.
 *
 * A one-way hash, so the stored value reveals nothing about where the route
 * went.
 */
export function routeFingerprint(points: readonly ObservedPoint[]): string | null {
  if (points.length < ANTI_CHEAT_POLICY.fingerprintMinPoints) return null;
  const d = ANTI_CHEAT_POLICY.fingerprintDecimals;
  const body = points.map((p) => `${p.lat.toFixed(d)},${p.lng.toFixed(d)}`).join(";");
  return createHash("sha256").update(`movenrun-route-v1|${body}`).digest("hex");
}

/**
 * True when the phone's step counter saw far too few steps for the ground the
 * GPS track covered. Only the observed stretches count as distance (pauses
 * and dropped signals earn nothing), while the steps cover the whole session,
 * so walking during a pause can only make the steps look more generous, never
 * less. No step count means no judgement.
 */
export function stepsCannotExplainDistance(
  stretches: readonly ObservedPoint[][],
  motion: MovementObservation["motion"],
): boolean {
  if (!motion) return false;
  let distance = 0;
  for (const stretch of stretches) {
    for (let i = 1; i < stretch.length; i++) distance += metres(stretch[i - 1]!, stretch[i]!);
  }
  if (distance < ANTI_CHEAT_POLICY.stepCheckMinMeters) return false;
  return distance / Math.max(1, motion.steps) > ANTI_CHEAT_POLICY.maxMetresPerStep;
}

/* ── helpers ──────────────────────────────────────────────────────────────── */

type Pauses = NonNullable<MovementObservation["session"]>["pauses"];

function asRoutePoint(p: ObservedPoint) {
  return {
    latitude: p.lat,
    longitude: p.lng,
    timestamp: p.timestamp,
    ...(p.breakBefore === true ? { breakBefore: true } : {}),
  };
}

function asEvidencePoint(p: ObservedPoint) {
  return { ...asRoutePoint(p), accuracy: p.accuracy };
}

function metres(a: ObservedPoint, b: ObservedPoint): number {
  return haversineMeters(
    { latitude: a.lat, longitude: a.lng },
    { latitude: b.lat, longitude: b.lng },
  );
}

/** Split wherever the line between two fixes is not evidence: a pause, a
 *  resume, or a dropped signal. Those spans earn nothing, so they are not
 *  measured; the jump check below looks at them instead. */
function splitAtEvidenceBreaks(points: readonly ObservedPoint[], pauses: Pauses): ObservedPoint[][] {
  const out: ObservedPoint[][] = [[]];
  for (let i = 0; i < points.length; i++) {
    const point = points[i]!;
    const previous = points[i - 1];
    if (previous && hasEvidenceBreak(asEvidencePoint(previous), asEvidencePoint(point), pauses)) out.push([]);
    out[out.length - 1]!.push(point);
  }
  return out.filter((s) => s.length > 1);
}

/** Highest average speed over any span of at least `windowSeconds` that ends
 *  on a fix, using the shortest such span. 0 when the stretch is shorter. */
export function maxWindowAverage(stretch: readonly ObservedPoint[], windowSeconds: number): number {
  const windowMs = windowSeconds * 1000;
  const cumulative: number[] = [0];
  for (let i = 1; i < stretch.length; i++) {
    cumulative.push(cumulative[i - 1]! + metres(stretch[i - 1]!, stretch[i]!));
  }
  let best = 0;
  let start = 0;
  for (let end = 1; end < stretch.length; end++) {
    const endTime = stretch[end]!.timestamp;
    // Advance `start` while the span from the NEXT start would still cover the window.
    while (start + 1 < end && endTime - stretch[start + 1]!.timestamp >= windowMs) start += 1;
    const spanMs = endTime - stretch[start]!.timestamp;
    if (spanMs < windowMs || spanMs <= 0) continue;
    best = Math.max(best, (cumulative[end]! - cumulative[start]!) / (spanMs / 1000));
  }
  return best;
}

/** Points whose coordinates (to ~1 cm) already appeared at a non-adjacent
 *  earlier index. GPS error makes this vanishingly rare on a real track. */
function countExactRepeats(points: readonly ObservedPoint[]): number {
  const d = ANTI_CHEAT_POLICY.repeatDecimals;
  const firstSeen = new Map<string, number>();
  let repeats = 0;
  points.forEach((p, i) => {
    const key = `${p.lat.toFixed(d)},${p.lng.toFixed(d)}`;
    const seen = firstSeen.get(key);
    if (seen === undefined) firstSeen.set(key, i);
    else if (i - seen > 1) repeats += 1;
  });
  return repeats;
}

function segmentSpeeds(stretch: readonly ObservedPoint[]): { speed: number; seconds: number; mid: number }[] {
  const out: { speed: number; seconds: number; mid: number }[] = [];
  for (let i = 1; i < stretch.length; i++) {
    const seconds = (stretch[i]!.timestamp - stretch[i - 1]!.timestamp) / 1000;
    if (!(seconds > 0)) continue;
    out.push({
      speed: metres(stretch[i - 1]!, stretch[i]!) / seconds,
      seconds,
      mid: (stretch[i]!.timestamp + stretch[i - 1]!.timestamp) / 2000,
    });
  }
  return out;
}

function hasUniformSpeed(stretches: readonly ObservedPoint[][]): boolean {
  const p = ANTI_CHEAT_POLICY;
  return stretches.some((stretch) => {
    const segments = segmentSpeeds(stretch).filter((s) => s.speed > 0.5);
    if (segments.length < p.uniformSpeedMinSegments) return false;
    const seconds = segments.reduce((sum, s) => sum + s.seconds, 0);
    if (seconds < p.uniformSpeedMinSeconds) return false;
    const mean = segments.reduce((sum, s) => sum + s.speed, 0) / segments.length;
    const variance = segments.reduce((sum, s) => sum + (s.speed - mean) ** 2, 0) / segments.length;
    return mean > 0 && Math.sqrt(variance) / mean < p.uniformSpeedMaxCv;
  });
}

/** Perpendicular distance (metres) of `b` from the line through `a` and `c`,
 *  in a local flat frame — accurate to millimetres over a few hundred metres. */
function offsetFromChord(a: ObservedPoint, b: ObservedPoint, c: ObservedPoint): number {
  const mPerDegLat = 111_320;
  const mPerDegLng = 111_320 * Math.cos((b.lat * Math.PI) / 180);
  const ax = (a.lng - b.lng) * mPerDegLng, ay = (a.lat - b.lat) * mPerDegLat;
  const cx = (c.lng - b.lng) * mPerDegLng, cy = (c.lat - b.lat) * mPerDegLat;
  const length = Math.hypot(cx - ax, cy - ay);
  if (length === 0) return 0;
  // |cross((c - a), (b - a))| / |c - a| with b at the origin.
  return Math.abs((cx - ax) * (0 - ay) - (cy - ay) * (0 - ax)) / length;
}

function isTooStraight(stretches: readonly ObservedPoint[][]): boolean {
  const p = ANTI_CHEAT_POLICY;
  let interior = 0;
  let onLine = 0;
  for (const stretch of stretches) {
    for (let i = 1; i + 1 < stretch.length; i++) {
      interior += 1;
      if (offsetFromChord(stretch[i - 1]!, stretch[i]!, stretch[i + 1]!) < p.straightToleranceMeters) onLine += 1;
    }
  }
  return interior >= p.straightMinPoints && onLine / interior >= p.straightFlagShare;
}

function hasConstantAccuracy(points: readonly ObservedPoint[]): boolean {
  const p = ANTI_CHEAT_POLICY;
  if (points.length < p.constantAccuracyMinPoints) return false;
  const distinct = new Set(points.map((pt) => pt.accuracy.toFixed(2)));
  return distinct.size <= p.constantAccuracyMaxDistinct;
}

function decimals(value: number): number {
  const text = String(value);
  if (text.includes("e")) return 20;
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : text.length - dot - 1;
}

function hasRoundedCoordinates(points: readonly ObservedPoint[]): boolean {
  const p = ANTI_CHEAT_POLICY;
  if (points.length < p.roundedMinPoints) return false;
  const rounded = points.filter((pt) =>
    decimals(pt.lat) <= p.roundedMaxDecimals && decimals(pt.lng) <= p.roundedMaxDecimals).length;
  return rounded / points.length >= p.roundedFlagShare;
}

function countSharpAccelerations(stretches: readonly ObservedPoint[][]): number {
  let events = 0;
  for (const stretch of stretches) {
    const segments = segmentSpeeds(stretch);
    for (let i = 1; i < segments.length; i++) {
      const dt = segments[i]!.mid - segments[i - 1]!.mid;
      if (dt > 0 && Math.abs(segments[i]!.speed - segments[i - 1]!.speed) / dt > ANTI_CHEAT_POLICY.maxAccelerationMps2) {
        events += 1;
      }
    }
  }
  return events;
}

/** A pause is a legitimate way to stop the clock; it is not a way to cross a
 *  city in seconds. Flag only: taking a bus while paused is allowed, but a
 *  reward should not rely on a session that did it. */
function hasJumpAcrossBreak(points: readonly ObservedPoint[], pauses: Pauses): boolean {
  const p = ANTI_CHEAT_POLICY;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const paused = hasExplicitBreak(asRoutePoint(a), asRoutePoint(b), pauses);
    if (!paused && !hasEvidenceBreak(asEvidencePoint(a), asEvidencePoint(b), pauses)) continue;
    const seconds = (b.timestamp - a.timestamp) / 1000;
    const distance = metres(a, b);
    const limit = paused ? p.breakJumpMps : p.bridgeJumpMps;
    if (distance >= p.breakJumpMinMeters && seconds > 0 && distance / seconds > limit) return true;
  }
  return false;
}
