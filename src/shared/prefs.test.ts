import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergePrefs, readPrefs } from './prefs.ts';

test('settings keep only the known choices', () => {
  assert.deepEqual(readPrefs({ motion: 'less', nudges: false, gallery: 'night', sound: true, met: true }), {
    motion: 'less',
    nudges: false,
    gallery: 'night',
    sound: true,
    met: true,
  });
  // Sound is a plain yes or no. Anything else leaves it off.
  assert.deepEqual(readPrefs({ sound: 'loud' }), {});
  assert.deepEqual(readPrefs({ sound: false }), { sound: false });
  assert.deepEqual(readPrefs({ joined: true }), { joined: true });
  assert.deepEqual(readPrefs({ joined: 'yes' }), {});
  // Anything else is dropped: no free text, no unknown keys.
  assert.deepEqual(readPrefs({ motion: 'wild', nudges: 'yes', gallery: 'pink', met: 'x', note: 'hello' }), {});
  assert.deepEqual(readPrefs('{"gallery":"day","extra":1}'), { gallery: 'day' });
  assert.deepEqual(readPrefs('not json'), {});
  assert.deepEqual(readPrefs(null), {});
  assert.deepEqual(readPrefs(undefined), {});
  assert.deepEqual(readPrefs(7), {});
});

test('a change is laid over the old settings', () => {
  assert.deepEqual(mergePrefs({ motion: 'less', nudges: false }, { nudges: true }), { motion: 'less', nudges: true });
  assert.deepEqual(mergePrefs({ gallery: 'night' }, { gallery: 'auto', met: true }), { gallery: 'auto', met: true });
  // A bad change changes nothing.
  assert.deepEqual(mergePrefs({ motion: 'full' }, { motion: 'sideways' } as never), { motion: 'full' });
});
