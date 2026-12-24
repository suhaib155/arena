import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { avatar, colors, fonts, palette, spacing, type } from "@/theme";
import type { StreakDay } from "@/lib/streakWeek";

/** Seven days as seven discs: filled when something was completed that day,
 *  outlined for today while it is still open. */
export function StreakWeek({ days, onNight = false }: { days: readonly StreakDay[]; onNight?: boolean }) {
  const count = days.filter((d) => d.done).length;
  return (
    <View style={styles.row} accessible accessibilityLabel={`Active on ${count} of the last 7 days`}>
      {days.map((day) => (
        <View key={day.key} style={styles.day}>
          <View style={[
            styles.disc,
            onNight ? styles.discNight : null,
            day.isToday ? styles.today : null,
            day.done ? styles.done : null,
          ]}>
            {day.done ? <Ionicons name="checkmark" size={18} color={colors.onAction} /> : null}
          </View>
          <Text style={[styles.letter, onNight ? { color: colors.onNightDim } : null, day.isToday ? { fontFamily: fonts.bold, color: onNight ? colors.onNight : colors.text } : null]}>
            {day.letter}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.xs },
  day: { alignItems: "center", gap: 6, flex: 1 },
  disc: { ...avatar(34), backgroundColor: colors.surfaceAlt, borderWidth: 2.5, borderColor: colors.surfaceAlt },
  discNight: { backgroundColor: palette.nightDeep, borderColor: palette.nightDeep },
  today: { borderColor: palette.progressGreen, backgroundColor: "transparent" },
  done: { backgroundColor: palette.progressGreen, borderColor: palette.progressGreen },
  letter: { ...type.caption, fontSize: 12.5 },
});
