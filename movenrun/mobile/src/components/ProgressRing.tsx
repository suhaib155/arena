import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors, palette } from "@/theme";

/**
 * A ring that fills clockwise from the top.
 *
 * Drawn from two rotated half-rings so it needs no drawing library: the right
 * half covers the first 50 %, the left half the rest.
 */
export function ProgressRing({ progress, size, stroke, track = colors.surfaceAlt, fill = palette.progressGreen, face = colors.surface, children }: {
  /** 0..1 */
  progress: number;
  size: number;
  stroke: number;
  track?: string;
  fill?: string;
  face?: string;
  children?: ReactNode;
}) {
  const p = Math.max(0, Math.min(1, progress));
  const half = { width: size / 2, height: size, overflow: "hidden" as const, position: "absolute" as const };
  const ring = { width: size, height: size, borderRadius: size / 2, borderWidth: stroke, position: "absolute" as const };
  const turn = (deg: number) => ({ transform: [{ rotate: `${deg}deg` }] });
  return (
    <View style={{ width: size, height: size }}>
      <View style={[ring, { borderColor: track, backgroundColor: face }]} />
      {/* An empty half is not drawn: its edge would show as a hairline. */}
      {p > 0 ? <View style={[half, { right: 0 }]}>
        <View style={[ring, styles.halfRing, { right: 0, borderTopColor: fill, borderRightColor: fill }, turn(-135 + Math.min(p, 0.5) * 360)]} />
      </View> : null}
      {p > 0.5 ? <View style={[half, { left: 0 }]}>
        <View style={[ring, styles.halfRing, { left: 0, borderBottomColor: fill, borderLeftColor: fill }, turn(-135 + Math.max(p - 0.5, 0) * 360)]} />
      </View> : null}
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  halfRing: { borderColor: "transparent" },
  center: { alignItems: "center", justifyContent: "center" },
});
