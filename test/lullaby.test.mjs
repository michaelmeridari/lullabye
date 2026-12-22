// The Lullaby's rules (js/lullaby.js), checked without a browser: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLullaby, stepLullaby, RULES, NOISE } from '../js/lullaby.js';

const opts = { rand: () => 0.5, isSafe: (x, z) => z > 0.5, bounds: { x0: -30, x1: 30, z0: -70, z1: -2 } };
const run = (L, secs, players = [], noisesAt = () => []) => {
  const ev = [];
  for (let t = 0; t < secs; t += 0.05) ev.push(...stepLullaby(L, 0.05, players, noisesAt(t), opts));
  return ev;
};

test('it hears a noise within its range and goes quiet to listen', () => {
  const L = createLullaby(0, -30);
  stepLullaby(L, 0.05, [], [{ x: 0, z: -40, r: NOISE.sprint, by: 'a' }], opts);
  assert.equal(L.mode, 'listen');
});

test('a crouched step far away is not heard', () => {
  const L = createLullaby(0, -30);
  stepLullaby(L, 0.05, [], [{ x: 0, z: -40, r: NOISE.crouch, by: 'a' }], opts);
  assert.equal(L.mode, 'drift');
});

test('after listening it hunts towards the last noise, not towards you', () => {
  const L = createLullaby(0, -30);
  const quiet = { id: 'a', x: 10, z: -30, moving: false, alive: true };
  run(L, RULES.listenTime + 0.2, [quiet], (t) => (t === 0 ? [{ x: -10, z: -30, r: 15, by: 'a' }] : []));
  assert.equal(L.mode, 'hunt');
  run(L, 2, [quiet]);
  assert.ok(L.x < -2, 'it went towards the noise');
});

test('repeated noise from one player locks it on, and silence breaks the lock', () => {
  const L = createLullaby(0, -30);
  const p = { id: 'a', x: 0, z: -45, moving: false, alive: true };
  run(L, 3 + RULES.wailQuiet + RULES.wailCry, [p], (t) => (Math.abs(t % 0.5) < 0.05 ? [{ x: p.x, z: p.z, r: 15, by: 'a' }] : []));
  assert.equal(L.mode, 'lock');
  assert.equal(L.lockId, 'a');
  p.x = 25; p.z = -10;               // gone quiet and far away
  run(L, RULES.loseLockTime + 0.5, [p]);
  assert.notEqual(L.mode, 'lock');
});

test('within reach while hunting it grabs, and eats after the lift', () => {
  const L = createLullaby(0, -30);
  L.mode = 'hunt'; L.target = { x: 0, z: -31 };
  const p = { id: 'a', x: 0, z: -31, moving: false, alive: true };
  const ev = run(L, RULES.grabTime + 0.3, [p]);
  assert.deepEqual(ev.map((e) => e.k), ['grab', 'eat']);
});

test('a friend making noise during the lift makes it drop you', () => {
  const L = createLullaby(0, -30);
  L.mode = 'hunt'; L.target = { x: 0, z: -31 };
  const p = { id: 'a', x: 0, z: -31, moving: false, alive: true }, friend = { id: 'b', x: 8, z: -30, moving: false, crouch: true, alive: true };
  const ev = run(L, 3, [p, friend], (t) => (t > 1 && t < 1.06 ? [{ x: 8, z: -30, r: NOISE.land, by: 'b' }] : []));
  assert.deepEqual(ev.map((e) => e.k).slice(0, 2), ['grab', 'drop']);
});

test('bumping into it while it drifts makes it listen, not kill', () => {
  const L = createLullaby(0, -30);
  const p = { id: 'a', x: 0.5, z: -30, moving: false, alive: true };
  const ev = stepLullaby(L, 0.05, [p], [], opts);
  assert.equal(ev.length, 0);
  assert.equal(L.mode, 'listen');
});

test('it never walks into town', () => {
  const L = createLullaby(0, -3);
  L.mode = 'lock'; L.lockId = 'a';
  const p = { id: 'a', x: 0, z: 0.4, moving: true, alive: true };
  run(L, 5, [p], () => [{ x: 0, z: 0.4, r: 15, by: 'a' }]);
  assert.ok(L.z <= 0.5);
});

test('noise from inside town does not reach it', () => {
  const L = createLullaby(0, -10);
  stepLullaby(L, 0.05, [], [{ x: 0, z: 4, r: NOISE.sprint, by: 'a' }], opts);
  assert.equal(L.mode, 'drift');
});

test('it keeps back from the gate, and wanders well out', () => {
  const L = createLullaby(0, -12);
  L.mode = 'hunt'; L.target = { x: 0, z: -2.5 };
  run(L, 10, []);
  assert.ok(L.z <= opts.bounds.z1 - RULES.gateBuffer + 1e-9);
  const W = createLullaby(0, -40); let maxZ = -Infinity, s = 1;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) { stepLullaby(W, 0.05, [], [], { ...opts, rand: r }); maxZ = Math.max(maxZ, W.z); }
  assert.ok(maxZ <= opts.bounds.z1 - RULES.wanderBuffer + 0.5, 'max z ' + maxZ);
});

