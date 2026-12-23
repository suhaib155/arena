import { StyleSheet, Text, View } from "react-native";
import { BadgeStamp } from "./BadgeStamp";
import { useMoveStyle } from "@/hooks/useMoveStyle";
import { firstLoopDistance, firstLoopProgress } from "@/lib/moveStyle";
import { colors, radius, shadows, spacing, type } from "@/theme";

/**
 * The opening goal: two medals that start as bare clay, and one suggestion of
 * how far to go. It goes away for good once the first loop has added a place.
 */
export function FirstLoopCard({ movementSessions, places }: { movementSessions: number; places: number }) {
  const [style] = useMoveStyle();
  const progress = firstLoopProgress({ movementSessions, places });
  if (!progress) return null;
  return (
    <View style={styles.card}>
      <View style={styles.words}>
        <Text style={styles.title}>Close your first loop</Text>
        <Text style={styles.detail}>Go round a block or a park, {firstLoopDistance(style)}, and finish where you began.</Text>
      </View>
      <View style={styles.medals}>
        <Medal id="first-route" label="First move" earned={progress.moved} />
        <Medal id="first-capture" label="First loop" earned={progress.looped} />
      </View>
    </View>
  );
}

function Medal({ id, label, earned }: { id: string; label: string; earned: boolean }) {
  return (
    <View style={styles.medal} accessible accessibilityLabel={`${label}, ${earned ? "earned" : "not earned yet"}`}>
      <BadgeStamp id={id} status={earned ? "unlocked" : "locked"} size={92} />
      <Text style={styles.medalLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadows.card },
  words: { gap: 2 },
  title: { ...type.title, fontSize: 22, lineHeight: 26 },
  detail: { ...type.body },
  medals: { flexDirection: "row", justifyContent: "space-evenly" },
  medal: { alignItems: "center", gap: spacing.xs },
  medalLabel: { ...type.captionStrong, color: colors.text },
});
