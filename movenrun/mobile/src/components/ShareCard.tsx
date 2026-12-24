import { StyleSheet, Text, View } from "react-native";
import { colors, palette, radius, spacing, type } from "@/theme";
import { Land } from "./Land";
import { LoopMark } from "./LoopMark";

interface ShareCardProps {
  questTitle: string;
  xpGained: number;
  level: number;
  streak: number;
}

/**
 * A branded, screenshot-style "share card" — the visual users would post.
 * For the MVP this is a mock: it renders the card and the result screen shares
 * a matching text blurb. A future PR can capture this view as an image.
 */
export function ShareCard({ questTitle, xpGained, level, streak }: ShareCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.brandRow}>
        <LoopMark size={20} color={palette.progressGreen} />
        <Text style={styles.brand}>MovenRun</Text>
      </View>
      <View style={styles.main}>
        <View style={styles.words}>
          <Text style={styles.label}>Quest complete</Text>
          <Text style={styles.quest} numberOfLines={2}>{questTitle}</Text>
        </View>
        <Land level={level} size={118} still style={styles.land} />
      </View>
      <View style={styles.statsRow}>
        <Stat value={`+${xpGained}`} label="XP" tint={palette.sun} />
        <Stat value={`${level}`} label="Level" tint={palette.progressGreen} />
        <Stat value={`${streak}`} label="Streak" tint={palette.heatCoral} />
      </View>
    </View>
  );
}

function Stat({ value, label, tint }: { value: string; label: string; tint: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: tint }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "stretch", backgroundColor: palette.night, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brand: { ...type.heading, fontSize: 16, color: colors.onNight },
  main: { flexDirection: "row", alignItems: "center" },
  words: { flex: 1, gap: 2 },
  land: { marginVertical: -spacing.sm },
  label: { ...type.captionStrong, color: colors.onNightDim },
  quest: { ...type.title, color: colors.onNight },
  statsRow: { flexDirection: "row", backgroundColor: palette.nightLift, borderRadius: radius.lg, paddingVertical: spacing.md },
  stat: { alignItems: "center", flex: 1 },
  statValue: { ...type.number },
  statLabel: { ...type.caption, color: colors.onNightDim },
});
