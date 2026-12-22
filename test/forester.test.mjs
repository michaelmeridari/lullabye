import test from 'node:test'; import assert from 'node:assert/strict';
import { strayOf, roadX, LINE, FAR } from '../js/world.js'; import { straying } from '../js/forester.js';
const run = (speed, max = 60) => { let m = 0, x = roadX(-50) + LINE, t = 0; while (m < 1 && t < max) { t += 0.05; x += speed * 0.05; m = straying(m, strayOf(x, -50), 0.05); } return t; };
test('a dash into the trees ends in seconds, but with time for all three warnings', () => { const t = run(4); assert.ok(t > 7 && t < 12, String(t)); });
test('hanging about just past the line gives you a good while', () => { let m = 0, t = 0; while (m < 1) { t += 0.05; m = straying(m, 0.5, 0.05); } assert.ok(t > 14, String(t)); });
test('go back and it lets you', () => { assert.equal(straying(0.9, 0, 6), 0); });
test('the road, the refuges, the works and the town are never its ground', () => { for (let z = 40; z > -398; z--) for (const d of [-8, 0, 8]) assert.equal(strayOf(roadX(z) + d, z), 0); assert.equal(strayOf(25, -270), 0); assert.equal(strayOf(-20.5, -93), 0); assert.equal(strayOf(FAR.x + 6, FAR.z), 0); });
test('at night it has less patience', () => assert.ok(straying(0, 5, 1, 1.35) > straying(0, 5, 1)));
