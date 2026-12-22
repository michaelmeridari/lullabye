import test from 'node:test';
import assert from 'node:assert/strict';
import { STORES, fill } from '../js/stores.js';
test('what is in a thing suits the thing, and there is never nothing', () => {
  let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = {};
  for (const k of Object.keys(STORES)) { n[k] = {}; for (let i = 0; i < 400; i++) { const l = fill(k, rnd); assert.ok(l.length >= STORES[k].n[0] && l.length <= STORES[k].n[1]); for (const q of l) { assert.ok(['food', 'supplies', 'bandage', 'stones'].includes(q)); n[k][q] = (n[k][q] || 0) + 1; } } }
  assert.ok(n.fridge.food > 5 * n.fridge.supplies); assert.ok(n.medbox.bandage > 2 * n.medbox.supplies); assert.equal(n.toolbox.food, undefined);
});
