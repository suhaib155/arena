import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { ConsentSheet } from "@/components/ConsentSheet";
import { useEducation } from "@/hooks/useEducation";
import { legalUnanswered } from "@/lib/education";
import { IconTile } from "@/components/IconTile";
import { SkyScene } from "@/components/SkyScene";
import { UnfinishedWalkCard } from "@/components/UnfinishedWalkCard";
import { ReadinessChip } from "@/components/ReadinessChip";
import { FadeSlideIn, STAGGER_MS } from "@/components/FadeSlideIn";
import { colors, iconTile, radius, shadows, spacing, tones, type, type Tone } from "@/theme";
import {
  getForegroundPermissionStatus,
  hasLocationServices,
  requestForegroundPermission,
} from "@/services/moveTracker";
import { resolveReadiness, type PermissionStatus } from "@/lib/moveReadiness";
import { SCREEN_ON_FACT } from "@/lib/screenAwake";
import type { ReadinessTone } from "@/components/ReadinessChip";
import type { IoniconName } from "@/types";
import { tapFeedback } from "@/lib/haptics";

const TONE: Record<ReadinessTone, Tone> = {
  neutral: tones.neutral,
  ok: tones.positive,
  ready: tones.positive,
  warning: tones.caution,
  danger: tones.urgent,
};

/**
 * Pre-session readiness. Determines honest location state (permission +
 * services) and shows exactly what's wrong and what to do next — it never
 * claims "ready" unless permission is actually granted. The real permission
 * request and the demo fallback are unchanged; a demo route stays clearly
 * labelled and is never saved as progress.
 */
