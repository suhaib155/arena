import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { PageFoot } from "@/components/PageFoot";
import { Screen } from "@/components/Screen";
import { IconTile } from "@/components/IconTile";
import { NavRow } from "@/components/NavRow";
import { PageHero } from "@/components/PageHero";
import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { MapGuideCard } from "@/components/guide/MapGuideCard";
import { LegalLinks } from "@/components/LegalAcceptance";
import { EDUCATION_TOPICS, type EducationTopic } from "@/lib/education";
import { colors, radius, shadows, spacing, type } from "@/theme";
import { isFeatureInRelease } from "@/lib/releaseScope";
import type { IoniconName } from "@/types";

export default function HelpScreen() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const initial = EDUCATION_TOPICS.find(value => value === topic) ?? null;
  const [replay, setReplay] = useState<EducationTopic | null>(initial);
  return <Screen edgeTop={false} edgeBottom={false} nightTop="short" style={styles.page}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      <PageHero title="Help" headline="Find your next move." detail="Short answers, no manual." art="magnifier" />
      <View style={styles.content}>
        <MapGuideCard onPress={() => setReplay("territory")} />
        {isFeatureInRelease("deeds") ? <NavRow icon="albums-outline" title="Deeds guide" onPress={() => setReplay("deeds")} /> : null}
        {isFeatureInRelease("clubs") ? <NavRow icon="people-outline" title="Clubs guide" onPress={() => setReplay("clubs")} /> : null}
        {ANSWERS.map(({ icon, title, body }) => <View key={title} style={styles.card}>
          <IconTile icon={icon} />
          <View style={styles.answer}>
            <Text style={styles.heading}>{title}</Text>
            <Text style={styles.body}>{body}</Text>
          </View>
        </View>)}
        <LegalLinks />
      </View>
      <PageFoot />
    </ScrollView>
    {replay ? <FirstTimeGuide key={replay} topic={replay} replay onClose={() => setReplay(null)} /> : null}
  </Screen>;
}

const ANSWERS: readonly { icon: IoniconName; title: string; body: string }[] = [
  { icon: "flash-outline", title: "Quest rewards", body: "Complete the countdown to earn XP. Paused time does not count. Each quest awards XP once per day." },
  { icon: "location-outline", title: "A steady GPS line", body: "Stay outside, wait for the signal to turn green, and keep the app open while you move." },
  { icon: "shield-outline", title: "Keeping a place", body: "Defense drops a little every day. Move through the place again to bring it back up." },
];

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0 },
  scroll: { flexGrow: 1, gap: spacing.lg },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  card: { flexDirection: "row", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, ...shadows.card },
  answer: { flex: 1, gap: 2 },
  heading: { ...type.heading, fontSize: 17 },
  body: { ...type.caption, fontSize: 14, lineHeight: 20 },
});
