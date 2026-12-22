import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, createPack, add, take, count, canFit, fits, place, tidy, changeBack, shapeOf, spill, START, worn } from '../js/items.js';
const overlap = (p) => { const s = new Set(); for (const i of p.items) for (const [a, b] of shapeOf(i.k, i.r).cells) { const x = i.x + a, y = i.y + b, k = x + ',' + y; if (s.has(k) || x < 0 || y < 0 || x >= p.w || y >= p.h) return true; s.add(k); } return false; };
test('things take up their squares: 20 tins, or 10 supplies, fill a satchel', () => {
  const p = createPack(); assert.equal(add(p, 'food', 25), 20); assert.ok(!canFit(p, 'food')); const q = createPack(); assert.equal(add(q, 'supplies', 25), 10); assert.ok(!overlap(p) && !overlap(q));
});
test('stones go three to a square', () => { const p = createPack(); add(p, 'stones', 4); assert.equal(p.items.length, 2); assert.equal(count(p, 'stones'), 4); assert.equal(take(p, 'stones', 2), 2); assert.equal(count(p, 'stones'), 2); });
test('it turns a thing to make it go in', () => { const p = createPack(); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) p.items.push({ id: p.next++, k: 'food', x, y, r: 0, n: 1 }); assert.equal(add(p, 'pipe'), 1); assert.equal(p.items.at(-1).r % 2, 1); assert.ok(!overlap(p)); });
test('odd shapes fit into each other', () => { const p = createPack(); p.items.push({ id: 90, k: 'axe', x: 0, y: 0, r: 0, n: 1 }); assert.ok(fits(p, 'food', 2, 1)); assert.ok(!fits(p, 'food', 1, 1)); });
test('you can shift a thing over its own squares, but not onto another', () => { const p = createPack(); add(p, 'vest'); add(p, 'food'); const v = p.items[0], f = p.items[1]; assert.ok(place(p, v.id, 3, 1, 0)); assert.ok(place(p, v.id, 2, 1, 0)); assert.ok(!place(p, f.id, 2, 1, 0)); assert.ok(!place(p, v.id, 4, 0, 0)); });
test('any random haul stays in its squares, and tidying never loses anything', () => {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, K = Object.keys(ITEMS);
  for (let t = 0; t < 200; t++) { const p = createPack(['satchel', 'ruck', 'frame'][t % 3]); for (let i = 0; i < 30; i++) { if (r() < 0.8) add(p, K[r() * K.length | 0]); else if (p.items.length) p.items.splice(r() * p.items.length | 0, 1); } const was = p.items.map((i) => i.k + i.n).sort().join(); assert.ok(!overlap(p)); tidy(p); assert.ok(!overlap(p)); assert.equal(p.items.map((i) => i.k + i.n).sort().join(), was); }
});
test('a bigger pack takes it all across; a smaller one refuses if it will not go', () => { const p = createPack('frame'); add(p, 'food', 42); assert.ok(!changeBack(p, 'satchel')); assert.equal(p.w, 7); take(p, 'food', 30); assert.ok(changeBack(p, 'satchel')); assert.ok(!overlap(p)); assert.equal(count(p, 'food'), 12); });
test('what you wear', () => { assert.equal(worn.loud(START), 1); assert.ok(worn.loud({ body: 'plate', back: 'frame', feet: null }) > 1.7); assert.ok(worn.loud({ body: 'quilt', back: 'satchel', feet: 'felt' }) < 1); assert.deepEqual(spill(createPack(), START), []); });
