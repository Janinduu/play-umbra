import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOO_LATE, within } from './within.ts';

const after = <T>(ms: number, answer: T): Promise<T> => new Promise((r) => setTimeout(() => r(answer), ms));

test('work that is done in time gives its own answer', async () => {
  assert.equal(await within(200, after(5, 'done')), 'done');
});

test('work that takes too long is not waited for', async () => {
  const began = Date.now();
  assert.equal(await within(30, after(400, 'done')), TOO_LATE);
  assert.ok(Date.now() - began < 300);
});

test('no time left at all: too late at once', async () => {
  assert.equal(await within(0, after(50, 'done')), TOO_LATE);
  assert.equal(await within(-5, after(50, 'done')), TOO_LATE);
});

test('a failure in time is passed on; a failure after the limit is swallowed', async () => {
  await assert.rejects(within(200, Promise.reject(new Error('no'))), /no/);
  const late = new Promise<string>((_, no) => setTimeout(() => no(new Error('late')), 40));
  assert.equal(await within(5, late), TOO_LATE);
  await after(80, null);
});
