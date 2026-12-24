import { StyleSheet, Text, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { colors, fonts, iconTile, palette, spacing } from "@/theme";
import type { IoniconName } from "@/types";
import { ScalePress } from "./ScalePress";
import { tapFeedback } from "@/lib/haptics";
import { isFeatureInRelease } from "@/lib/releaseScope";

/**
 * Bottom navigation: Play · Map · Move · Medals · Me, docked to the bottom
 * edge, with Move as the raised centre action.
 *
 * Play / Clubs / Me are real tab screens (their routes and deep links are
 * unchanged). Map, Move and Medals are push destinations to the existing
 * `/territory/map`, `/move` and `/collections` routes — so nothing was
 * relocated and every existing route keeps working. Active state tracks the
 * tab screens; the push destinations never claim it.
 *
 * Clubs is a deferred feature in the Play v1 release scope (see
 * `lib/releaseScope.ts`). When it ships it takes the slot Medals holds now, and
 * Medals stays one tap away under Me, so Move is always the true centre.
 */

/** Tab-screen route names, in navigator order. */
type TabName = "index" | "clubs" | "profile";

export function MovenTabBar({ state, navigation }: BottomTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /* Map is a pushed route, so it claims the active state from the path rather
     than from the tab state. */
  const onMap = usePathname().startsWith("/territory");
  const activeName = state.routes[state.index]?.name as TabName | undefined;

  const goTab = (name: TabName) => {
    const target = state.routes.find((r) => r.name === name);
    const isFocused = activeName === name;
    const event = navigation.emit({
      type: "tabPress",
      target: target?.key ?? name,
      canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      tapFeedback();
      navigation.navigate(name);
    }
  };

  const push = (path: "/territory/map" | "/move" | "/collections") => {
    tapFeedback();
    router.push(path);
  };

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <TabButton
          label="Play"
          icon={activeName === "index" && !onMap ? "home" : "home-outline"}
          active={activeName === "index" && !onMap}
          onPress={() => goTab("index")}
        />
        <TabButton
          label="Map"
          isTab={false}
          icon={onMap ? "map" : "map-outline"}
          active={onMap}
          onPress={() => push("/territory/map")}
        />

        <MoveButton onPress={() => push("/move")} />

        {isFeatureInRelease("clubs") ? (
          <TabButton
            label="Clubs"
            icon={activeName === "clubs" ? "people" : "people-outline"}
            active={activeName === "clubs"}
            onPress={() => goTab("clubs")}
          />
        ) : (
          <TabButton label="Medals" isTab={false} icon="ribbon-outline" active={false} onPress={() => push("/collections")} />
        )}
        <TabButton
          label="Me"
          icon={activeName === "profile" && !onMap ? "person" : "person-outline"}
          active={activeName === "profile" && !onMap}
          onPress={() => goTab("profile")}
        />
      </View>
    </View>
  );
}

function TabButton({
  label,
  icon,
  active,
  onPress,
  isTab = true,
}: {
  label: string;
  icon: IoniconName;
  active: boolean;
  onPress: () => void;
  isTab?: boolean;
}) {
  const color = active ? colors.primary : colors.textDim;
  return (
    <ScalePress
      to={0.9}
      onPress={onPress}
      style={styles.tab}
      accessibilityRole={isTab ? "tab" : "button"}
      selected={isTab ? active : undefined}
      accessibilityLabel={label}
    >
      {/* Remounted when it changes: Android keeps square corners on a view that
          only gains its fill later. */}
      <View key={active ? "on" : "off"} style={[styles.glyph, active ? styles.glyphActive : null]}>
        <Ionicons name={icon} size={23} color={color} />
      </View>
      <Text style={[styles.tabLabel, { color, fontFamily: active ? fonts.bold : fonts.regular }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
    </ScalePress>
  );
}

function MoveButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.moveSlot}>
      <ScalePress
        to={0.92}
        onPress={onPress}
        style={styles.moveButton}
        edge={{ color: colors.actionEdge, depth: 6 }}
        accessibilityRole="button"
        accessibilityLabel="Move — start a movement session"
      >
        <Ionicons name="walk" size={34} color={colors.onAction} />
      </ScalePress>
      <Text style={[styles.tabLabel, styles.moveLabel]} numberOfLines={1} maxFontSizeMultiplier={1.3}>Move</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingTop: 6,
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.edge,
  },
  tab: { flex: 1, minWidth: 44, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 2 },
  glyph: { width: 52, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  glyphActive: { backgroundColor: palette.mint },
  tabLabel: { fontSize: 12, lineHeight: 16, textAlign: "center" },
  moveSlot: { flex: 1.15, minWidth: 72, alignItems: "center", justifyContent: "flex-end" },
  moveButton: { ...iconTile(72), marginTop: -34, backgroundColor: colors.action },
  moveLabel: { fontFamily: fonts.bold, color: colors.primary, marginTop: 1, marginBottom: 2 },
});
