import test from 'node:test';
import assert from 'node:assert/strict';
import { songAt, SONGS } from '../js/audio.js';
test('her songs: all four in every four, never the same twice running, in changing orders', () => {
  const at = 44947520, l = Array.from({ length: 400 }, (_, i) => songAt(at + i)), orders = new Set();
  for (let i = 1; i < l.length; i++) assert.notEqual(l[i], l[i - 1]);
  for (let i = 0; i < l.length; i += 4) { assert.equal(new Set(l.slice(i, i + 4)).size, 4); orders.add(l.slice(i, i + 4).join()); }
  assert.ok(orders.size > 10); assert.equal(Object.keys(SONGS).length, 4);
});
