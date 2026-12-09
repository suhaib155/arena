import type { ReactNode } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { type GameTone } from "./GameBadge";
import { colors, ink, radius, softTint, spacing, tileRadius, type } from "@/theme";
import type { IoniconName } from "@/types";

/** The tone only colours the icon and kicker; the panel itself stays quiet. */
const ACCENT: Record<GameTone, string> = {
  blue: ink.blue,
  green: colors.primary,
  gold: ink.gold,
  violet: ink.violet,
  neutral: colors.textDim,
};

export function GroundPanel({ kicker, title, detail, icon, tone = "blue", children, trailing, compact = false }: {
  kicker?: string; title: string; detail?: string; icon?: IoniconName; tone?: GameTone;
  children?: ReactNode; trailing?: ReactNode; compact?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const accent = ACCENT[tone];
  const tile = compact ? 32 : 40;
  return <View style={[styles.root, compact && styles.compact]}>
    <View style={styles.row}>
      {icon ? <View style={[styles.tile, { width: tile, height: tile, borderRadius: tileRadius(tile), backgroundColor: softTint(accent) }]}>
        <Ionicons name={icon} size={tile * 0.5} color={accent} />
      </View> : null}
      <View style={[styles.words, { minWidth: Math.min(240, 130 * Math.max(1, fontScale)) }]}>
        {kicker ? <Text style={[styles.kicker, { color: accent }]}>{kicker}</Text> : null}
        <Text style={[styles.title, compact && styles.smallTitle]}>{title}</Text>
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    {children}
  </View>;
}
const styles = StyleSheet.create({
  root: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surfaceAlt },
  compact: { padding: spacing.md, gap: spacing.sm }, row: { flexDirection: "row", alignItems: "center", gap: spacing.md, flexWrap: "wrap" },
  tile: { alignItems: "center", justifyContent: "center" },
  words: { flex: 1, minWidth: 130, gap: 2 }, kicker: { ...type.label },
  title: { ...type.title, fontSize: 24, lineHeight: 30 }, smallTitle: { fontSize: 17, lineHeight: 22 },
  detail: { ...type.body, fontSize: 14, lineHeight: 20 }, trailing: { flexShrink: 1 },
});
