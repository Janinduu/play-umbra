import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetPostIn, type Store } from './forget';
import {
  CUSTOM_POSTS_KEY,
  CUSTOM_SEEN_KEY,
  customBestKey,
  dayPostKey,
  galleryKey,
  goalKey,
  postInfoKey,
  recordKey,
  resultKey,
  spreadKey,
  stickyKey,
  streakKey,
} from './keys';

/** A pretend storage that lives in memory, with just the parts the clean-up uses. */
function pretendStore(): Store & { names(): string[]; put(key: string, value: string): void } {
  const plain = new Map<string, string>();
  const lists = new Map<string, Map<string, number>>();
  const tables = new Map<string, Map<string, string>>();
  return {
    put: (key, value) => void plain.set(key, value),
    names: () => [...plain.keys(), ...lists.keys(), ...tables.keys()].sort(),
    get: async (key) => plain.get(key),
    del: async (...keys) => {
      for (const k of keys) {
        plain.delete(k);
        lists.delete(k);
        tables.delete(k);
      }
    },
    zRange: async (key) =>
      [...(lists.get(key) ?? new Map<string, number>()).entries()]
        .map(([member, score]) => ({ member, score }))
        .sort((a, b) => a.score - b.score),
    zRem: async (key, members) => {
      const list = lists.get(key);
      let n = 0;
      for (const m of members) if (list?.delete(m)) n++;
      if (list && list.size === 0) lists.delete(key);
      return n;
    },
    hDel: async (key, fields) => {
      const table = tables.get(key);
      let n = 0;
      for (const f of fields) if (table?.delete(f)) n++;
      if (table && table.size === 0) tables.delete(key);
      return n;
    },
    // Helpers for setting the scene (not part of Store).
    ...({
      addToList: (key: string, member: string, score: number) => {
        if (!lists.has(key)) lists.set(key, new Map());
        lists.get(key)?.set(member, score);
      },
      addToTable: (key: string, field: string, value: string) => {
        if (!tables.has(key)) tables.set(key, new Map());
        tables.get(key)?.set(field, value);
      },
    } as object),
  };
}
type Scene = ReturnType<typeof pretendStore> & {
  addToList(key: string, member: string, score: number): void;
  addToTable(key: string, field: string, value: string): void;
};

/** Two player-made puzzles (7 and 8), each played by two people, plus day 3 with its post. */
function scene(): Scene {
  const s = pretendStore() as Scene;
  for (const id of [7, 8]) {
    const post = 't3_puzzle' + id;
    s.put(postInfoKey(post), JSON.stringify({ kind: 'custom', id, drawing: 'drawing-' + id }));
    s.put(customBestKey(id), '[1,2,3]');
    s.put(stickyKey(post), 't1_results' + id);
    s.put(goalKey('c' + id), '9');
    s.put(recordKey('c' + id), '[1,2]');
    s.put(spreadKey('c' + id), 'spread');
    for (const player of ['t2_anna', 't2_ben']) {
      s.put(resultKey('c' + id, player), '{"name":"' + player + '"}');
      s.addToList(galleryKey('c' + id), player, 10);
    }
    s.addToTable(CUSTOM_SEEN_KEY, 'drawing-' + id, post);
    s.addToList(CUSTOM_POSTS_KEY, post, id);
  }
  s.put(postInfoKey('t3_day3'), JSON.stringify({ kind: 'daily', day: 3 }));
  s.put(dayPostKey(3), 't3_day3');
  s.put(resultKey(3, 't2_anna'), '{"name":"anna"}');
  s.put(streakKey('t2_anna'), '{"last":3,"count":2,"best":2}');
  return s;
}

test('deleting a player-made puzzle forgets everything about it, and nothing else', async () => {
  const s = scene();
  const before = s.names();
  assert.equal(await forgetPostIn(s, 't3_puzzle7'), 'custom');
  const gone = before.filter((k) => !s.names().includes(k));
  assert.deepEqual(gone.sort(), [
    customBestKey(7),
    galleryKey('c7'),
    goalKey('c7'),
    postInfoKey('t3_puzzle7'),
    recordKey('c7'),
    resultKey('c7', 't2_anna'),
    resultKey('c7', 't2_ben'),
    spreadKey('c7'),
    stickyKey('t3_puzzle7'),
  ].sort());
  // Puzzle 8 is untouched, still on the list of puzzles, and its drawing is still taken.
  assert.equal(await s.get(resultKey('c8', 't2_anna')), '{"name":"t2_anna"}');
  assert.deepEqual((await s.zRange(CUSTOM_POSTS_KEY, 0, -1, { by: 'rank' })).map((r) => r.member), ['t3_puzzle8']);
  assert.equal(await s.hDel(CUSTOM_SEEN_KEY, ['drawing-7']), 0, 'drawing 7 is free again');
  assert.equal(await s.hDel(CUSTOM_SEEN_KEY, ['drawing-8']), 1, 'drawing 8 was still taken');
  // The daily puzzle and the player's streak are untouched.
  assert.equal(await s.get(dayPostKey(3)), 't3_day3');
  assert.ok(await s.get(streakKey('t2_anna')));
});

test('deleting a day\'s post only frees the day for a new post; results stay', async () => {
  const s = scene();
  assert.equal(await forgetPostIn(s, 't3_day3'), 'daily');
  assert.equal(await s.get(dayPostKey(3)), undefined);
  assert.equal(await s.get(postInfoKey('t3_day3')), undefined);
  assert.equal(await s.get(resultKey(3, 't2_anna')), '{"name":"anna"}');
});

test('an old post that was already replaced does not free the day', async () => {
  const s = scene();
  s.put(dayPostKey(3), 't3_newer');
  await forgetPostIn(s, 't3_day3');
  assert.equal(await s.get(dayPostKey(3)), 't3_newer');
});

test('cleaning up twice, or for a post we never knew, does no harm', async () => {
  const s = scene();
  await forgetPostIn(s, 't3_puzzle7');
  const after = s.names();
  assert.equal(await forgetPostIn(s, 't3_puzzle7'), 'unknown');
  assert.equal(await forgetPostIn(s, 't3_stranger'), 'unknown');
  assert.deepEqual(s.names(), after);
});
