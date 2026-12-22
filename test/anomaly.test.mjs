import test from 'node:test'; import assert from 'node:assert/strict';
import { placesFor } from '../js/anomaly.js'; import { roadX, FAR } from '../js/world.js';
test('the same day puts them in the same places for everyone, and the next day somewhere else', () => {
  assert.deepEqual(placesFor(20431), placesFor(20431)); let same = 0; for (let d = 100; d < 160; d++) if (JSON.stringify(placesFor(d)) === JSON.stringify(placesFor(d + 1))) same++; assert.equal(same, 0);
});
test('four hushes and five cold spots, never overlapping, never at the gate or in a refuge', () => {
  const O = { x: roadX(-111), z: -111 }; for (let d = 0; d < 400; d++) { const l = placesFor(d); assert.equal(l.filter((q) => q.kind === 'hush').length, 4); assert.equal(l.filter((q) => q.kind === 'cold').length, 5);
    for (const q of l) { assert.ok(q.z < -20); assert.ok(Math.hypot(q.x - O.x, q.z - O.z) > 7 + q.r); assert.ok(Math.hypot(q.x - FAR.x, q.z - FAR.z) > 7 + q.r - 1); for (const p of l) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > p.r + q.r); } }
});
