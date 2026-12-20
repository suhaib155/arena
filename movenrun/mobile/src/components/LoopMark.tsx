import { StyleSheet, View } from "react-native";

interface LoopMarkProps {
  /** Width of the mark; its height is 90 % of this. */
  size: number;
  /** Solid fill. Use pre-blended pastels (no translucency). */
  color: string;
  /** Optional small core dot (e.g. the "captured" pulse). */
  coreColor?: string;
}

/** Corner radii, as fractions of size, that give a soft hand-drawn loop. */
const RADII = { tl: 0.5, tr: 0.38, br: 0.48, bl: 0.42 } as const;
const HEIGHT_RATIO = 0.9;

/**
 * A closed-loop emblem: a soft pebble whose four corners have different radii,
 * tilted slightly, so it reads as a route that came back to its start. It is
 * the app's identity mark for areas and zones and replaces the old cell shape;
 * nothing in the player UI draws hexagons or grids.
 */
export function LoopMark({ size, color, coreColor }: LoopMarkProps) {
  const height = size * HEIGHT_RATIO;
  const core = size * 0.22;
  return (
    <View style={{ width: size, height }}>
      <View
        style={[
          styles.shape,
          {
            backgroundColor: color,
            borderTopLeftRadius: size * RADII.tl,
            borderTopRightRadius: size * RADII.tr,
            borderBottomRightRadius: size * RADII.br,
            borderBottomLeftRadius: size * RADII.bl,
          },
        ]}
      />
      {coreColor ? (
        <View
          style={[
            styles.core,
            {
              width: core,
              height: core,
              borderRadius: core / 2,
              backgroundColor: coreColor,
              top: height / 2 - core / 2,
              left: size / 2 - core / 2,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shape: { ...StyleSheet.absoluteFillObject, transform: [{ rotate: "-8deg" }] },
  core: { position: "absolute" },
});
