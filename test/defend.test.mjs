import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefenders, stepDefenders, hurtDefender, DEF } from '../js/defend.js';
const o = { on: true, fear: null, path: null, collide: (x, z) => [x, z], refuge: { x: 12, z: 1.4 } };
const mk = () => createDefenders([{ x: 5, z: 18, post: { x: 0, z: 4 } }]);
const run = (D, foes, s, opt = o) => { const out = []; for (let t = 0; t < s; t += 0.05) out.push(...stepDefenders(0.05, D, foes, opt)); return out; };
test('no raid: they stay off', () => { const D = mk(); run(D, [], 2, { ...o, on: false }); assert.equal(D[0].mode, 'off'); });
test('a raid: they run to their post, and hit what gets in', () => {
  const D = mk(); run(D, [], 8); assert.ok(Math.hypot(D[0].x, D[0].z - 4) < 0.5);
  const e = run(D, [{ x: 0, z: 1.5, y: 0, mode: 'idle' }], 6); assert.ok(e.filter((q) => q.k === 'strike').length >= 2);
});
test('they leave alone what is still outside the gate', () => { const D = mk(); run(D, [], 8); assert.equal(run(D, [{ x: 0, z: -2, mode: 'idle' }], 4).length, 0); });
test('hurt enough, they fall back, and come home after', () => {
  const D = mk(); run(D, [], 8); let gone = false; for (let i = 0; i < DEF.hp; i++) gone = hurtDefender(D[0]); assert.ok(gone); assert.equal(hurtDefender(D[0]), false);
  run(D, [], 8); assert.equal(D[0].mode, 'gone'); run(D, [], 25, { ...o, on: false }); assert.equal(D[0].mode, 'off'); assert.ok(Math.hypot(D[0].x - 5, D[0].z - 18) < 0.5);
});
test('they run from her', () => { const D = mk(); run(D, [], 8); const e = run(D, [], 0.1, { ...o, fear: { x: 0, z: -5 } }); assert.ok(e.some((q) => q.k === 'fall' && q.fear)); assert.equal(D[0].mode, 'flee'); });
