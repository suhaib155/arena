import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GameBadge, type GameTone } from "./GameBadge";
import { colors, EDGE, palette, radius, spacing, type } from "@/theme";
import type { IoniconName } from "@/types";

/** The dark hero slab: one per screen, for the thing the screen is about. */
export function GroundPanel({ kicker, title, detail, icon, tone = "green", children, trailing, compact = false }: {
  kicker?: string; title: string; detail?: string; icon?: IoniconName; tone?: GameTone;
  children?: ReactNode; trailing?: ReactNode; compact?: boolean;
}) {
  return <View style={[styles.root, compact && styles.compact]}>
    <View style={styles.row}>
      <View style={styles.words}>
        {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
        <Text style={[styles.title, compact && styles.smallTitle]}>{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {icon ? <GameBadge icon={icon} tone={tone} size={compact ? 52 : 84} /> : null}
    </View>
    {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    {children}
  </View>;
}
const styles = StyleSheet.create({
  root: { backgroundColor: palette.night, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, borderBottomWidth: EDGE.float, borderColor: palette.nightDeep },
  compact: { padding: spacing.md, gap: spacing.sm }, row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  words: { flex: 1, gap: spacing.xs }, kicker: { ...type.kicker, color: palette.progressGreen },
  title: { ...type.title, fontSize: 27, lineHeight: 31, color: colors.onNight }, smallTitle: { fontSize: 19, lineHeight: 24 },
  detail: { ...type.body, fontSize: 14.5, lineHeight: 20, color: colors.onNightDim }, trailing: { alignSelf: "flex-start" },
});