test('it cannot see you through a wall', () => {
  const wall = (ax, az, bx, bz) => !((az - 2) * (bz - 2) < 0);   // a wall along z = 2
  const L = createLullaby(0, 0);
  stepLullaby(L, 0.05, [{ id: 'a', x: 0, z: 4, moving: true, alive: true }], [], { ...opts, isSafe: () => false, canSee: wall });
  assert.equal(L.mode, 'drift');
  L.face = Math.PI;                              // (facing them)
  stepLullaby(L, 0.05, [{ id: 'a', x: 0, z: -4, moving: true, alive: true }], [], { ...opts, isSafe: () => false, canSee: wall });
  assert.equal(L.mode, 'listen');
});

test('a crouch-walk in the open is only seen close', () => {
  const L = createLullaby(0, -30); L.face = Math.PI;
  stepLullaby(L, 0.05, [{ id: 'a', x: 0, z: -40.5, moving: true, crouch: true, alive: true }], [], opts);
  assert.equal(L.mode, 'drift'); L.face = Math.PI;
  stepLullaby(L, 0.05, [{ id: 'a', x: 0, z: -39.5, moving: true, crouch: true, alive: true }], [], opts);
  assert.equal(L.mode, 'listen');
});

test('it cannot grab you through a wall, and walls stop it', () => {
  const wall = (ax, az, bx, bz) => !((az + 31) * (bz + 31) < 0);           // a thin wall along z = -31
  const collide = (x, z) => [x, Math.max(z, -30.9)];                       // it can't cross it from the north side
  const L = createLullaby(0, -30);
  L.mode = 'hunt'; L.target = { x: 0, z: -31.5 };
  const p = { id: 'a', x: 0, z: -31.5, moving: false, alive: true };
  const ev = run(L, 3, [p]);
  const o = { ...opts, canSee: wall, collide };
  const L2 = createLullaby(0, -30); L2.mode = 'hunt'; L2.target = { x: 0, z: -31.5 };
  const ev2 = []; for (let t = 0; t < 3; t += 0.05) ev2.push(...stepLullaby(L2, 0.05, [p], [], o));
  assert.ok(ev.some((e) => e.k === 'grab'), 'grabs with no wall');
  assert.equal(ev2.length, 0, 'no grab through the wall');
  assert.ok(L2.z >= -30.9, 'the wall stopped it');
});

test('it walks round a tree in its way rather than getting stuck', () => {
  const tree = { x0: -0.4, x1: 0.4, z0: -35.4, z1: -34.6 };   // a trunk between it and where it's going
  const collide = (x, z, r) => {
    const cx = Math.max(tree.x0, Math.min(tree.x1, x)), cz = Math.max(tree.z0, Math.min(tree.z1, z));
    const d = Math.hypot(x - cx, z - cz);
    if (d >= r) return [x, z];
    if (d < 1e-6) return [x + r, z];
    return [cx + (x - cx) / d * r, cz + (z - cz) / d * r];
  };
  const L = createLullaby(0, -30);
  L.mode = 'hunt'; L.target = { x: 0, z: -40 };
  for (let t = 0; t < 8; t += 0.05) stepLullaby(L, 0.05, [], [], { ...opts, collide });
  assert.ok(L.z < -37, 'got past the tree, at z ' + L.z.toFixed(2));
});

test('a sprint in the open does not get you away once it is locked on', () => {
  const L = createLullaby(0, -30);
  const p = { id: 'a', x: 0, z: -36, moving: true, alive: true };
  L.mode = 'lock'; L.lockId = 'a';
  let maxD = 0;
  for (let t = 0; t < 12; t += 0.05) {
    p.x += 4.0 * 0.05;                     // sprinting across open ground, loud as it is
    stepLullaby(L, 0.05, [p], [{ x: p.x, z: p.z, r: NOISE.sprint, by: 'a' }], { ...opts, bounds: { x0: -100, x1: 100, z0: -100, z1: -2 } });
    if (L.mode === 'grab') break;
    maxD = Math.max(maxD, Math.hypot(p.x - L.x, p.z - L.z));
  }
  assert.ok(maxD < 10, 'it kept up (furthest ' + maxD.toFixed(1) + ' m)');
});

test('a friend makes a noise: it drops you and leaves you be long enough to get away', () => {
  const L = createLullaby(0, -20);
  L.mode = 'grab'; L.t = 0.5; L.victim = 'a';
  const me = { id: 'a', x: 0, z: -18.8, moving: false, crouch: false, alive: true }, friend = { id: 'b', x: 6, z: -20, moving: true, crouch: false, alive: true };
  const ev = stepLullaby(L, 0.1, [me, friend], [{ x: 6, z: -20, r: 18, by: 'b' }]);
  assert.ok(ev.some((e) => e.k === 'drop'));
  let regrab = false;
  for (let i = 0; i < 20; i++) for (const e of stepLullaby(L, 0.1, [me, friend], [])) if (e.k === 'grab' && e.id === 'a') regrab = true;
  assert.equal(regrab, false, 'not picked straight back up');
});

