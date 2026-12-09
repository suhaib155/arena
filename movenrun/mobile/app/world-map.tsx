import { useMemo, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/Button";
import { LoopShape } from "@/components/LoopShape";
import { TerritoryBoard } from "@/components/TerritoryBoard";
import { AlertStack } from "@/components/AlertStack";
import { WarBar } from "@/components/WarBar";
import { boardColors, colors, ink, playerColors, radius, spacing, type } from "@/theme";
import { SAMPLE_WORLD_AREAS } from "@/lib/worldTerritorySample";
import { viewportAreas, type GeoBox } from "@/lib/worldTerritory";
import { SAMPLE_BOARD, agoLabel, fitPath, type BoardArea } from "@/lib/territoryBoard";
import { formatAreaKm2 } from "@/lib/loopShape";
import { pressFade } from "@/lib/shape";

const WORLD: GeoBox = { minLat: -60, maxLat: 75, minLng: -180, maxLng: 180 };
const DELHI: GeoBox = { minLat: 28.4, maxLat: 28.8, minLng: 77.0, maxLng: 77.4 };

/** A random-looking colour per player, stable across renders. */
const AREA_COLOURS = [playerColors.you.color, ...playerColors.slots.map((s) => s.color)];
function colourFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AREA_COLOURS[h % AREA_COLOURS.length];
}

/** Longitude scaled by cos(latitude) so shapes keep their real proportions. */
const REF_COS = Math.cos((28.6 * Math.PI) / 180);
function project(lat: number, lng: number, view: GeoBox): [number, number] {
  return [(lng - view.minLng) * REF_COS, view.maxLat - lat];
}
function viewBoxFor(view: GeoBox): string {
  return `0 0 ${((view.maxLng - view.minLng) * REF_COS).toFixed(4)} ${(view.maxLat - view.minLat).toFixed(4)}`;
}

type Mode = "City" | "Region" | "World";
const MODES: readonly Mode[] = ["City", "Region", "World"];

/** Every held area in a wide view, each in its owner's colour. */
function Patchwork({ view }: { view: GeoBox }) {
  const areas = useMemo(() => viewportAreas(SAMPLE_WORLD_AREAS, view), [view]);
  return (
    <View style={styles.patch}>
      <Svg width="100%" height="100%" viewBox={viewBoxFor(view)} preserveAspectRatio="xMidYMid meet">
        <Rect x={-1000} y={-1000} width={4000} height={4000} fill={boardColors.land} />
        {areas.map((area) => {
          const [x0, y0] = project(area.box.maxLat, area.box.minLng, view);
          const [x1, y1] = project(area.box.minLat, area.box.maxLng, view);
          const w = Math.max(0.2, x1 - x0);
          const h = Math.max(0.2, y1 - y0);
          const color = colourFor(area.id);
          return (
            <G key={area.id} transform={`translate(${x0} ${y0}) scale(${w / 100} ${h / 100})`}>
              <Path d={area.shape} fill={color} fillOpacity={0.45} stroke={color} strokeWidth={Math.max(w, h) * 0.02}
                strokeLinejoin="round" />
            </G>
          );
        })}
      </Svg>
      <Text style={styles.patchCount}>{areas.length} areas in view</Text>
    </View>
  );
}

function AreaSheet({ area, onClose }: { area: BoardArea; onClose: () => void }) {
  const yours = area.owner.kind === "you";
  const colour = yours ? playerColors.you.color : playerColors.slots[area.owner.kind === "rival" ? area.owner.slot % playerColors.slots.length : 0].color;
  const status = yours
    ? area.contestedBy
      ? "Under pressure. Run it again to hold it."
      : area.shieldHours > 0
        ? `Shielded for ${area.shieldHours} h.`
        : "Held. Run it again to shield it."
    : "Held by a rival crew. Close a loop through it to take the overlap.";
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={pressFade(styles.scrim)} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <View style={styles.sheetRow}>
          <View style={styles.sheetText}>
            <Text style={styles.kicker}>{yours ? "Your area" : "Rival area"}</Text>
            <Text style={styles.sheetTitle}>{area.place}</Text>
            <Text style={styles.sheetMeta}>
              {formatAreaKm2(area.km2)} · {(area.metres / 1000).toFixed(2)} km loop
            </Text>
            <Text style={[styles.sheetStatus, area.contestedBy ? styles.urgent : null]}>{status}</Text>
          </View>
          <LoopShape path={fitPath(area.d, 112, 10)} size={112} closed color={colour} strokeWidth={3} drawMs={1400} />
        </View>
        <Button label={yours ? "Defend this loop" : "Plan a raid"} icon="navigate" onPress={onClose} />
      </View>
    </Modal>
  );
}

