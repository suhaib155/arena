import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AreaMap } from "@/components/AreaMap";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ZoneSheet } from "@/components/ZoneSheet";
import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { DisplayHeading } from "@/components/DisplayHeading";
import { MeterRow } from "@/components/MeterRow";
import { GameBadge } from "@/components/GameBadge";
import { colors, ink, palette, pressFade, selectionRing, spacing, type } from "@/theme";
import { useGameStore } from "@/store/useGameStore";
import { HEALTH_LABEL } from "@/lib/territory";
import { buildTerritoryOverview } from "@/lib/territoryMap";
import { tapFeedback } from "@/lib/haptics";

export default function TerritoryMapScreen() {
  const router = useRouter();
  const zones = useGameStore(s => s.zones);
  const hydrated = useGameStore(s => s._hydrated);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const overview = useMemo(() => buildTerritoryOverview(zones, Date.now()), [zones]);
  const selected = overview.cells.find(cell => cell.zone.id === selectedId);
  const atRisk = overview.atRisk + overview.contestedPreview + overview.dormant;

  return <Screen>
    <ScreenHeader title="My map" />
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* The real map leads, as in the Routes design; the words sit under it. */}
      <AreaMap style={styles.map} />
      <DisplayHeading eyebrow="YOUR MAP" title="Your routes and loops." trailing={<GameBadge icon="map-outline" tone="green" size={40} />} />
      {overview.cells.length > 0 ? <View style={styles.zoneList} accessibilityRole="list">
        {overview.cells.map(cell => <Pressable
          key={cell.zone.id}
          accessibilityRole="button"
          accessibilityState={{ selected: cell.zone.id === selectedId }}
          accessibilityLabel={`${cell.zone.name}, preview, ${HEALTH_LABEL[cell.status.health]}`}
          onPress={() => { tapFeedback(); setExpanded(false); setSelectedId(cell.zone.id === selectedId ? null : cell.zone.id); }}
          style={pressFade([styles.zoneRow, selectionRing(cell.zone.id === selectedId, palette.pulseGreen)])}
        >
          <Text style={styles.zoneName}>{cell.zone.name}</Text>
          <Text style={styles.zoneHealth}>{HEALTH_LABEL[cell.status.health]}</Text>
        </Pressable>)}
      </View> : null}
      {selected ? <ZoneSheet
        zoneName={selected.zone.name}
        statusLabel={`Preview · ${HEALTH_LABEL[selected.status.health]}`}
        statusColor={palette.pulseGreen}
        activity="Your recorded progress"
        actionLabel="View place"
        onAction={() => router.push({ pathname: "/zone/[id]", params: { id: selected.zone.id } })}
        expanded={expanded}
        onToggle={() => setExpanded(value => !value)}
        onClose={() => setSelectedId(null)}
        meters={[
          { label: "Control", value: selected.status.control, color: palette.forest },
          { label: "Defence", value: selected.status.defense, color: palette.pulseGreen },
        ]}
      /> : <View style={styles.context}>
        <MeterRow items={[{ value: overview.total, label: "Places", tone: "green" }, { value: atRisk, label: "Need a visit", tone: "gold" }]} />
        <Text style={styles.body}>{!hydrated ? "Loading your progress…" : overview.total ? "Choose a place to see its progress." : "Your first mark starts with a move."}</Text>
        <Button label="Start Move" icon="walk-outline" onPress={() => router.push("/move")} />
      </View>}
      <Button label="How my map works" variant="ghost" icon="help-circle-outline" onPress={() => router.push({ pathname: "/help", params: { topic: "territory" } })} />
    </ScrollView>
    {hydrated ? <FirstTimeGuide topic="territory" /> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: spacing.sm },
  kicker: { ...type.kicker, color: ink.green },
  title: { ...type.title, marginTop: spacing.xs },
  preview: { ...type.caption, color: ink.green },
  map: { minHeight: 410 },
  context: { gap: spacing.sm },
  zoneList: { gap: spacing.sm },
  zoneRow: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, paddingHorizontal: spacing.md, borderRadius: 16, backgroundColor: colors.surface },
  zoneName: { ...type.body, flexShrink: 1 },
  zoneHealth: { ...type.caption, color: ink.green },
  stats: { flexDirection: "row", gap: spacing.lg },
  stat: { flex: 1, gap: spacing.xs },
  number: { ...type.display, lineHeight: 42, includeFontPadding: true },
  label: { ...type.caption },
  body: { ...type.body, color: colors.textDim },
});
