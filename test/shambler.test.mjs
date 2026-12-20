// The shambler's rules (js/shambler.js): node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createShambler, stepShambler, hitShambler, inSlam, alertPack, SH } from '../js/shambler.js';

const opts = { isSafe: (x, z) => z > 0.5, bounds: { x0: -30, x1: 30, z0: -70, z1: -2 } };
const run = (S, secs, players = [], noisesAt = () => []) => {
  const ev = [];
  for (let t = 0; t < secs; t += 0.05) ev.push(...stepShambler(S, 0.05, players, noisesAt(t), opts));
  return ev;
};

test('it sees someone moving nearby and comes for them', () => {
  const S = createShambler(0, -30);
  const p = { id: 'a', x: 0, z: -37, moving: true, alive: true };
  run(S, 0.2, [p]);
  assert.equal(S.mode, 'chase');
  run(S, 2, [p]);
  assert.ok(S.z < -31, 'it moved towards them');
});

test('it does not see someone standing still a way off, or crouched still closer', () => {
  const S = createShambler(0, -30);
  run(S, 0.5, [{ id: 'a', x: 0, z: -39, moving: false, alive: true }]);
  assert.equal(S.mode, 'idle');
  run(S, 0.5, [{ id: 'a', x: 0, z: -34.5, moving: false, crouch: true, alive: true }]);
  assert.equal(S.mode, 'idle');
});

test('close up it winds up, then slams, then is open while it recovers', () => {
  const S = createShambler(0, -30);
  const p = { id: 'a', x: 0, z: -31.3, moving: true, alive: true };
  const ev = run(S, SH.windup + 0.4, [p]).filter((e) => e.k === 'slam');
  assert.equal(ev.length, 1);
  assert.equal(S.mode, 'recover');
  assert.ok(inSlam(ev[0], p.x, p.z), 'standing still in front of it, you get hit');
  assert.ok(!inSlam(ev[0], p.x + 2.5, p.z + 1), 'stepping aside, you do not');
});

test('a hit in its wind-up staggers it and there is no swipe', () => {
  const S = createShambler(0, -30);
  S.hp = 1000;
  const p = { id: 'a', x: 0, z: -31.3, moving: true, alive: true };
  run(S, 0.3, [p]);
  assert.equal(S.mode, 'windup');
  hitShambler(S, 10, false, 'a');
  assert.equal(S.mode, 'stagger');
  const ev = run(S, SH.stagger - 0.1, [p]);
  assert.equal(ev.length, 0);
});

test('hitting it makes it groan (loud), and enough hits kill it', () => {
  const S = createShambler(0, -30);
  let ev = hitShambler(S, 25, false, 'a');
  assert.deepEqual(ev.map((e) => e.k), ['groan']);
  ev = hitShambler(S, 25, false, 'a');
  ev = hitShambler(S, 25, false, 'a');
  assert.deepEqual(ev.map((e) => e.k), ['groan', 'die']);
  assert.equal(run(S, 2, [{ id: 'a', x: 0, z: -31, moving: true, alive: true }]).length, 0, 'the dead do not slam');
});

test('walking away outpaces it', () => {
  assert.ok(SH.chaseSpeed < 1.6);
});

test('it never follows you into town', () => {
  const S = createShambler(0, -5);
  run(S, 6, [{ id: 'a', x: 0, z: 2, moving: true, alive: true }], () => [{ x: 0, z: -3, r: 15, by: 'a' }]);
  assert.ok(S.z <= -2);
});

test('spotting someone makes it wail, and its pack comes too', () => {
  const all = [createShambler(0, -30, 1), createShambler(2, -30, 1), createShambler(10, -60, 2)];
  const ev = stepShambler(all[0], 0.05, [{ id: 'a', x: 0, z: -36, moving: true, alive: true }], [], opts);
  const alert = ev.find((e) => e.k === 'alert');
  assert.ok(alert);
  const woke = alertPack(all, all[0], alert.target);
  assert.deepEqual(woke, [all[1]], 'its pack-mate wakes; the far-off one of another pack does not');
  assert.equal(all[1].mode, 'chase');
});

test('a hit shoves it back', () => {
  const S = createShambler(0, -30);
  hitShambler(S, 10, true, 'a', 0, -28);
  assert.ok(S.z < -30.5);
});