function WarSheet({ onClose }: { onClose: () => void }) {
  const war = SAMPLE_BOARD.war;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={pressFade(styles.scrim)} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text style={styles.kicker}>This week in {war.city}</Text>
        <Text style={styles.sheetHero}>#{war.rank}</Text>
        <View style={styles.statRow}>
          <View style={styles.stat}><Text style={styles.statValue}>{war.heldKm2.toFixed(2)}</Text><Text style={styles.statLabel}>km² held</Text></View>
          <View style={styles.stat}><Text style={[styles.statValue, styles.gain]}>+{war.gainedKm2.toFixed(2)}</Text><Text style={styles.statLabel}>gained</Text></View>
          <View style={styles.stat}><Text style={[styles.statValue, styles.urgent]}>−{war.lostKm2.toFixed(2)}</Text><Text style={styles.statLabel}>lost</Text></View>
        </View>
        <Text style={styles.kicker}>Battles</Text>
        {SAMPLE_BOARD.alerts.map((a) => (
          <View key={a.id} style={styles.battle}>
            <Text style={styles.battleText}>{a.text}</Text>
            <Text style={styles.battleAgo}>{agoLabel(a.ago)}</Text>
          </View>
        ))}
      </View>
    </Modal>
  );
}

/**
 * The territory board, Preview only. City: real road loops in owner colours,
 * alerts over the map and your war line below. Region and World: everyone's
 * captured shapes as a patchwork. Off in Play v1 (`worldTerritory` flag).
 */
export default function WorldMapScreen() {
  const [mode, setMode] = useState<Mode>("City");
  const [selected, setSelected] = useState<BoardArea | null>(null);
  const [warOpen, setWarOpen] = useState(false);

  return (
    <Screen style={styles.screen}>
      <View style={styles.head}>
        <ScreenHeader title="Territory" />
      </View>
      <View style={styles.stage}>
        {mode === "City" ? (
          <TerritoryBoard board={SAMPLE_BOARD} selectedId={selected?.id} onSelect={setSelected} />
        ) : (
          <Patchwork view={mode === "World" ? WORLD : DELHI} />
        )}

        <View style={styles.top} pointerEvents="box-none">
          <View style={styles.segment}>
            {MODES.map((m) => (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                accessibilityRole="button"
                accessibilityState={{ selected: m === mode }}
                hitSlop={8}
                style={pressFade([styles.segmentItem, m === mode && styles.segmentOn])}
              >
                <Text style={[styles.segmentText, m === mode && styles.segmentTextOn]}>{m}</Text>
              </Pressable>
            ))}
          </View>
          {mode === "City" ? <AlertStack alerts={SAMPLE_BOARD.alerts} /> : null}
        </View>

        <View style={styles.bottom} pointerEvents="box-none">
          <View style={styles.footRow}>
            <View style={styles.chip}><Text style={styles.chipText}>Preview · sample rivals</Text></View>
            <Text style={styles.credit}>© OpenStreetMap contributors</Text>
          </View>
          <WarBar war={SAMPLE_BOARD.war} onPress={() => setWarOpen(true)} />
        </View>
      </View>

      {selected ? <AreaSheet area={selected} onClose={() => setSelected(null)} /> : null}
      {warOpen ? <WarSheet onClose={() => setWarOpen(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  head: { paddingHorizontal: spacing.lg },
  stage: { flex: 1, overflow: "hidden", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  top: { position: "absolute", top: spacing.md, left: spacing.lg, right: spacing.lg, gap: spacing.sm },
  bottom: { position: "absolute", bottom: spacing.lg, left: spacing.lg, right: spacing.lg, gap: spacing.sm },
  segment: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  segmentItem: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, minHeight: 32, justifyContent: "center" },
  segmentOn: { backgroundColor: colors.text },
  segmentText: { ...type.label, fontSize: 12, color: colors.textDim },
  segmentTextOn: { color: colors.surface },
  footRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface },
  chipText: { ...type.label, fontSize: 10 },
  credit: { ...type.caption, fontSize: 10, color: boardColors.label },
  patch: { flex: 1, backgroundColor: boardColors.land },
  patchCount: { ...type.caption, position: "absolute", top: 64, right: spacing.lg, color: colors.textDim },
  scrim: { flex: 1, backgroundColor: boardColors.scrim },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  grabber: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  sheetText: { flex: 1, gap: 4 },
  kicker: { ...type.kicker },
  sheetTitle: { ...type.title },
  sheetMeta: { ...type.caption },
  sheetStatus: { ...type.body, fontSize: 14, color: colors.text },
  sheetHero: { ...type.hero },
  urgent: { color: ink.coral },
  gain: { color: colors.primary },
  statRow: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingVertical: spacing.md },
  stat: { flex: 1, gap: 2 },
  statValue: { ...type.heading, fontSize: 20, lineHeight: 26, fontVariant: ["tabular-nums"] },
  statLabel: { ...type.caption },
  battle: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  battleText: { ...type.body, fontSize: 14, color: colors.text, flexShrink: 1 },
  battleAgo: { ...type.caption, color: colors.textFaint },
});
