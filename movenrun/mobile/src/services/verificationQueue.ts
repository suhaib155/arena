/** Bounded, account-scoped temporary verification storage. No encryption claim:
 * the production adapter is app-private storage. Expiry is enforced on access,
 * not by a background erasure service while the app is stopped. */
import {
  MAX_PENDING_ITEMS, hasAttemptBudget, isExpired, parseQueue, serializeQueue, upsertPending,
  type PendingVerificationItem,
} from "@/lib/pendingVerification";
import {
  captureVerificationScope, invalidateVerificationPrivacy,
  isVerificationScopeCurrent,
} from "./verificationPrivacy";
import { eraseWalkDraft } from "./walkDraftStore";
import type { WalkOwner } from "@/lib/walkDraft";

export interface VerificationQueueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
export const VERIFICATION_QUEUE_KEY = "movenrun-verification-retry-v1";
let store: VerificationQueueStore | null = null;
let serial: Promise<unknown> = Promise.resolve();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const operation = serial.then(work, work);
  serial = operation.catch(() => {});
  return operation;
}
export function installVerificationQueueStore(next: VerificationQueueStore | null): void { store = next; }
export function getVerificationQueueStore(): VerificationQueueStore | null { return store; }
/**
 * The stored queue, or null when storage could not be read at all.
 *
 * Null is not "empty". Every caller below writes back what it read, so
 * treating a failed read as an empty queue turned one storage hiccup into a
 * write that erased every waiting route (load and remove wrote `[]`, save
 * wrote a queue holding only the new item). A failed read now writes nothing.
 * Corrupt or outdated contents are different: storage answered, the answer
 * is unusable, and replacing it is the intended clean-up.
 */
async function read(adapter: VerificationQueueStore): Promise<PendingVerificationItem[] | null> {
  let raw: string | null;
  try { raw = await adapter.getItem(VERIFICATION_QUEUE_KEY); }
  catch { return null; }
  return parseQueue(raw);
}
async function write(adapter: VerificationQueueStore, items: readonly PendingVerificationItem[]): Promise<void> {
  if (items.length === 0) {
    try { await adapter.removeItem(VERIFICATION_QUEUE_KEY); }
    catch {
      // Failed deletion can still be neutralised by overwriting with no GPS.
      await adapter.setItem(VERIFICATION_QUEUE_KEY, serializeQueue([]));
    }
  } else {
    await adapter.setItem(VERIFICATION_QUEUE_KEY, serializeQueue(items.slice(0, MAX_PENDING_ITEMS)));
  }
}
export function loadPendingQueue(scope = captureVerificationScope(null)): Promise<PendingVerificationItem[]> {
  const adapter = store;
  return serialize(async () => {
    if (!adapter || !isVerificationScopeCurrent(scope)) return [];
    const items = await read(adapter);
    if (items === null || !isVerificationScopeCurrent(scope)) return [];
    // Drop malformed entries durably as well as refusing to submit them.
    try { await write(adapter, items); } catch { /* No raw-data diagnostics. */ }
    return isVerificationScopeCurrent(scope) ? items : [];
  });
}
/** `onlyIfRoom` skips the write rather than push out a route that is waiting. */
export function savePendingItem(item: PendingVerificationItem, scope = captureVerificationScope(item.ownerUserId), onlyIfRoom = false): Promise<void> {
  const adapter = store;
  return serialize(async () => {
    if (!adapter || !isVerificationScopeCurrent(scope) || scope.ownerUserId !== item.ownerUserId) return;
    const queue = await read(adapter);
    if (queue === null || !isVerificationScopeCurrent(scope)) return;
    // Expired and used-up routes are about to be deleted, so they take no room.
    const kept = onlyIfRoom
      ? queue.filter((i) => hasAttemptBudget(i) && !isExpired(i, item.lastAttemptAt))
      : queue;
    if (onlyIfRoom && kept.length >= MAX_PENDING_ITEMS) return;
    try { await write(adapter, upsertPending(kept, item)); } catch { /* Durability unavailable. */ }
  });
}
export function removePendingItem(clientSessionId: string, scope = captureVerificationScope(null)): Promise<void> {
  const adapter = store;
  return serialize(async () => {
    if (!adapter || !isVerificationScopeCurrent(scope)) return;
    const queue = await read(adapter);
    if (queue === null || !isVerificationScopeCurrent(scope)) return;
    const next = queue.filter((i) => i.clientSessionId !== clientSessionId ||
      (scope.ownerUserId !== null && i.ownerUserId !== scope.ownerUserId));
    try { await write(adapter, next); } catch { /* Durability unavailable. */ }
  });
}
/**
 * Why everything is being cleared.
 *
 * `ended`: someone signed out, reset progress or deleted the account. Nothing
 * with coordinates may stay. `found_signed_out`: the app looked for a stored
 * sign-in and there is none, which is every start of the app for a guest. The
 * guest's own unsaved walk is theirs to be offered, so that one stays.
 * `signedInAs`: this account has just signed in, so only its own walk stays.
 */
export type ClearReason = "ended" | "found_signed_out" | { signedInAs: string };

function walkThatStays(reason: ClearReason): ((owner: WalkOwner) => boolean) | undefined {
  if (reason === "ended") return undefined;
  if (reason === "found_signed_out") return (owner) => owner.kind === "guest";
  return (owner) => owner.kind === "account" && owner.userId === reason.signedInAs;
}

/** Invalidation is synchronous. Removal is ordered after any already-started
 * write and before later-generation writes. Await for a durable checkpoint;
 * total storage failure rejects instead of claiming erasure. */
export async function clearPendingQueue(reason: ClearReason = "ended"): Promise<void> {
  invalidateVerificationPrivacy();
  const adapter = store;
  const results = await Promise.allSettled([
    serialize(async () => { if (adapter) await write(adapter, []); }),
    /* Nobody has signed in on a guest's start, so an unreadable walk can wait
       for the ownership check at the next look. After a sign-in it may not. */
    eraseWalkDraft(walkThatStays(reason), reason === "found_signed_out"),
  ]);
  for (const result of results) if (result.status === "rejected") throw result.reason;
}
export function discardPendingVerifications(reason: ClearReason = "ended"): Promise<void> {
  const clearing = clearPendingQueue(reason);
  // Synchronous auth transitions may intentionally ignore the result; explicit
  // reset/sign-out actions await it before claiming durable erasure.
  void clearing.catch(() => {});
  return clearing;
}