test('a gate being battered nearby is no rescue: only another player\'s noise makes it drop you', () => {
  const L = createLullaby(0, -20);
  L.mode = 'grab'; L.t = 0.5; L.victim = 'a';
  const me = { id: 'a', x: 0, z: -18.8, moving: false, crouch: false, alive: true };
  const ev = stepLullaby(L, 0.1, [me], [{ x: 0, z: -11, r: 20, by: 'gate' }]);
  assert.ok(!ev.some((e) => e.k === 'drop'), 'still holding you');
});

test('once everyone it was after is safe in town, it goes back to where it first noticed them', () => {
  const L = createLullaby(0, -40);
  const safe = (x, z) => z > 0.5;
  const p = { id: 'a', x: 0, z: -30, moving: true, crouch: false, alive: true };
  stepLullaby(L, 0.1, [p], [{ x: 0, z: -30, r: 15, by: 'a' }], { isSafe: safe });   // it hears you
  assert.ok(L.origin, 'remembers where it was');
  L.mode = 'hunt'; L.x = 0; L.z = -2; L.target = { x: 0, z: -1 };                  // it chased you to the gate
  p.z = 5;                                                                          // you're inside
  let back = null;
  for (let i = 0; i < 400 && !back; i++) { stepLullaby(L, 0.1, [p], [], { isSafe: safe }); if (L.mode === 'drift') back = { x: L.x, z: L.z }; }
  assert.ok(back && back.z < -35, `went back out (z ${back ? back.z.toFixed(1) : 'never gave up'})`);   // (then it wanders, anywhere)
});

test('locking on, she goes quiet, wails once, then comes; and not again until it has worn off', () => {
  const L = createLullaby(0, -30), p = { id: 'a', x: 0, z: -42, moving: true, alive: true }, ev = []; L.mode = 'hunt'; L.target = { x: 0, z: -42 }; L.face = Math.PI;
  const go = (s) => { for (let t = 0; t < s; t += 0.05) ev.push(...stepLullaby(L, 0.05, [p], [], opts)); };
  go(0.1); assert.equal(L.mode, 'wail'); const z = L.z; go(RULES.wailQuiet - 0.2); assert.equal(ev.length, 0, 'silence first');
  go(0.4); assert.equal(ev.filter((e) => e.k === 'wail').length, 1); assert.equal(L.z, z, 'she stands still for it'); go(1); assert.equal(L.mode, 'lock');
  L.mode = 'hunt'; L.t = 0; go(0.1); assert.equal(L.mode, 'lock', 'no second wail so soon');
});
test('behind her, she hardly sees you', () => {
  const sees = (z) => { const L = createLullaby(0, -30); L.face = Math.PI; stepLullaby(L, 0.05, [{ id: 'a', x: 0, z, moving: true, alive: true }], [], opts); return L.mode === 'listen'; };
  assert.ok(sees(-45), '15 m ahead'); assert.ok(!sees(-25), '5 m behind'); assert.ok(sees(-27.5), 'right behind her');
});

test('locked on she starts slowly and gathers pace; lose her sight of you and she races', () => {
  const far = (blind, secs) => { const L = createLullaby(0, -10), p = { id: 'a', x: 0, z: -60, moving: true, alive: true }; L.mode = 'lock'; L.lockId = 'a'; const o = { ...opts, bounds: { x0: -100, x1: 100, z0: -100, z1: -2 }, canSee: () => !blind }, at = [];
    for (let t = 0; t < secs; t += 0.05) { stepLullaby(L, 0.05, [p], [{ x: p.x, z: p.z, r: 80, by: 'a' }], o); at.push(L.z); } return at; };
  const s = far(false, 5), h = far(true, 5), went = (a, i, j) => a[i] - a[j];
  assert.ok(went(s, 0, 19) < 2.2, 'first second: slow'); assert.ok(went(s, 60, 99) > 2 * went(s, 0, 39), 'then much faster'); assert.ok(went(h, 0, 99) > 1.3 * went(s, 0, 99), 'faster still when you have gone from sight');
});
test('gone quiet and out of sight, she still loses you in the end', () => {
  const L = createLullaby(0, -20), p = { id: 'a', x: 0, z: -40, moving: false, alive: true }; L.mode = 'lock'; L.lockId = 'a'; L.senses = [{ x: 0, z: -30, by: 'a', at: 0 }];
  for (let t = 0; t < RULES.loseLockTime + 0.3; t += 0.05) { p.x = 40; stepLullaby(L, 0.05, [p], [], { ...opts, canSee: () => false }); } assert.notEqual(L.mode, 'lock');
});
