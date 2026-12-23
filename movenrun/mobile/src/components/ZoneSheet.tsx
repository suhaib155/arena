import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { avatar, colors, radius, shadows, spacing, type } from "@/theme";
import { Button } from "./Button";
import { ScalePress } from "./ScalePress";
import { XPBar } from "./XPBar";

export interface ZoneSheetMeter {
  label: string;
  /** 0..100 */
  value: number;
  color: string;
}

export interface ZoneSheetRow {
  label: string;
  value: string;
}

interface ZoneSheetProps {
  zoneName: string;
  /** Ownership / health, e.g. "At Risk", "Yours". Always shown as text. */
  statusLabel: string;
  statusColor: string;
  /** Concise recent-activity line (collapsed). */
  activity: string;
  /** The single contextual action shown collapsed and expanded. */
  actionLabel: string;
  onAction: () => void;
  /** Collapsed ⇄ expanded. */
  expanded: boolean;
  onToggle: () => void;
  onClose: () => void;
  /** Meters shown expanded (control / defence / …). */
  meters?: ZoneSheetMeter[];
  /** Extra key/value rows shown expanded. */
  rows?: ZoneSheetRow[];
}

/**
 * Territory zone bottom sheet with a collapsed and an expanded state. Collapsed
 * shows only the essentials (name, ownership status as text + colour, one
 * activity line, one action); expanded reveals the existing detail (meters,
 * rows) without repeating the collapsed line verbatim. The grabber toggles the
 * two states and is labelled for assistive tech.
 */
export function ZoneSheet({
  zoneName,
  statusLabel,
  statusColor,
  activity,
  actionLabel,
  onAction,
  expanded,
  onToggle,
  onClose,
  meters = [],
  rows = [],
}: ZoneSheetProps) {
  return (
    <View style={styles.sheet} accessibilityViewIsModal={false}>
      <ScalePress
        to={0.99}
        onPress={onToggle}
        style={styles.grabberHit}
        accessibilityRole="button"
        accessibilityLabel={expanded ? "Collapse place details" : "Expand place details"}
      >
        <View style={styles.grabber} />
      </ScalePress>

      <View style={styles.headRow}>
        <View style={styles.headText}>
          <Text style={styles.name} numberOfLines={1}>
            {zoneName}
          </Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.status, { color: statusColor }]}>{statusLabel}</Text>
          </View>
        </View>
        <ScalePress
          to={0.85}
          onPress={onClose}
          /* Drawn at 32pt so it sits inside the sheet header without crowding
             the zone name; 8pt of slop each side carries it to 48pt of actual
             target. */
          hitSlop={8}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Close place details"
        >
          <Ionicons name="close" size={18} color={colors.textDim} />
        </ScalePress>
      </View>

      {!expanded ? (
        <Text style={styles.activity} numberOfLines={1}>
          {activity}
        </Text>
      ) : (
        <View style={styles.expanded}>
          {meters.map((m) => (
            <XPBar key={m.label} progress={m.value / 100} fill={m.color} height={12} label={`${m.label} ${Math.round(m.value)}%`} />
          ))}
          {rows.map((r) => (
            <View key={r.label} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{r.label}</Text>
              <Text style={styles.detailValue}>{r.value}</Text>
            </View>
          ))}
        </View>
      )}

      <Button label={actionLabel} onPress={onAction} style={styles.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    ...shadows.float,
  },
  grabberHit: { alignItems: "center", paddingVertical: spacing.xs },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.edge },
  headRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  headText: { flex: 1, gap: 3 },
  name: { ...type.title, fontSize: 21, lineHeight: 26 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  status: { ...type.captionStrong, fontSize: 14 },
  closeBtn: { ...avatar(32), backgroundColor: colors.surfaceAlt },
  activity: { ...type.caption, fontSize: 14, color: colors.textDim },
  expanded: { gap: spacing.md },
  detailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  detailLabel: { ...type.caption, fontSize: 14, color: colors.textDim },
  detailValue: { ...type.captionStrong, fontSize: 14, color: colors.text },
  action: { marginTop: spacing.xs },
});
