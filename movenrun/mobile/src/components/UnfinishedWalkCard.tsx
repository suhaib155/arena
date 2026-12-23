import { Alert, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Art } from "@/components/Art";
import { Button } from "@/components/Button";
import { useUnfinishedWalk } from "@/hooks/useUnfinishedWalk";
import { formatDistance, formatDuration } from "@/lib/geo";
import { SESSION_QUEST_ID } from "@/lib/sessionQuest";
import { useIsCompletedToday } from "@/store/useGameStore";
import { colors, radius, shadows, spacing, type } from "@/theme";

/** A walk that was never saved because the app closed. Renders nothing otherwise. */
export function UnfinishedWalkCard() {
  const router = useRouter();
  const { walk, open, discard } = useUnfinishedWalk();
  /* One walk a day can be saved. Opening the summary then would offer nothing
     but leaving, and leaving deletes the walk, so it waits here instead. */
  const savedToday = useIsCompletedToday(SESSION_QUEST_ID);
  if (!walk) return null;

  const confirmDelete = () => {
    Alert.alert("Delete this walk?", "It has not been saved, and it can't be brought back.", [
      { text: "Keep it", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: discard },
    ]);
  };

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Art name="route" size={64} />
        <View style={styles.words}>
          <Text style={styles.title} accessibilityRole="header">You have an unsaved walk</Text>
          <Text style={styles.stats}>{formatDistance(walk.session.distanceM)} in {formatDuration(walk.session.durationMs)}</Text>
        </View>
      </View>
      <Text style={styles.detail}>
        MovenRun closed before it was saved. It is kept on this phone for up to 24 hours. Recording a new walk, or
        signing in to an account it was not recorded with, deletes it.
      </Text>
      {savedToday ? (
        <Text style={styles.detail}>You have already saved a walk today. This one can be saved after midnight, while it is still kept.</Text>
      ) : (
        <Button label="View and save" icon="footsteps" onPress={() => { if (open()) router.push("/move/summary"); }} />
      )}
      <Button label="Delete walk" variant="ghost" onPress={confirmDelete} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
    ...shadows.card,
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  words: { flex: 1, gap: 1 },
  title: { ...type.heading, fontSize: 19 },
  stats: { ...type.captionStrong, fontSize: 14, color: colors.primary, fontVariant: ["tabular-nums"] },
  detail: { ...type.body, fontSize: 14, lineHeight: 20, color: colors.textDim },
});
