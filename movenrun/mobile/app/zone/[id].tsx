import { useRef, useState, useSyncExternalStore } from "react";
import { Animated, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { IconTile } from "@/components/IconTile";
import { NavRow } from "@/components/NavRow";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StatStrip } from "@/components/StatStrip";
import { XPBar } from "@/components/XPBar";
import { colors, ink, palette, radius, shadows, softTint, spacing, type } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useGameStore } from "@/store/useGameStore";
import { getLastSession, subscribeVerification } from "@/services/moveSession";
import {
  FORTIFY_DEFENSE_GAIN,
  HEALTH_LABEL,
  fortifiedToday,
  riskLabel,
  zoneStatus,
} from "@/lib/territory";
import { buildZoneCommand } from "@/lib/zoneCommand";
import type { IoniconName } from "@/types";
import { successFeedback, tapFeedback } from "@/lib/haptics";
import { isFeatureInRelease } from "@/lib/releaseScope";

function formatWhen(iso: string | null): string {
  if (!iso) return "Not yet";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    ", " +
    d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/**
 * One place: how it stands, the next thing to do for it, and its history.
 * Defend by moving through it, fortify once a day. Everything here is kept on
 * the phone.
 */
export default function ZoneDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const zone = useGameStore((s) => s.zones.find((z) => z.id === id));
  const fortifyZone = useGameStore((s) => s.fortifyZone);
  /**
   * Whether a finished session is still being held for review.
   *
   * Subscribed rather than read once. As a plain render-time read this button
   * could outlive the session it points at: the handoff is released when the
   * summary is left, and a zone screen already mounted at that moment would go
   * on offering "View route summary" for a session that no longer exists —
   * opening either an empty summary or, worse, a previous walk's.
   *
   * `subscribeVerification` already fires on both `setLastSession` and
   * `clearLastSession`, so this needs no new store, no new persistence and no
   * polling. It is the same subscription the share screen uses to notice the
   * session changing under it.
   */
  const hasSession = useSyncExternalStore(
    subscribeVerification,
    () => getLastSession() !== null,
    () => false,
  );
  const [justFortified, setJustFortified] = useState(false);

  const reducedMotion = useReducedMotion();
  const pop = useRef(new Animated.Value(1)).current;

  if (!zone) {
    return (
      <Screen>
        <ScreenHeader title="Place" />
        <View style={styles.missing}>
          <EmptyState
            icon="location-outline"
            title="Not on your map"
            message="This place isn't one of yours on this phone."
            actionLabel="Back"
            onAction={() => router.back()}
          />
        </View>
      </Screen>
    );
  }

  const status = zoneStatus(zone);
  const onCooldown = fortifiedToday(zone);
  const cmd = buildZoneCommand(zone);

  const primaryDisabled =
    cmd.action.kind === "reclaim" || (cmd.action.kind === "fortify" && onCooldown);
  const primaryLabel =
    cmd.action.kind === "fortify" && onCooldown ? "Fortified today" : cmd.action.cta;
  const onPrimary = () => {
    if (cmd.action.kind === "fortify") {
      fortify();
    } else if (cmd.action.kind === "move" || cmd.action.kind === "healthy") {
      tapFeedback();
      router.push("/move");
    }
  };

  const fortify = () => {
    tapFeedback();
    const updated = fortifyZone(zone.id);
    if (!updated) return;
    successFeedback();
    setJustFortified(true);
    if (reducedMotion) return;
    pop.setValue(0.7);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
  };

  const healthy = status.health === "yours";

  return (
    <Screen edgeTop={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* The hero names the place and never its cell id: an id means nothing
            to a player, and is location data once it leaves the screen. */}
        <PageHero
          title="Place"
          headline={zone.name}
          detail={HEALTH_LABEL[status.health]}
          picture={
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              <Art name="shield" size={120} />
            </Animated.View>
          }
        >
          <XPBar
            onNight
            progress={status.defense / 100}
            fill={healthy ? palette.progressGreen : palette.heatCoral}
            label={`Defense ${status.defense}%. Drops 12% a day until you move through again.`}
          />
        </PageHero>

        <View style={styles.body}>
          <View style={styles.card}>
            <Text style={styles.kicker}>What to do next</Text>
            <Text style={styles.cardTitle}>{cmd.action.label}</Text>
            <Text style={styles.cardText}>{cmd.strategy}</Text>
            <Button
              label={primaryLabel}
              icon={cmd.action.kind === "fortify" ? "shield" : cmd.action.kind === "reclaim" ? "time-outline" : "navigate"}
              disabled={primaryDisabled}
              onPress={onPrimary}
              style={styles.cta}
            />
            {justFortified ? (
              <Text style={styles.fortified} accessibilityLiveRegion="polite">
                Fortified. Defense is up by {FORTIFY_DEFENSE_GAIN}. You can do it again tomorrow.
              </Text>
            ) : null}
          </View>

          <StatStrip
            stats={[
              { value: `${status.control}%`, label: "control" },
              { value: riskLabel(status.risk), label: "threat", tint: status.risk >= 35 ? ink.coral : ink.green },
              { value: `×${zone.fortifyCount}`, label: "fortified" },
            ]}
          />

          <View style={styles.group}>
            <Text style={styles.section}>Its story</Text>
            <View style={styles.timeline}>
              <TimeRow icon="flag" label="Added" when={formatWhen(zone.capturedAt)} />
              <TimeRow icon="walk" label="Last defended" when={formatWhen(zone.lastDefendedAt)} />
              <TimeRow icon="shield" label="Last fortified" when={formatWhen(zone.lastFortifiedAt)} />
            </View>
          </View>

          <NavRow
            icon="map-outline"
            title="My map"
            subtitle="See every place you hold"
            onPress={() => {
              tapFeedback();
              router.push("/territory/map");
            }}
          />
          {isFeatureInRelease("deeds") ? (
            <NavRow
              icon="shapes-outline"
              title="Future deed preview"
              subtitle="Kept on this phone, no wallet"
              onPress={() => {
                tapFeedback();
                router.push("/deed-showroom");
              }}
            />
          ) : null}

          <Text style={styles.note}>
            Places are kept on this phone as a preview. They are not live ownership of land.
          </Text>
        </View>
        <PageFoot />
      </ScrollView>

      <View style={styles.footer}>
        {hasSession ? (
          <Button
            label="View route summary"
            icon="analytics-outline"
            variant="secondary"
            onPress={() => router.push("/move/summary")}
          />
        ) : null}
        <Button label="Back to Today" icon="home" variant="ghost" onPress={() => router.dismissAll()} />
      </View>
    </Screen>
  );
}

