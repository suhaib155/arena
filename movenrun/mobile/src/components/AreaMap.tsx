import { useEffect, useRef, type ReactNode } from "react";
import { Linking, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { MovenMap, type MovenMapHandle } from "./map/MovenMap";
import { Art } from "./Art";
import { ScalePress } from "./ScalePress";
import { SkyScene } from "./SkyScene";
import { useMapArea } from "@/hooks/useMapArea";
import { colors, fonts, radius, shadows, spacing, type } from "@/theme";

/**
 * The map on Home and Territory: the player's own area on a real basemap.
 *
 * The position goes in as `currentLocation` and never as a one-point route.
 * Passing it as `points` made the player's position and the app's route
 * evidence the same value, so a browsing fix on Home was indistinguishable — to
 * the map — from the first fix of a walk, and the map's own marker, camera and
 * waiting overlay all hung off an array that on this screen never holds a
 * route.
 *
 * Until there is a position there is nothing honest to centre a map on, so the
 * space shows a drawn scene with the one control that brings the real map.
 */
export function AreaMap({ style, hero = false, overlay, idle }: {
  style?: StyleProp<ViewStyle>;
  /** Edge-to-edge map with rounded lower corners, for the top of Play. The
   *  caller sizes it through `style`. */
  hero?: boolean;
  /** Chips drawn over the map. Decorative layout only: no map behaviour. */
  overlay?: ReactNode;
  /** What stands in the scene before there is a position. */
  idle?: ReactNode;
}) {
  const area = useMapArea();
  const map = useRef<MovenMapHandle>(null);
  // Each new point recenters, whether it came from entering the screen or from
  // an explicit Locate me. Ordinary renders and user pans never do.
  useEffect(() => { if (area.point) map.current?.recenter(); }, [area.point]);
  const shown = area.point !== null;
  const explains = area.status !== "Find your area" && area.status !== "Your area";
  return <View style={[styles.frame, hero ? styles.hero : styles.card, style]}>
    {shown
      ? <MovenMap key={area.viewportGeneration} ref={map} currentLocation={area.point} live={!!area.point} showStartMarker={false} controlsInset={PILL_HEIGHT + spacing.sm} style={styles.map} accessibilityLabel="Map of your area" />
      : <SkyScene style={styles.map}>
        <View style={styles.idle}>{idle ?? <Art name="map" size={150} />}</View>
      </SkyScene>}
    {overlay}
    <View style={styles.controls} pointerEvents="box-none">
      <View style={styles.statusSlot}>
        {explains ? <Text style={styles.status} accessibilityLiveRegion="polite">{area.status}</Text> : null}
      </View>
      {/* After a permanent refusal the system prompt never shows again, so a
          "Locate me" that only re-asks would do nothing. Offer the one path
          that still works: the app's own page in system Settings. */}
      {area.blocked
        ? <MapPill label="Open settings" icon="settings-outline" onPress={() => { Linking.openSettings().catch(() => {}); }} hint="Opens MovenRun in your phone settings so you can allow location." />
        : <MapPill label={shown ? "Locate me" : "Show my map"} icon="locate-outline" busy={area.busy} onPress={() => void area.locate()} hint="Uses one foreground location fix to center this map. Does not start a workout." />}
    </View>
  </View>;
}

function MapPill({ label, icon, onPress, hint, busy }: { label: string; icon: "locate-outline" | "settings-outline"; onPress: () => void; hint: string; busy?: boolean }) {
  return <ScalePress to={0.95} onPress={onPress} busy={busy} style={styles.pill} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}>
    <Ionicons name={icon} size={18} color={colors.primary} />
    <Text style={styles.pillText}>{label}</Text>
  </ScalePress>;
}

const PILL_HEIGHT = 48;

const styles = StyleSheet.create({
  frame: { overflow: "hidden", backgroundColor: colors.primaryDim },
  card: { minHeight: 250, borderRadius: radius.xl, ...shadows.card },
  hero: { borderBottomLeftRadius: radius.xl + 6, borderBottomRightRadius: radius.xl + 6 },
  map: { ...StyleSheet.absoluteFillObject, borderRadius: 0 },
  idle: { flex: 1, alignItems: "center", justifyContent: "center" },
  controls: { position: "absolute", left: spacing.md, right: spacing.md, bottom: spacing.md, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  statusSlot: { flexShrink: 1 },
  status: { ...type.captionStrong, color: colors.text, backgroundColor: colors.surface, borderRadius: radius.md, overflow: "hidden", paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  pill: { minHeight: PILL_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.md, ...shadows.card },
  pillText: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
});
