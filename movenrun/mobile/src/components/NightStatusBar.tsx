import { useCallback, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect } from "expo-router";

/** Light system icons while a screen with a dark top is in front. Tab screens
 *  stay mounted behind each other, so this follows focus, not mounting. */
export function NightStatusBar() {
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return focused ? <StatusBar style="light" /> : null;
}
