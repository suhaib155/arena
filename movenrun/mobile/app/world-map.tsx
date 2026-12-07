import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { colors, mapColors, playerColors, spacing, type } from "@/theme";
import { SAMPLE_WORLD_AREAS } from "@/lib/worldTerritorySample";
import { viewportAreas, type GeoBox } from "@/lib/worldTerritory";

const WORLD: GeoBox = { minLat: -60, maxLat: 75, minLng: -180, maxLng: 180 };
const REGIONS: Readonly<Record<"World" | "Delhi", GeoBox>> = {
  World: WORLD,
  Delhi: { minLat: 28.4, maxLat: 28.8, minLng: 77.0, maxLng: 77.4 },
};

/** A random-looking colour per player, stable across renders. */
const AREA_COLOURS = [playerColors.you.color, ...playerColors.slots.map((s) => s.color)];
function colourFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AREA_COLOURS[h % AREA_COLOURS.length];
}

/**
 * Position of a lng/lat point in the view's own units. Longitude is scaled by
 * cos(latitude) so a shape keeps its real proportions; the SVG viewBox below
 * is built from the same units.
 */
const REF_COS = Math.cos((28.6 * Math.PI) / 180);
function project(lat: number, lng: number, view: GeoBox): [number, number] {
  const x = (lng - view.minLng) * REF_COS;
  const y = view.maxLat - lat;
  return [x, y];
}
function viewBoxFor(view: GeoBox): string {
  return `0 0 ${((view.maxLng - view.minLng) * REF_COS).toFixed(4)} ${(view.maxLat - view.minLat).toFixed(4)}`;
}

/**
 * The worldwide territory map, Preview only. Shows sample areas inside the
 * chosen region. Off in Play v1 (see the `worldTerritory` release flag).
 */
export default function WorldMapScreen() {
  const [region, setRegion] = useState<keyof typeof REGIONS>("Delhi");
  const view = REGIONS[region];
  const areas = useMemo(() => viewportAreas(SAMPLE_WORLD_AREAS, view), [view]);

  return (
    <Screen>
      <ScreenHeader title="Territory map" />
      <Card style={styles.card}>
        <View style={styles.chip}><Text style={styles.chipText}>Preview · sample areas</Text></View>
        <View style={styles.stage}>
          <Svg width="100%" height="100%" viewBox={viewBoxFor(view)} preserveAspectRatio="xMidYMid meet">
            <Rect x={0} y={0} width={1000} height={1000} fill={mapColors.land} />
            {areas.map((area) => {
              const [x0, y0] = project(area.box.maxLat, area.box.minLng, view);
              const [x1, y1] = project(area.box.minLat, area.box.maxLng, view);
              const w = Math.max(0.2, x1 - x0);
              const h = Math.max(0.2, y1 - y0);
              const color = colourFor(area.id);
              return (
                <G key={area.id} transform={`translate(${x0} ${y0}) scale(${w / 100} ${h / 100})`}>
                  <Path d={area.shape} fill={color} fillOpacity={0.45} stroke={color} strokeWidth={Math.max(w, h) * 0.02}
                    strokeLinejoin="round" />
                </G>
              );
            })}
          </Svg>
        </View>
        <Text style={styles.count}>{areas.length} areas in view · Map © OpenStreetMap contributors</Text>
      </Card>
      <View style={styles.row}>
        {(Object.keys(REGIONS) as (keyof typeof REGIONS)[]).map((name) => (
          <Button key={name} label={name} variant={name === region ? "primary" : "secondary"} onPress={() => setRegion(name)} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  chip: { alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surface },
  chipText: { ...type.label, fontSize: 10 },
  stage: { width: "100%", aspectRatio: 1.6, borderRadius: 16, overflow: "hidden" },
  count: { ...type.caption, color: colors.textDim },
  row: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
});
