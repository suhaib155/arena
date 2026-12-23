import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MOVE_STYLE_STORAGE_KEY, readMoveStyle, type MoveStyle } from "@/lib/moveStyle";

/** The stored answer, and a setter. A failed read or write only means the
 *  default suggestion is used, so neither is reported. */
export function useMoveStyle(): [MoveStyle | null, (style: MoveStyle) => void] {
  const [style, setStyle] = useState<MoveStyle | null>(null);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(MOVE_STYLE_STORAGE_KEY).then(
      (raw) => { if (live) setStyle((current) => current ?? readMoveStyle(raw)); },
      () => { /* the default suggestion stands */ },
    );
    return () => { live = false; };
  }, []);
  const choose = useCallback((next: MoveStyle) => {
    setStyle(next);
    AsyncStorage.setItem(MOVE_STYLE_STORAGE_KEY, next).catch(() => { /* the default suggestion stands */ });
  }, []);
  return [style, choose];
}
