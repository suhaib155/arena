import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AreaMap } from "@/components/AreaMap";
import { Button } from "@/components/Button";
import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { MapGuideCard } from "@/components/guide/MapGuideCard";
import { MeterRow } from "@/components/MeterRow";
import { GameBadge } from "@/components/GameBadge";
import { SectionHeader } from "@/components/SectionHeader";
import { colors, pressFade, radius, spacing, tones, type, type ToneName } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { HEALTH_LABEL, type ZoneHealth } from "@/lib/territory";
import { buildTerritoryOverview } from "@/lib/territoryMap";
import { tapFeedback } from "@/lib/haptics";

/** The same colours the place page and the alerts use for each state. */
const HEALTH_TONE: Record<ZoneHealth, ToneName> = {
  yours: "positive",
  atRisk: "urgent",
  contestedPreview: "urgent",
  dormant: "urgent",
};

export default function TerritoryMapScreen() {
  const router = useRouter();
  const zones = useGameStore(s => s.zones);
  const hydrated = useGameStore(s => s._hydrated);
  const [guide, setGuide] = useState(false);
  const overview = useMemo(() => buildTerritoryOverview(zones, Date.now()), [zones]);
  const atRisk = overview.atRisk + overview.contestedPreview + overview.dormant;

  return <Screen>
    <ScreenHeader title="My map" />
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* The real map leads, as in the Routes design; the words sit under it. */}
      <AreaMap style={styles.map} />
      <SectionHeader title={overview.total > 0 ? "Your places" : "Your routes and loops"} trailing={overview.total > 0 ? `${overview.total}` : undefined} />
      {overview.cells.length > 0 ? <View style={styles.zoneList} accessibilityRole="list">
        {overview.cells.map(cell => <Pressable
          key={cell.zone.id}
          accessibilityRole="button"
          accessibilityHint="Opens this place"
          accessibilityLabel={`${cell.zone.name}, preview, ${HEALTH_LABEL[cell.status.health]}`}
          onPress={() => { tapFeedback(); router.push({ pathname: "/zone/[id]", params: { id: cell.zone.id } }); }}
          style={pressFade(styles.zoneRow)}
        >
          <GameBadge icon="flag-outline" size={44} />
          <View style={styles.zoneWords}>
            <Text style={styles.zoneName}>{cell.zone.name}</Text>
            <Text style={[styles.zoneHealth, { color: tones[HEALTH_TONE[cell.status.health]].ink }]}>{HEALTH_LABEL[cell.status.health]}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </Pressable>)}
      </View> : null}
      <View style={styles.context}>
        <MeterRow items={[{ value: overview.total, label: "Places", tone: "green" }, { value: atRisk, label: "Need a visit", tone: "gold" }]} />
        <Text style={styles.body}>{!hydrated ? "Loading your progress…" : overview.total ? "Choose a place to see its progress." : "Your first mark starts with a move."}</Text>
        <Button label="Start Move" icon="walk" onPress={() => router.push("/move")} />
      </View>
      <MapGuideCard onPress={() => { tapFeedback(); setGuide(true); }} />
    </ScrollView>
    {guide
      ? <FirstTimeGuide key="replay" topic="territory" replay onClose={() => setGuide(false)} />
      : hydrated ? <FirstTimeGuide topic="territory" /> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: spacing.lg, paddingBottom: spacing.xl },
  map: { minHeight: 440 },
  context: { gap: spacing.md },
  zoneList: { gap: spacing.sm },
  zoneRow: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surface },
  zoneWords: { flex: 1, gap: 1 },
  zoneName: { ...type.heading, fontSize: 17 },
  zoneHealth: { ...type.captionStrong },
  body: { ...type.body },
});
