import { StyleSheet, Text, View } from "react-native";
import { colors, palette, radius, shadows, softTint, spacing, tints, tones, type } from "@/theme";
import type { ToneName } from "@/theme";
import type { Zone, ZoneState } from "@/types";
import { HEALTH_LABEL, zoneStatus, type ZoneHealth } from "@/lib/territory";
import { IconTile } from "./IconTile";
import { ScalePress } from "./ScalePress";
import { XPBar } from "./XPBar";

/** Solid pastel fills per state (pre-blended; the loop mark draws no translucency). */
const STATE_FILL: Record<ZoneState, string> = {
  unclaimed: tints.neutral,
  yours: tints.green,
  contested: tints.coral,
  dormant: tints.neutral,
  deedPreview: tints.violet,
};
const STATE_CORE: Record<ZoneState, string> = {
  unclaimed: palette.dustGray,
  yours: palette.pulseGreen,
  contested: palette.heatCoral,
  dormant: palette.silverTrail,
  deedPreview: palette.deedViolet,
};

/**
 * Health → visual mapping (derived defend status, not the stored state).
 *
 * The three paints come from the shared tone table, so "at risk" is the same
 * coral here as on the alerts screen. Only `atRisk`'s fill is overridden: it
 * and `contestedPreview` share a tone but must stay visually distinguishable
 * in a list, so the weaker of the two coral fills is used for the weaker
 * state. That override is the exception, and it is written down.
 */
const HEALTH_TONE: Record<ZoneHealth, { tone: ToneName; fill?: string }> = {
  yours: { tone: "positive" },
  atRisk: { tone: "urgent", fill: tints.coralSoft },
  contestedPreview: { tone: "urgent" },
  dormant: { tone: "neutral" },
};

function healthPaint(health: ZoneHealth): { fill: string; core: string; text: string } {
  const { tone, fill } = HEALTH_TONE[health];
  const t = tones[tone];
  return { fill: fill ?? t.tint, core: t.core, text: t.ink };
}

export function zoneStateCore(state: ZoneState): string {
  return STATE_CORE[state];
}
export function zoneStateFill(state: ZoneState): string {
  return STATE_FILL[state];
}
export function healthVisual(health: ZoneHealth) {
  return healthPaint(health);
}

interface ZoneCardProps {
  zone: Zone;
  onPress?: () => void;
}

/** A place you hold: its name, how it stands, and what is left of its defense. */
export function ZoneCard({ zone, onPress }: ZoneCardProps) {
  const status = zoneStatus(zone);
  const visual = healthPaint(status.health);
  return (
    <ScalePress
      onPress={onPress}
      to={0.98}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${zone.name}. ${HEALTH_LABEL[status.health]}. Defense ${status.defense} percent`}
    >
      <IconTile icon="shield-outline" tint={visual.core} size={56} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.name}>{zone.name}</Text>
          <View style={[styles.chip, { backgroundColor: softTint(visual.core) }]}>
            <Text style={[styles.chipText, { color: visual.text }]}>{HEALTH_LABEL[status.health]}</Text>
          </View>
        </View>
        <XPBar
          progress={status.defense / 100}
          height={12}
          fill={status.health === "yours" ? palette.progressGreen : palette.heatCoral}
          label={`Defense ${status.defense}%`}
        />
      </View>
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  body: { flex: 1, gap: spacing.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  name: { ...type.heading, fontSize: 17, flex: 1 },
  chip: { paddingVertical: 3, paddingHorizontal: spacing.sm, borderRadius: radius.pill },
  chipText: { ...type.captionStrong },
});
