import { StyleSheet, Text, View } from "react-native";

import { FadeSlideIn } from "@/components/FadeSlideIn";
import { colors, palette, radius, spacing, type } from "@/theme";
import type { StreakDay } from "@/lib/streakWeek";

const DOT = 22;

/**
 * Seven day dots under the streak: filled green for a day you moved, a ring
 * for today, an empty dot for a day without a move. Calm by design: no red,
 * no countdown. Each dot rises in with a short stagger.
 */
export function StreakWeek({ days }: { days: readonly StreakDay[] }) {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`This week: ${days.map((d) => d.label).join(", ")}`}
    >
      {days.map((day, i) => (
        <FadeSlideIn key={i} delay={i * 50} dy={6} style={styles.cell}>
          <View style={[styles.dot, dotStyle(day.state)]} />
          <Text style={[styles.letter, day.state === "today" && styles.letterToday]}>{day.letter}</Text>
        </FadeSlideIn>
      ))}
    </View>
  );
}

function dotStyle(state: StreakDay["state"]) {
  switch (state) {
    case "done":
      return styles.done;
    case "today":
      return styles.today;
    case "upcoming":
      return styles.upcoming;
    default:
      return styles.missed;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing.xs },
  cell: { alignItems: "center", gap: 4 },
  dot: { width: DOT, height: DOT, borderRadius: radius.pill },
  done: { backgroundColor: palette.pulseGreen },
  today: { borderWidth: 2.5, borderColor: palette.pulseGreen, backgroundColor: colors.surface },
  missed: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  upcoming: { borderWidth: 1, borderColor: colors.border, borderStyle: "dashed" },
  letter: { ...type.label, fontSize: 10, letterSpacing: 0.5, color: colors.textFaint },
  letterToday: { color: colors.text },
});
