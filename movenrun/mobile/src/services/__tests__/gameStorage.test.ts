import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyCopyKey, guardGameStorage, setAsideKey } from "../gameStorage";

const NAME = "game";
const GOOD = JSON.stringify({ state: { totalXp: 4820, streak: 23 }, version: 12 });
const EMPTY = JSON.stringify({ state: { totalXp: 0, streak: 0 }, version: 12 });

function phone(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const fail = { reads: 0, writes: false };
  let day = "2026-12-23";
  const storage = guardGameStorage({
    getItem: async (key) => { if (fail.reads > 0) { fail.reads -= 1; throw new Error("disk"); } return files.get(key) ?? null; },
    setItem: async (key, value) => { if (fail.writes) throw new Error("full"); files.set(key, value); },
    removeItem: async (key) => { files.delete(key); },
  }, NAME, { today: () => day, wait: async () => undefined });
  return { storage, files, fail, setDay: (next: string) => { day = next; } };
}

test("one failed read is tried again and the game is there", async () => {
  const p = phone({ [NAME]: GOOD });
  p.fail.reads = 1;
  assert.equal(await p.storage.getItem(NAME), GOOD);
});

test("when reading keeps failing, nothing is written over the game", async () => {
  const p = phone({ [NAME]: GOOD });
  p.fail.reads = 2;
  await assert.rejects(async () => p.storage.getItem(NAME));
  await p.storage.setItem(NAME, EMPTY);
  assert.equal(p.files.get(NAME), GOOD);
  assert.equal(await p.storage.getItem(NAME), GOOD, "and trying again finds it");
  await p.storage.setItem(NAME, EMPTY);
  assert.equal(p.files.get(NAME), EMPTY, "writing works once it was read");
});

test("nothing is written before the first read, and a new phone can write after it", async () => {
  const p = phone();
  await p.storage.setItem(NAME, EMPTY);
  assert.equal(p.files.has(NAME), false);
  assert.equal(await p.storage.getItem(NAME), null);
  await p.storage.setItem(NAME, EMPTY);
  assert.equal(p.files.get(NAME), EMPTY);
});

test("damaged text is set aside and the daily copy takes its place", async () => {
  const p = phone({ [NAME]: GOOD });
  await p.storage.getItem(NAME);
  p.files.set(NAME, GOOD.slice(0, 20));
  assert.equal(await p.storage.getItem(NAME), GOOD);
  assert.equal(p.files.get(setAsideKey(NAME)), GOOD.slice(0, 20));
});

test("damaged text without a copy is kept, and only then may a new game start", async () => {
  const p = phone({ [NAME]: "null" });
  p.fail.writes = true;
  await assert.rejects(async () => p.storage.getItem(NAME));
  assert.equal(p.files.get(NAME), "null");
  p.fail.writes = false;
  assert.equal(await p.storage.getItem(NAME), null);
  assert.equal(p.files.get(setAsideKey(NAME)), "null");
});

test("the copy is made once a day, and failing to make it does not cost the game", async () => {
  const p = phone({ [NAME]: GOOD });
  await p.storage.getItem(NAME);
  p.files.set(NAME, EMPTY);
  await p.storage.getItem(NAME);
  assert.equal(p.files.get(dailyCopyKey(NAME)), `2026-12-23\n${GOOD}`);
  p.setDay("2026-12-24");
  p.fail.writes = true;
  assert.equal(await p.storage.getItem(NAME), EMPTY);
  p.fail.writes = false;
  await p.storage.getItem(NAME);
  assert.equal(p.files.get(dailyCopyKey(NAME)), `2026-12-24\n${EMPTY}`);
});

test("a game that was read but cannot be loaded is not written over", async () => {
  const p = phone({ [NAME]: GOOD });
  await p.storage.getItem(NAME);
  p.storage.block();
  await p.storage.setItem(NAME, EMPTY);
  assert.equal(p.files.get(NAME), GOOD);
});

test("resetting progress removes the copies", async () => {
  const p = phone({ [NAME]: GOOD, [setAsideKey(NAME)]: "x" });
  await p.storage.getItem(NAME);
  await p.storage.forgetCopies();
  assert.deepEqual([...p.files.keys()], [NAME]);
});