function TimeRow({ icon, label, when }: { icon: IoniconName; label: string; when: string }) {
  return (
    <View style={styles.timeRow} accessible accessibilityLabel={`${label}: ${when}`}>
      <IconTile icon={icon} size={44} />
      <Text style={styles.timeLabel}>{label}</Text>
      <Text style={styles.timeWhen}>{when}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, gap: 2, ...shadows.float },
  kicker: { ...type.kicker, color: ink.gold },
  cardTitle: { ...type.title, fontSize: 21, lineHeight: 26 },
  cardText: { ...type.caption, fontSize: 14, lineHeight: 20 },
  cta: { marginTop: spacing.md },
  fortified: {
    ...type.captionStrong,
    color: ink.green,
    textAlign: "center",
    backgroundColor: softTint(palette.pulseGreen),
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    overflow: "hidden",
  },
  group: { gap: spacing.md },
  section: { ...type.title, fontSize: 21, lineHeight: 26 },
  timeline: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, ...shadows.card },
  timeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  timeLabel: { ...type.heading, fontSize: 16, flex: 1 },
  timeWhen: { ...type.caption, fontSize: 14 },
  note: { ...type.caption, textAlign: "center", paddingHorizontal: spacing.md },
  footer: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.xs },
  missing: { flex: 1, justifyContent: "center" },
});
