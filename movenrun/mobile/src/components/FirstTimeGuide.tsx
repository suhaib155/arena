import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { AccessibilityInfo, findNodeHandle, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { setStatusBarStyle } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useEducation } from "@/hooks/useEducation";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { education } from "@/services/education";
import type { EducationTopic } from "@/lib/education";
import type { IoniconName } from "@/types";
import { colors, radius, spacing, type } from "@/theme";
import { Button } from "./Button";
import { GameBadge } from "./GameBadge";
import { MapGuide } from "./guide/MapGuide";

interface Step { title: string; detail: string; icon: IoniconName }
/** The map has its own guide, played instead of read (`guide/MapGuide.tsx`). */
const GUIDES: Record<Exclude<EducationTopic, "territory">, { title: string; steps: Step[] }> = {
  deeds: { title: "Discover Deeds", steps: [
    { title: "Explore the collection", detail: "Each Deed highlights a territory story.", icon: "albums-outline" },
    { title: "See its progress", detail: "Open a card to see the place behind it.", icon: "map-outline" },
    { title: "Watch it grow", detail: "Deeds are previews. Ownership and minting are not available.", icon: "lock-closed-outline" },
  ] },
  clubs: { title: "Move together", steps: [
    { title: "Choose a club", detail: "Find a club identity that fits your style.", icon: "people-outline" },
    { title: "Explore its territory", detail: "See your club’s territory preview and your contributions.", icon: "map-outline" },
    { title: "Keep showing up", detail: "Your movement builds your progress. Live club competition is coming later.", icon: "footsteps-outline" },
  ] },
};

/** The short sheet of the guides that are still only read. */
function ReadSheet({ topic, step, onNext, onClose, heading }: {
  topic: Exclude<EducationTopic, "territory">; step: number; onNext(): void; onClose(): void; heading: RefObject<Text | null>;
}) {
  const insets = useSafeAreaInsets();
  const { title, steps } = GUIDES[topic];
  const last = step >= steps.length - 1;
  const current = steps[Math.min(step, steps.length - 1)];
  return <View style={[styles.overlay, { paddingTop: insets.top + spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
    <ScrollView style={styles.sheet} contentContainerStyle={styles.content} bounces={false}
      accessibilityViewIsModal importantForAccessibility="yes">
      <Text style={styles.kicker}>{title} · {Math.min(step, steps.length - 1) + 1}/{steps.length}</Text>
      <View style={styles.art}><GameBadge icon={current.icon} size={132} /></View>
      <Text ref={heading} accessible accessibilityRole="header" style={styles.title}>{current.title}</Text>
      <Text style={styles.detail}>{current.detail}</Text>
      <Button label={last ? "Let’s move" : "Next"} onPress={last ? onClose : onNext} />
      <Button label="Close guide" variant="ghost" onPress={onClose} />
    </ScrollView>
  </View>;
}

/** Replay is intentional; automatic presentations are claimed only once after hydration. */
export function FirstTimeGuide({ topic, replay = false, onClose }: {
  topic: EducationTopic; replay?: boolean; onClose?: () => void;
}) {
  const state = useEducation();
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [step, setStep] = useState(0);
  const heading = useRef<Text>(null);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); setVisible(false); };
  }, []));
  useEffect(() => {
    if (!state.hydrated || !focused) return;
    if (replay || education.claimAutomatic(topic)) {
      setStep(0);
      // Android copies the status bar style once, when the sheet opens, so the
      // night guide needs light icons before that.
      if (topic === "territory") setStatusBarStyle("light");
      setVisible(true);
      void education.markSeen(topic);
    }
  }, [state.hydrated, focused, topic, replay]);
  const close = () => { setVisible(false); onClose?.(); };
  const focusHeading = () => {
    const target = findNodeHandle(heading.current);
    if (target) AccessibilityInfo.setAccessibilityFocus(target);
  };
  useEffect(() => { if (visible) focusHeading(); }, [step]);
  return <Modal visible={visible} transparent animationType={reducedMotion ? "none" : "fade"}
    statusBarTranslucent onRequestClose={close} onShow={focusHeading}>
    {topic === "territory"
      ? <MapGuide heading={heading} onClose={close} onStart={() => { close(); router.push("/move"); }} />
      : <ReadSheet topic={topic} step={step} heading={heading} onNext={() => setStep(value => value + 1)} onClose={close} />}
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", paddingHorizontal: spacing.lg, backgroundColor: "rgba(6,42,30,0.72)" },
  sheet: { flexGrow: 0, backgroundColor: colors.surface, borderRadius: radius.xl },
  content: { padding: spacing.lg, gap: spacing.md }, kicker: { ...type.kicker, textAlign: "center" },
  art: { alignSelf: "center" },
  title: { ...type.display, fontSize: 30, lineHeight: 34, textAlign: "center" }, detail: { ...type.body, textAlign: "center", marginBottom: spacing.md },
});
