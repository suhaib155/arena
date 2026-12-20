import { useEffect, useRef, type ReactNode } from "react";
import { Linking, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { MovenMap, type MovenMapHandle } from "./map/MovenMap";
import { Button } from "./Button";
import { useMapArea } from "@/hooks/useMapArea";
import { colors, radius, spacing, type } from "@/theme";

/**
 * The map on Home and Territory: the player's own area on a real basemap.
 *
 * The position goes in as `currentLocation` and never as a one-point route.
 * Passing it as `points` made the player's position and the app's route
 * evidence the same value, so a browsing fix on Home was indistinguishable — to
 * the map — from the first fix of a walk, and the map's own marker, camera and
 * waiting overlay all hung off an array that on this screen never holds a
 * route.
 */
export function AreaMap({ style, hero = false, overlay }: {
  style?: StyleProp<ViewStyle>;
  /** Edge-to-edge map with rounded lower corners, for the top of Play. The
   *  caller sizes it through `style`; status and Locate me sit underneath. */
  hero?: boolean;
  /** Chips drawn over the map. Decorative layout only: no map behaviour. */
  overlay?: ReactNode;
}) {
  const area = useMapArea();
  const map = useRef<MovenMapHandle>(null);
  // Each new point recenters, whether it came from entering the screen or from
  // an explicit Locate me. Ordinary renders and user pans never do.
  useEffect(() => { if (area.point) map.current?.recenter(); }, [area.point]);
  const mapView = <MovenMap key={area.viewportGeneration} ref={map} currentLocation={area.point} live={!!area.point} showStartMarker={false} style={hero ? styles.heroMap : styles.map} accessibilityLabel="Map of your area" />;
  return <View style={hero ? styles.root : [styles.root, style]}>
    {hero ? <View style={[styles.hero, style]}>{mapView}{overlay}</View> : mapView}
    <View style={[styles.controls, hero ? styles.heroControls : null]}>
      <Text style={styles.status} accessibilityLiveRegion="polite">{area.status}</Text>
      {/* After a permanent refusal the system prompt never shows again, so a
          "Locate me" that only re-asks would do nothing. Offer the one path
          that still works: the app's own page in system Settings. */}
      {area.blocked
        ? <Button label="Open settings" icon="settings-outline" variant="ghost" onPress={() => { Linking.openSettings().catch(() => {}); }} accessibilityHint="Opens MovenRun in your phone settings so you can allow location." />
        : <Button label="Locate me" icon="locate-outline" variant="ghost" loading={area.busy} onPress={() => void area.locate()} accessibilityHint="Uses one foreground location fix to center this map. Does not start a workout." />}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  map: { flex: 1, minHeight: 250 },
  hero: { overflow: "hidden", borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  heroMap: { flex: 1, borderRadius: 0 },
  heroControls: { paddingHorizontal: spacing.lg },
  controls: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" },
  status: { ...type.caption, color: colors.textDim, flexShrink: 1 },
});