export default function MoveStartScreen() {
  const router = useRouter();
  const [permission, setPermission] = useState<PermissionStatus>("checking");
  const [servicesOn, setServicesOn] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [preciseRefused, setPreciseRefused] = useState(false);

  const refresh = useCallback(async () => {
    const [status, services] = await Promise.all([
      getForegroundPermissionStatus(),
      hasLocationServices(),
    ]);
    setPermission(status);
    setServicesOn(services);
  }, []);

  // Re-check whenever the screen regains navigation focus.
  useFocusEffect(
    useCallback(() => {
      setPermission("checking");
      void refresh();
    }, [refresh]),
  );

  /* Returning from system Settings does not change navigation focus, so the
     focus effect above never re-ran and the screen kept saying permission was
     needed after the player had granted it. The app coming back to the
     foreground is the event that actually happens. */
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const readiness = resolveReadiness({
    permission,
    locationServicesOn: servicesOn,
    blockedReason: null,
    preciseRefused,
    online: true,
  });

  const startGps = useCallback(() => {
    tapFeedback();
    router.replace({ pathname: "/move/session", params: { mode: "gps" } });
  }, [router]);

  const requestPermission = useCallback(async () => {
    tapFeedback();
    setRequesting(true);
    const granted = await requestForegroundPermission();
    const precise = granted && (await getForegroundPermissionStatus()) !== "approximate";
    setRequesting(false);
    if (precise) {
      router.replace({ pathname: "/move/session", params: { mode: "gps" } });
    } else {
      if (permission === "approximate") setPreciseRefused(true);
      await refresh();
    }
  }, [permission, refresh, router]);

  const openSettings = useCallback(() => {
    tapFeedback();
    Linking.openSettings().catch(() => {});
  }, []);

  const demo = useCallback(() => {
    if (!__DEV__) return;
    tapFeedback();
    router.replace({ pathname: "/move/session", params: { mode: "demo" } });
  }, [router]);

  /* A phone that finished first run before the age question existed is asked
     once here, before its next move. */
  const unanswered = legalUnanswered(useEducation());
  const [asking, setAsking] = useState(false);

  const onPrimary = () => {
    if (unanswered) {
      tapFeedback();
      setAsking(true);
      return undefined;
    }
    return act();
  };

  const act = () => {
    switch (readiness.kind) {
      case "ready":
        return startGps();
      case "permission-required":
        return requestPermission();
      case "precise-required":
        return preciseRefused ? openSettings() : requestPermission();
      case "permission-denied":
      case "location-unavailable":
        return openSettings();
      default:
        return undefined;
    }
  };

  const tone = TONE[readiness.tone];

  return (
    <Screen>
      <ScreenHeader
        title="Start a move"
        action="dismiss"
        trailing={
          <ReadinessChip
            icon={readiness.icon as IoniconName}
            label={readinessChipLabel(readiness.kind)}
            tone={readiness.tone}
          />
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <UnfinishedWalkCard />
        {/* Activity context — one supported movement session (foreground GPS) */}
        <SkyScene style={styles.scene}>
          <Art name="shoe" size={210} style={styles.sceneArt} />
        </SkyScene>
        <View style={styles.intro}>
          <Text style={styles.question} accessibilityRole="header">How will you move?</Text>
          <Text style={styles.questionSub}>Walk or run at your own pace. Both count the same.</Text>
        </View>

        {/* Readiness — honest state, what it means, what to do */}
        <FadeSlideIn delay={STAGGER_MS}>
          <View style={styles.readyCard}>
            <View style={[styles.readyIcon, { backgroundColor: tone.tint }]}>
              <Ionicons name={readiness.icon as IoniconName} size={26} color={tone.ink} />
            </View>
            <View style={styles.readyBody}>
              <Text style={styles.readyTitle}>{readiness.title}</Text>
              <Text style={styles.readyMsg}>{readiness.message}</Text>
              {readiness.offlineNote ? <Text style={styles.readyMsg}>{readiness.offlineNote}</Text> : null}
            </View>
          </View>
        </FadeSlideIn>

        {/* Privacy facts — kept honest, compact */}
        <FadeSlideIn delay={STAGGER_MS * 2}>
          <View style={styles.facts}>
            <Fact icon="phone-portrait-outline" title="Keep your screen on" text={SCREEN_ON_FACT} />
            <Fact icon="lock-closed-outline" title="Only while the app is open" text="No background tracking" />
            <Fact
              icon="shield-checkmark-outline"
              title="Private until you save"
              text="Signed in, saving sends the route to verify it"
            />
          </View>
        </FadeSlideIn>
      </ScrollView>

      <ConsentSheet visible={asking} onClose={() => setAsking(false)} onAgreed={() => { setAsking(false); void act(); }} />

      {/* One bottom-anchored primary action */}
      <View style={styles.footer}>
        <Button
          label={readiness.primaryLabel}
          icon={
            readiness.canStartGps
              ? "walk"
              : readiness.kind === "permission-required"
                ? "navigate"
                : undefined
          }
          onPress={onPrimary}
          loading={requesting || readiness.kind === "checking"}
          disabled={readiness.kind === "checking"}
        />
        {__DEV__ && readiness.offerDemo ? (
          <Button label="Not now — try a demo route" variant="ghost" onPress={demo} />
        ) : null}
      </View>
    </Screen>
  );
}

function readinessChipLabel(kind: ReturnType<typeof resolveReadiness>["kind"]): string {
  switch (kind) {
    case "ready":
      return "Ready";
    case "checking":
      return "Checking…";
    case "permission-required":
      return "Allow needed";
    case "permission-denied":
      return "Location off";
    case "precise-required":
      return "Rough only";
    case "location-unavailable":
      return "Unavailable";
    default:
      return "Blocked";
  }
}

function Fact({ icon, title, text }: { icon: IoniconName; title: string; text: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${title}. ${text}`}>
      <IconTile icon={icon} size={46} />
      <View style={styles.factBody}>
        <Text style={styles.factTitle}>{title}</Text>
        <Text style={styles.factText}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: spacing.lg },
  scene: { height: 196, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" },
  sceneArt: { marginTop: 6 },
  intro: { gap: spacing.xs },
  question: { ...type.display },
  questionSub: { ...type.body },
  readyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  readyIcon: { ...iconTile(52) },
  readyBody: { flex: 1, gap: 2 },
  readyTitle: { ...type.heading, fontSize: 17 },
  readyMsg: { ...type.caption },
  facts: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, ...shadows.card },
  fact: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 68, paddingVertical: spacing.sm },
  factBody: { flex: 1, gap: 1 },
  factTitle: { ...type.heading, fontSize: 16 },
  factText: { ...type.caption },
  footer: { paddingVertical: spacing.md, gap: spacing.xs },
});
