import { StyleSheet, View } from "react-native";
import { tileRadius } from "@/theme";

interface EmblemProps {
  /** Width and height of the tile. */
  size: number;
  /** Solid fill. Use pre-blended pastels (opaque tints) for soft tiles. */
  color: string;
  /** Optional small core dot (e.g. a live or held marker). */
  coreColor?: string;
}

/**
 * A soft rounded tile: the shape behind badges, ranks and markers. It replaced
 * the old hexagon motif, since the map shows real coloured areas, not cells.
 */
export function Emblem({ size, color, coreColor }: EmblemProps) {
  const dot = size * 0.24;
  return (
    <View style={{ width: size, height: size, borderRadius: tileRadius(size), backgroundColor: color }}>
      {coreColor ? (
        <View
          style={[
            styles.core,
            { width: dot, height: dot, borderRadius: dot / 2, backgroundColor: coreColor, top: (size - dot) / 2, left: (size - dot) / 2 },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ core: { position: "absolute" } });
