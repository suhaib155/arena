import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Card } from "@/components/Card";
import { LoopShape } from "@/components/LoopShape";
import { colors, ink, palette, radius, spacing, tints, type } from "@/theme";
import { teachingPath, type TeachingShape } from "@/lib/loopShape";
import { sealingRulesFor } from "@movenrun/shared/sealing";
import { SESSION_RULES_VERSION } from "@movenrun/shared/session";

/* From the rules the app records under, never a literal that could drift. */
const RETURN_RADIUS_M = sealingRulesFor(SESSION_RULES_VERSION)?.returnRadiusMeters ?? null;

const SIZE = 84;

const EXAMPLES: readonly { shape: TeachingShape; title: string; result: string }[] = [
  { shape: "circle", title: "Round loop", result: "Fills in" },
  { shape: "block", title: "Around a block", result: "Fills in" },
  { shape: "outAndBack", title: "Out and back", result: "Stays open" },
];

/**
 * The loop rule, taught with three drawn shapes instead of a paragraph.
 *
 * Two closed loops fill in; the out-and-back route draws and stays a line.
 * Each draws in turn, so the eye reads them left to right. Every result is
 * also written under its shape, so the rule never depends on watching the
 * animation.
 */
export function HowLoopsCard() {
  const paths = useMemo(() => EXAMPLES.map((e) => teachingPath(e.shape, SIZE, 12)), []);
  return (
    <Card style={styles.card}>
      <Text style={styles.kicker}>How loops work</Text>
      <Text style={styles.title}>Close the loop. The inside fills in.</Text>
      <View style={styles.row}>
        {EXAMPLES.map((example, i) => {
          const { path, closed } = paths[i];
          return (
            <View
              key={example.shape}
              style={styles.cell}
              accessible
              accessibilityLabel={`${example.title}: ${example.result.toLowerCase()}`}
            >
              <View style={[styles.tile, !closed && styles.tileOpen]}>
                <LoopShape
                  path={path}
                  size={SIZE}
                  closed={closed}
                  color={closed ? palette.pulseGreen : palette.silverTrail}
                  strokeWidth={3.5}
                  delay={300 + i * 900}
                  drawMs={1100}
                />
              </View>
              <Text style={styles.cellTitle}>{example.title}</Text>
              <Text style={[styles.result, closed ? styles.resultClosed : styles.resultOpen]}>
                {example.result}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.note}>
        {RETURN_RADIUS_M !== null
          ? `Cross your own trail, or finish within ${RETURN_RADIUS_M} m of where you started.`
          : "Cross your own trail, or finish near where you started."}{" "}
        Shown as a preview until the server check.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  kicker: { ...type.label, color: ink.green },
  title: { ...type.heading },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  cell: { flex: 1, alignItems: "center", gap: 4 },
  tile: {
    borderRadius: radius.lg,
    backgroundColor: tints.greenWash,
    alignItems: "center",
    justifyContent: "center",
  },
  tileOpen: { backgroundColor: colors.surfaceAlt },
  cellTitle: { ...type.caption, color: colors.text, textAlign: "center" },
  result: { ...type.label, fontSize: 10, letterSpacing: 0.6 },
  resultClosed: { color: ink.green },
  resultOpen: { color: colors.textDim },
  note: { ...type.caption },
});
