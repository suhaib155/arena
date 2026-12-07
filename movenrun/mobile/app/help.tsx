import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/Button";
import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { HowLoopsCard } from "@/components/HowLoopsCard";
import { LegalLinks } from "@/components/LegalAcceptance";
import { EDUCATION_TOPICS, type EducationTopic } from "@/lib/education";
import { colors, radius, shadows, spacing, type } from "@/theme";
import { DisplayHeading } from "@/components/DisplayHeading";
import { isFeatureInRelease } from "@/lib/releaseScope";

export default function HelpScreen() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const initial = EDUCATION_TOPICS.find(value => value === topic) ?? null;
  const [replay, setReplay] = useState<EducationTopic | null>(initial);
  return <Screen>
    <ScreenHeader title="Help" />
    <ScrollView contentContainerStyle={styles.content}>
      <DisplayHeading eyebrow="Help" title="How it" accent="works." accentTone="blue" />
      <HowLoopsCard />
      <Button label="Territory guide" icon="map-outline" variant="secondary" onPress={() => setReplay("territory")} />
      {isFeatureInRelease("deeds") ? <Button label="Deeds guide" icon="albums-outline" variant="secondary" onPress={() => setReplay("deeds")} /> : null}
      {isFeatureInRelease("clubs") ? <Button label="Clubs guide" icon="people-outline" variant="secondary" onPress={() => setReplay("clubs")} /> : null}
      <View style={styles.card}>
        <Text style={styles.heading}>Quest rewards</Text>
        <Text style={styles.body}>Finish the timer to earn XP, once per quest each day.</Text>
      </View>
      <LegalLinks />
    </ScrollView>
    {replay ? <FirstTimeGuide key={replay} topic={replay} replay onClose={() => setReplay(null)} /> : null}
  </Screen>;
}
const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingVertical: spacing.lg }, title: { ...type.title }, heading: { ...type.heading }, body: { ...type.body },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm, ...shadows.card },
});
