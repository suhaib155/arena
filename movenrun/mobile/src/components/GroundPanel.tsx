import type { ReactNode } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { type GameTone } from "./GameBadge";
import { colors, glow, ink, palette, radius, spacing, tileRadius, type } from "@/theme";
import type { IoniconName } from "@/types";

/** Solid colour blocks from the reels. Each ink clears 4.5:1 under white text. */
const BLOCK: Record<GameTone, { bg: string; blob: string }> = {
  blue: { bg: ink.blue, blob: palette.deedViolet },
  green: { bg: ink.green, blob: palette.voltMint },
  gold: { bg: ink.gold, blob: palette.heatCoral },
  violet: { bg: ink.violet, blob: palette.baseBlue },
  neutral: { bg: palette.deepInk, blob: palette.baseBlue },
};

export function GroundPanel({ kicker, title, detail, icon, tone = "blue", children, trailing, compact = false }: {
  kicker?: string; title: string; detail?: string; icon?: IoniconName; tone?: GameTone;
  children?: ReactNode; trailing?: ReactNode; compact?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const block = BLOCK[tone];
  const tile = compact ? 32 : 44;
  return <View style={[styles.root, { backgroundColor: block.bg, ...glow(block.bg) }, compact && styles.compact]}>
    <View style={[styles.blob, { backgroundColor: block.blob }]} pointerEvents="none" />
    <View style={styles.row}>
      {icon ? <View style={[styles.tile, { width: tile, height: tile, borderRadius: tileRadius(tile) }]}>
        <Ionicons name={icon} size={tile * 0.5} color={colors.surface} />
      </View> : null}
      <View style={[styles.words, { minWidth: Math.min(240, 130 * Math.max(1, fontScale)) }]}>
        {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
        <Text style={[styles.title, compact && styles.smallTitle]}>{title}</Text>
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    {children}
  </View>;
}
const styles = StyleSheet.create({
  root: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, overflow: "hidden" },
  blob: { position: "absolute", right: -50, top: -60, width: 180, height: 180, borderRadius: 90, opacity: 0.2 },
  compact: { padding: spacing.md, gap: spacing.sm }, row: { flexDirection: "row", alignItems: "center", gap: spacing.md, flexWrap: "wrap" },
  tile: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
  words: { flex: 1, minWidth: 130, gap: spacing.xs }, kicker: { ...type.label, fontSize: 10, color: colors.surface, opacity: 0.85 },
  title: { ...type.title, fontSize: 24, lineHeight: 30, color: colors.surface }, smallTitle: { fontSize: 16, lineHeight: 22 },
  detail: { ...type.body, fontSize: 14, lineHeight: 20, color: colors.surface, opacity: 0.9 }, trailing: { flexShrink: 1 },
});
