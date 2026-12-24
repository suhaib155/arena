/**
 * The saved game on disk, guarded.
 *
 * One record holds a guest's whole progress, and the store writes that record
 * on every change. So a single failed read used to be fatal: the app opened as
 * if new, and its first write replaced a good game with an empty one.
 *
 * Three rules prevent it:
 *
 * 1. Nothing is written until a read has succeeded. An empty phone counts as a
 *    successful read; an error does not.
 * 2. A read that fails is tried once more, then reported, so the app can say so
 *    and offer to try again.
 * 3. One good copy a day is kept beside the record. Text that cannot be read as
 *    a saved game is replaced by that copy, and set aside rather than thrown
 *    away when there is no copy.
 *
 * The copies hold what the record holds and nothing more: no route, no
 * coordinate and no sign-in secret. Reset local progress removes them too.
 */
import type { StateStorage } from "zustand/middleware";

export interface GuardedGameStorage extends StateStorage {
  /** Remove the daily copy and any text set aside (Reset local progress). */
  forgetCopies(): Promise<void>;
  /** The text was read but could not be loaded: write nothing until it is. */
  block(): void;
}

const RETRY_AFTER_MS = 300;
export const dailyCopyKey = (name: string) => `${name}-daily`;
export const setAsideKey = (name: string) => `${name}-unreadable`;

/** A saved game is an object with a `state` object. Anything else is damage. */
function isSavedGame(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    const state = (parsed as { state?: unknown } | null)?.state;
    return typeof state === "object" && state !== null && !Array.isArray(state);
  } catch {
    return false;
  }
}

export function guardGameStorage(
  disk: StateStorage,
  name: string,
  { today, wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)) }:
    { today: () => string; wait?: (ms: number) => Promise<void> },
): GuardedGameStorage {
  let readable = false;

  const readTwice = async (key: string): Promise<string | null> => {
    try {
      return await disk.getItem(key);
    } catch {
      await wait(RETRY_AFTER_MS);
      return disk.getItem(key);
    }
  };

  /** The daily copy's text, or null. Stored as `<day>\n<saved game>`. */
  const readCopy = async (): Promise<{ day: string; text: string } | null> => {
    const raw = await disk.getItem(dailyCopyKey(name));
    const cut = raw?.indexOf("\n") ?? -1;
    if (raw == null || cut < 0) return null;
    const text = raw.slice(cut + 1);
    return isSavedGame(text) ? { day: raw.slice(0, cut), text } : null;
  };

  /* A copy is a safety net: failing to make one must never cost the game. */
  const keepCopy = async (text: string): Promise<void> => {
    try {
      const copy = await readCopy();
      if (copy?.day !== today()) await disk.setItem(dailyCopyKey(name), `${today()}\n${text}`);
    } catch { /* Tried again at the next start. */ }
  };

  return {
    async getItem(key) {
      if (key !== name) return disk.getItem(key);
      readable = false;
      const text = await readTwice(key);
      if (text === null) { readable = true; return null; }
      if (isSavedGame(text)) {
        await keepCopy(text);
        readable = true;
        return text;
      }
      /* Damaged. Both steps must work before anything may be written over it. */
      await disk.setItem(setAsideKey(name), text);
      const copy = await readCopy();
      readable = true;
      return copy?.text ?? null;
    },
    async setItem(key, value) {
      if (key === name && !readable) return;
      await disk.setItem(key, value);
    },
    removeItem: (key) => disk.removeItem(key),
    block() { readable = false; },
    async forgetCopies() {
      await disk.removeItem(dailyCopyKey(name));
      await disk.removeItem(setAsideKey(name));
    },
  };
}
