import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { EmptyState } from "@/components/EmptyState";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { IconTile } from "@/components/IconTile";
import { PageFoot } from "@/components/PageFoot";
import { PageHero } from "@/components/PageHero";
import { ScalePress } from "@/components/ScalePress";
import { Screen } from "@/components/Screen";
import { StatStrip } from "@/components/StatStrip";
import { colors, palette, radius, shadows, softTint, spacing, tones, type } from "@/theme";
import { useGameStore, useStreak } from "@/store/useGameStore";
import { getLocalDateKey } from "@/lib/date";
import {
  buildTerritoryAlerts,
  type AlertAction,
  type AlertSeverity,
  type TerritoryAlert,
} from "@/lib/territoryAlerts";
import type { ToneName } from "@/theme";
import type { IoniconName } from "@/types";
import { tapFeedback } from "@/lib/haptics";

/**
 * Alert severity is domain vocabulary and stays here; the paint it resolves to
 * is not, and no longer does. Note `info` in particular: it used to write its
 * label in `palette.forest`, the *brand* hue, at 4.56:1 on a white card but
 * only 4.34:1 on the page and 4.19:1 on its own chip — the one severity that
 * had never been given a hand-mixed readable variant. Going through `tones`
 * fixes that without this screen having to know it was broken.
 */
const SEVERITY: Record<AlertSeverity, { label: string; tone: ToneName }> = {
  urgent: { label: "Urgent", tone: "urgent" },
  caution: { label: "Caution", tone: "caution" },
  info: { label: "Info", tone: "info" },
  success: { label: "Healthy", tone: "positive" },
};

const CATEGORY_ICON: Record<TerritoryAlert["category"], IoniconName> = {
  defend: "walk-outline",
  fortify: "shield-outline",
  dormant: "time-outline",
  healthy: "shield-checkmark-outline",
  progress: "flag-outline",
};

/**
 * Territory Alerts — local, in-app reminders derived from zone state. No push
 * notifications, permissions, background tasks, backend, chain, or GPS. Alerts
 * are suggestions and gate nothing.
 */
export default function TerritoryAlertsScreen() {
  const router = useRouter();
  const zones = useGameStore((s) => s.zones);
  const streak = useStreak();
  const lastActiveDay = useGameStore((s) => s.lastActiveDay);

  const summary = useMemo(
    () =>
      buildTerritoryAlerts({
        zones,
        streak,
        movedToday: lastActiveDay === getLocalDateKey(),
      }),
    [zones, streak, lastActiveDay],
  );

  const go = (alert: TerritoryAlert) => {
    tapFeedback();
    const action: AlertAction = alert.action;
    if (action === "zone" && alert.zoneId) {
      router.push({ pathname: "/zone/[id]", params: { id: alert.zoneId } });
    } else if (action === "map") {
      router.push("/territory/map");
    } else if (action === "move") {
      router.push("/move");
    } else {
      router.dismissAll();
    }
  };

  const calm = summary.urgent === 0 && summary.caution === 0;

  return (
    <Screen edgeTop={false} edgeBottom={false} nightTop style={styles.page}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <PageHero
          title="Alerts"
          headline={calm ? "All calm out there." : "Your places need you."}
          detail={summary.topAction ? `Next: ${summary.topAction.title}` : "You are up to date."}
          art="bell"
        >
          <StatStrip
            onNight
            stats={[
              { value: `${summary.urgent}`, label: "urgent", tint: summary.urgent > 0 ? palette.heatCoral : undefined },
              { value: `${summary.caution}`, label: "soon", tint: summary.caution > 0 ? palette.sun : undefined },
              { value: `${summary.positive}`, label: "healthy", tint: summary.positive > 0 ? palette.progressGreen : undefined },
            ]}
          />
        </PageHero>

        <View style={styles.body}>
          {calm && summary.alerts.every((a) => a.severity === "success") ? (
            <FadeSlideIn delay={STAGGER_MS}>
              <EmptyState
                icon="shield-checkmark-outline"
                title="Your ground is calm"
                message="Nothing needs you right now. A walk still adds XP and new places."
                actionLabel="Open my map"
                onAction={() => {
                  tapFeedback();
                  router.push("/territory/map");
                }}
              />
            </FadeSlideIn>
          ) : (
            summary.alerts.map((a, i) => (
              <FadeSlideIn key={a.id} delay={STAGGER_MS * (1 + Math.min(i, 6))}>
                <AlertRow alert={a} onPress={() => go(a)} />
              </FadeSlideIn>
            ))
          )}
          <Text style={styles.note}>
            Alerts live inside the app. MovenRun does not send notifications.
          </Text>
        </View>
        <PageFoot />
      </ScrollView>
    </Screen>
  );
}

/** Reminders share a category; what they open tells them apart. */
function alertIcon(alert: TerritoryAlert): IoniconName {
  if (alert.id === "streak") return "flame-outline";
  return alert.action === "map" ? "map-outline" : CATEGORY_ICON[alert.category];
}

function AlertRow({ alert, onPress }: { alert: TerritoryAlert; onPress: () => void }) {
  const sev = SEVERITY[alert.severity];
  const tone = tones[sev.tone];
  return (
    <ScalePress
      to={0.98}
      onPress={onPress}
      style={styles.alert}
      accessibilityRole="button"
      accessibilityLabel={`${sev.label}. ${alert.title}. ${alert.description}`}
      accessibilityHint={alert.ctaLabel}
    >
      <IconTile icon={alertIcon(alert)} tint={tone.core} size={56} />
      <View style={styles.alertBody}>
        <View style={[styles.chip, { backgroundColor: softTint(tone.core) }]}>
          <Text style={[styles.chipText, { color: tone.ink }]}>{sev.label}</Text>
        </View>
        <Text style={styles.alertTitle}>{alert.title}</Text>
        <Text style={styles.alertText}>{alert.description}</Text>
        <Text style={styles.alertCta}>{alert.ctaLabel}</Text>
      </View>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  body: { paddingHorizontal: spacing.lg, gap: spacing.md },
  alert: {
    flexDirection: "row",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.card,
  },
  alertBody: { flex: 1, gap: 2 },
  chip: { alignSelf: "flex-start", borderRadius: radius.pill, paddingVertical: 2, paddingHorizontal: spacing.sm, marginBottom: 2 },
  chipText: { ...type.captionStrong },
  alertTitle: { ...type.heading },
  alertText: { ...type.caption, fontSize: 14, lineHeight: 20 },
  alertCta: { ...type.captionStrong, fontSize: 14, color: colors.primary, marginTop: spacing.xs },
  note: { ...type.caption, textAlign: "center", paddingTop: spacing.sm },
});
