import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { avatar, colors, glow, ink, radius, shadows, softTint, spacing, type } from "@/theme";
import type { IoniconName } from "@/types";
import { ScalePress } from "./ScalePress";
import { tapFeedback } from "@/lib/haptics";
import { isFeatureInRelease } from "@/lib/releaseScope";

/**
 * Five-destination floating bottom navigation: Home · Territory · Move · Clubs
 * · Profile, with Move as the elevated primary center action.
 *
 * Home / Clubs / Profile are real tab screens (their routes and deep links are
 * unchanged). Territory and Move are push destinations to the existing
 * `/territory/map` and `/move` routes — so nothing was relocated and every
 * existing route keeps working. Active state tracks the three tab screens; the
 * push destinations never claim the active state.
 *
 * Clubs is a deferred feature in the Play v1 release scope (see
 * `lib/releaseScope.ts`), so its slot is only rendered when that feature ships;
 * until then the bar is Home · Territory · Move · Profile.
 */

/** Tab-screen route names, in navigator order. */
type TabName = "index" | "clubs" | "profile";

export function MovenTabBar({ state, navigation }: BottomTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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

  const push = (path: "/territory/map" | "/move") => {
    tapFeedback();
    router.push(path);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
    >
      <View style={styles.bar}>
        <TabButton
          label="Home"
          icon={activeName === "index" ? "home" : "home-outline"}
          active={activeName === "index"}
          onPress={() => goTab("index")}
        />
        <TabButton
          label="Territory"
          isTab={false}
          icon="map-outline"
          active={false}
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
        ) : null}
        <TabButton
          label="Profile"
          icon={activeName === "profile" ? "person" : "person-outline"}
          active={activeName === "profile"}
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
  const color = active ? ink.blue : colors.textDim;
  return (
    <ScalePress
      to={0.9}
      onPress={onPress}
      style={[styles.tab, active && styles.tabActive]}
      accessibilityRole={isTab ? "tab" : "button"}
      selected={isTab ? active : undefined}
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={22} color={color} />
      <Text style={[styles.tabLabel, { color, fontWeight: active ? "700" : "600" }]}>{label}</Text>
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
        accessibilityRole="button"
        accessibilityLabel="Move — start a movement session"
      >
        <Ionicons name="navigate" size={24} color={colors.surface} />
      </ScalePress>
      <Text style={styles.moveLabel}>Move</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    backgroundColor: "transparent",
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 66,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.float,
  },
  tab: {
    flex: 1,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  tabActive: { backgroundColor: softTint(colors.primary) },
  tabLabel: { ...type.caption, fontSize: 10.5, textAlign: "center", flexShrink: 1 },
  moveSlot: { flex: 1, minWidth: 56, alignItems: "center", justifyContent: "center" },
  moveButton: { ...avatar(58), marginTop: -26, backgroundColor: ink.green, borderWidth: 4, borderColor: colors.surface, ...glow(colors.accent) },
  moveLabel: {
    ...type.caption,
    fontSize: 10.5,
    fontWeight: "700",
    color: ink.green,
    marginTop: 2,
  },
});
