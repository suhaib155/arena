import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** Whether a screen reader is running. A control that needs a hold or a drag
 *  offers a plain button instead while it is. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((value) => { if (live) setOn(value); }, () => { /* the gesture stays available */ });
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", setOn);
    return () => { live = false; sub.remove(); };
  }, []);
  return on;
}
