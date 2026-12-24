/**
 * The ground inside a closed loop, washed in transparent green.
 *
 * It draws the rings the enclosed-loop rule accepted (`lib/loopGeometry`), and
 * nothing else. There is no stroke here on purpose: the only line on the map is
 * the recorded route, drawn by `RoutePolyline`. Where a loop closed a short
 * step before its own trail, the fill ends there with no line claiming a walk.
 *
 * The fill arrives over 240 ms in four steps, which is as smooth as a native
 * polygon fill can be made without a per-frame bridge call. With reduced motion
 * it is simply there.
 */
import { memo, useEffect, useState } from "react";

import { palette } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { LoopRing } from "@/lib/loopGeometry";

import { Polygon } from "./provider";

/** Alpha steps for a 30 % wash, reached over four frames. */
const FILL_STEPS = ["14", "28", "3A", "4D"] as const;
const STEP_MS = 60;

function LoopOverlayView({ rings }: { rings: readonly LoopRing[] }) {
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState(reducedMotion ? FILL_STEPS.length - 1 : 0);
  useEffect(() => {
    if (reducedMotion) { setStep(FILL_STEPS.length - 1); return; }
    setStep(0);
    const timers = FILL_STEPS.slice(1).map((_, i) => setTimeout(() => setStep(i + 1), (i + 1) * STEP_MS));
    return () => timers.forEach(clearTimeout);
  }, [reducedMotion, rings]);

  return (
    <>
      {rings.map((ring, index) => (
        <Polygon
          key={`loop-${index}`}
          coordinates={ring.vertices}
          fillColor={`${palette.progressGreen}${FILL_STEPS[step]}`}
          strokeColor="transparent"
          strokeWidth={0}
          zIndex={0}
          tappable={false}
        />
      ))}
    </>
  );
}

export const LoopOverlay = memo(LoopOverlayView);
