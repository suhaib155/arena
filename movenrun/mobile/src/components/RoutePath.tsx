import { StyleSheet, Text, View } from "react-native";
import { type } from "@/theme";
import { XPBar } from "./XPBar";

interface RoutePathProps {
  /** 0..1 progress along the route. */
  progress: number;
  label?: string;
}

/** A progress bar with an optional line of words under it. */
export function RoutePath({ progress, label }: RoutePathProps) {
  return (
    <View style={styles.wrap}>
      <XPBar progress={Math.max(0, Math.min(1, progress))} />
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 6 }, label: { ...type.caption } });
