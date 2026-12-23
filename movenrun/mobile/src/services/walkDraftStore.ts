/**
 * Keeps one unfinished walk on the phone. The rules are in `lib/walkDraft.ts`;
 * this module only orders the reads, writes and deletions.
 *
 * Operations run one after another, so a deletion always lands after a write
 * that started before it. A failed write is silent: the walk carries on and the
 * previous copy stays. A failed deletion is not: whoever asked is told.
 */
import {
  draftVerdict, isDraftExpired, isWorthKeeping, parseWalkDraft, serializeWalkDraft,
  type Viewer, type WalkDraft, type WalkOwner,
} from "@/lib/walkDraft";
import type { FinishedSession } from "./moveSession";
import { isVerificationScopeCurrent, type VerificationScope } from "./verificationPrivacy";

export interface WalkDraftFile {
  read(): Promise<string | null>;
  /** Replaces the whole copy, or leaves the previous one readable. */
  write(text: string): Promise<void>;
  remove(): Promise<void>;
}

let file: WalkDraftFile | null = null;
/** The session in the file; undefined until this run of the app has looked. */
let heldId: string | null | undefined;
let serial: Promise<unknown> = Promise.resolve();

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const operation = serial.then(work, work);
  serial = operation.catch(() => {});
  return operation;
}

export function installWalkDraftFile(next: WalkDraftFile | null): void {
  file = next;
  heldId = undefined;
}

/** Throws when the phone could not read the file, which says nothing about
 *  what is in it. Null means it was read and holds no usable walk. */
async function read(from: WalkDraftFile): Promise<WalkDraft | null> {
  heldId = undefined;
  const draft = parseWalkDraft(await from.read());
  heldId = draft?.session.clientSessionId ?? null;
  return draft;
}

async function remove(from: WalkDraftFile): Promise<void> {
  heldId = undefined;
  await from.remove();
  heldId = null;
}

/** Write the walk as it stands. Does nothing for a walk Save would refuse. */
export function saveWalkDraft(input: {
  session: FinishedSession;
  finished: boolean;
  owner: WalkOwner;
  scope: VerificationScope;
  now?: number;
}): Promise<void> {
  const target = file;
  if (!target || !isWorthKeeping(input.session)) return Promise.resolve();
  /* Text is made now, so a later change to the live session cannot reach it. */
  const text = serializeWalkDraft({ owner: input.owner, storedAt: input.now ?? Date.now(),
    finished: input.finished, session: input.session });
  return serialize(async () => {
    if (!isVerificationScopeCurrent(input.scope)) return;
    try {
      await target.write(text);
      heldId = input.session.clientSessionId;
    } catch { heldId = undefined; }
  });
}

/** The walk to offer to this viewer, if there is one. Deletes what may not stay. */
export function loadWalkDraft(viewer: Viewer, options: {
  now?: number;
  /** Saved already, but the app closed before the copy was deleted. */
  isSaved?: (clientSessionId: string) => boolean;
} = {}): Promise<WalkDraft | null> {
  const target = file;
  return serialize(async () => {
    if (!target || heldId === null) return null;
    let draft: WalkDraft | null;
    /* One failed read must not cost a good walk: leave it for the next look. */
    try { draft = await read(target); } catch { return null; }
    if (!draft || isDraftExpired(draft, options.now ?? Date.now()) || options.isSaved?.(draft.session.clientSessionId)) {
      await remove(target).catch(() => {});
      return null;
    }
    const verdict = draftVerdict(draft.owner, viewer);
    if (verdict === "erase") await remove(target).catch(() => {});
    return verdict === "offer" ? draft : null;
  });
}

/** Apply the age limit now, whichever screen is open and whoever is signed in. */
export async function sweepWalkDraft(now?: number): Promise<void> {
  await loadWalkDraft({ status: "restoring", userId: null, restoreSettled: false }, { now });
}

/** This walk was saved or thrown away. Another walk's copy is left alone. */
export function discardWalkDraft(clientSessionId: string): Promise<void> {
  const target = file;
  const done = serialize(async () => {
    if (!target) return;
    if (heldId === undefined) await read(target);
    if (heldId === clientSessionId) await remove(target);
  });
  void done.catch(() => {});
  return done;
}

/**
 * Delete the copy, unless `keep` says this owner's walk stays. A copy whose
 * owner cannot be read goes too, unless the caller asks to leave it.
 */
export function eraseWalkDraft(keep?: (owner: WalkOwner) => boolean, leaveUnreadable = false): Promise<void> {
  const target = file;
  const done = serialize(async () => {
    if (!target) return;
    if (keep) {
      let draft: WalkDraft | null = null;
      try { draft = await read(target); } catch { if (leaveUnreadable) return; }
      if (draft && keep(draft.owner)) return;
    }
    await remove(target);
  });
  void done.catch(() => {});
  return done;
}
