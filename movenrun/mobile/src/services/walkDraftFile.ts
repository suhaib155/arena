/**
 * Production storage for the unfinished walk: a file of its own in the app's
 * private documents folder. Imported only by the root layout.
 *
 * Not AsyncStorage: on Android that database has a small total limit shared
 * with saved progress, and a long walk could use a large part of it.
 *
 * The file is app-private and NOT encrypted by the app. Android backup and
 * device transfer exclude it (`plugins/withNoBackupTransfer.js`).
 *
 * A new copy is written beside the old one and then moved over it, so an app
 * closed in the middle of a write leaves the previous copy intact. Android
 * replaces the old file in one step. iOS removes it first, so when only the new
 * copy is there, that one is read.
 */
import * as FileSystem from "expo-file-system/legacy";
import { installWalkDraftFile, type WalkDraftFile } from "./walkDraftStore";

function fileAt(folder: string): WalkDraftFile {
  const current = `${folder}unfinished-walk.json`;
  const next = `${folder}unfinished-walk.next.json`;
  const erase = async (uri: string) => {
    try { await FileSystem.deleteAsync(uri, { idempotent: true }); }
    catch { await FileSystem.writeAsStringAsync(uri, ""); /* Neutralise it if it cannot go. */ }
  };
  return {
    async read() {
      for (const uri of [current, next]) {
        if ((await FileSystem.getInfoAsync(uri)).exists) return FileSystem.readAsStringAsync(uri);
      }
      return null;
    },
    async write(text) {
      await FileSystem.writeAsStringAsync(next, text);
      await FileSystem.moveAsync({ from: next, to: current });
    },
    async remove() {
      const results = await Promise.allSettled([erase(current), erase(next)]);
      for (const result of results) if (result.status === "rejected") throw result.reason;
    },
  };
}

/** Called once at startup. Without a documents folder (web) nothing is kept. */
export function installWalkDraftStorage(): void {
  installWalkDraftFile(FileSystem.documentDirectory ? fileAt(FileSystem.documentDirectory) : null);
}
