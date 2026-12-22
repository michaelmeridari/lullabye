// The shambler's rules (js/shambler.js): node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createShambler, stepShambler, hitShambler, inSlam, inGrab, alertPack, separate, createPack, stepPack, assignFlanks, shoveShambler, loseLimb, armsLeft, SH } from '../js/shambler.js';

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
  assert.equal(S.mode, 'notice', 'first it stops and looks');
  run(S, SH.notice + SH.noticeVary, [p]);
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
  const ev = run(S, SH.noticeClose + SH.windup + 0.4, [p]).filter((e) => e.k === 'slam');
  assert.equal(ev.length, 1);
  assert.equal(S.mode, 'recover');
  assert.ok(inSlam(ev[0], p.x, p.z), 'standing still in front of it, you get hit');
  assert.ok(!inSlam(ev[0], p.x + 2.5, p.z + 1), 'stepping aside, you do not');
});

test('a hit in its wind-up staggers it and there is no swipe', () => {
  const S = createShambler(0, -30);
  S.hp = 1000;
  const p = { id: 'a', x: 0, z: -31.3, moving: true, alive: true };
  run(S, SH.noticeClose + 0.3, [p]);
  assert.equal(S.mode, 'windup');
  hitShambler(S, 10, false, 'a');
  assert.equal(S.mode, 'stagger');
  const ev = run(S, SH.stagger - 0.1, [p]);
  assert.equal(ev.length, 0);
});

test('hitting it makes it groan; wear it down and it drops; it has to be finished on the ground', () => {
  const S = createShambler(0, -30);
  let ev = hitShambler(S, 25, false, 'a');
  assert.deepEqual(ev.map((e) => e.k).filter((k) => k !== 'limb'), ['groan']);
  hitShambler(S, 25, false, 'a');
  ev = hitShambler(S, 25, false, 'a');
  assert.ok(ev.some((e) => e.k === 'down'), 'worn down: it drops');
  assert.equal(S.mode, 'down');
  ev = hitShambler(S, 25, false, 'a', undefined, undefined, undefined, { zone: 'body' });
  assert.ok(!ev.some((e) => e.k === 'die'), 'a body blow on the ground does not finish it');
  ev = hitShambler(S, 25, false, 'a', undefined, undefined, undefined, { zone: 'head' });
  assert.ok(ev.some((e) => e.k === 'die'), 'a blow to the head finishes it');
  assert.equal(run(S, 2, [{ id: 'a', x: 0, z: -31, moving: true, alive: true }]).length, 0, 'the dead do not slam');
});

test('left on the ground, it gets back up', () => {
  const S = createShambler(0, -30);
  S.hp = 10; hitShambler(S, 25, false, 'a');
  assert.equal(S.mode, 'down');
  run(S, SH.downTime + SH.getUp + 0.2, []);
  assert.notEqual(S.mode, 'down'); assert.notEqual(S.mode, 'dead');
  assert.ok(S.hp >= SH.upHp);
});

test('body blows do half, glancing ones half again; a heavy knocks it down', () => {
  const a = createShambler(0, -30), b = createShambler(0, -30), c = createShambler(0, -30);
  hitShambler(a, 20, false, 'x', undefined, undefined, undefined, { zone: 'head' });
  hitShambler(b, 20, false, 'x', undefined, undefined, undefined, { zone: 'body' });
  hitShambler(c, 20, false, 'x', undefined, undefined, undefined, { zone: 'body', glance: true });
  assert.equal(SH.hp - a.hp, 20); assert.equal(SH.hp - b.hp, 10); assert.equal(SH.hp - c.hp, 5);
  const d = createShambler(0, -30);
  assert.ok(hitShambler(d, 10, true, 'x', undefined, undefined, undefined, { zone: 'body' }).some((e) => e.k === 'down'));
});

test('walking away outpaces it', () => {
  assert.ok(SH.chaseSpeed < 1.6);
});

test('it never follows you into town', () => {
  const S = createShambler(0, -5);
  run(S, 6, [{ id: 'a', x: 0, z: 2, moving: true, alive: true }], () => [{ x: 0, z: -3, r: 15, by: 'a' }]);
  assert.ok(S.z <= -2 - SH.gateBuffer + 1e-9, 'stops short of the gate');
});

test('a pack roams, but never up to the gate', () => {
  const B = { x0: -30, x1: 30, z0: -70, z1: -2 }, P = createPack(0, -20), members = [createShambler(0, -20), createShambler(1, -20)];
  let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let maxZ = -Infinity;
  for (let i = 0; i < 20000; i++) { stepPack(P, members, 0.05, r, B, () => 0); maxZ = Math.max(maxZ, P.z); }
  assert.ok(maxZ <= B.z1 - SH.roamBuffer + 1e-9);
});

test('they do not stand inside each other', () => {
  const a = createShambler(0, -30), b = createShambler(0.1, -30);
  separate([a, b]);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= SH.radius * 2 - 1e-9);
});

test('spotting someone makes it wail, and its pack comes too', () => {
  const all = [createShambler(0, -30, 1), createShambler(2, -30, 1), createShambler(10, -60, 2)];
  const ev = run(all[0], SH.notice + SH.noticeVary + 0.2, [{ id: 'a', x: 0, z: -36, moving: true, alive: true }]);
  const alert = ev.find((e) => e.k === 'alert');
  assert.ok(alert);
  const woke = alertPack(all, all[0], alert.target);
  assert.deepEqual(woke, [all[1]], 'its pack-mate wakes; the far-off one of another pack does not');
  assert.equal(all[1].mode, 'notice');
  run(all[1], 1); assert.equal(all[1].mode, 'chase');
});

test('a hit shoves it back', () => {
  const S = createShambler(0, -30);
  hitShambler(S, 10, true, 'a', 0, -28);
  assert.ok(S.z < -30.5);
});

test('once you are inside town they give up and go back out', () => {
  const S = createShambler(0, -12);
  const p = { id: 'a', x: 0, z: -15, moving: true, alive: true };
  run(S, 1.2, [p]);
  assert.equal(S.mode, 'chase');
  p.z = 3;                                   // through the gate
  run(S, 0.2, [p]);
  assert.equal(S.mode, 'idle');
});

test('once hunting, it spots someone standing still further off', () => {
  const S = createShambler(0, -30);
  const still = { id: 'a', x: 0, z: -40, moving: false, alive: true };
  run(S, 0.2, [still]);
  assert.equal(S.mode, 'idle', 'idle, 10 m off, it misses you');
  S.mode = 'chase'; S.target = { id: 'b', x: 0, z: -60 }; S.seenAt = S.clock;
  run(S, 0.1, [still]);
  assert.equal(S.target.id, 'a', 'hunting, it spots you');
});

test('a grabber grabs only when another is close; alone it swipes', () => {
  const p = { id: 'a', x: 0, z: -31.3, moving: true, alive: true };
  const G = createShambler(0, -30); G.grabber = true;
  run(G, SH.noticeClose + 0.2, [p]);
  assert.equal(G.mode, 'windup', 'alone: a normal swipe');
  const G2 = createShambler(0, -30); G2.grabber = true;
  const mate = createShambler(1.5, -33); mate.mode = 'chase';
  const ev = [];
  for (let t = 0; t < SH.noticeClose + 0.8; t += 0.05) ev.push(...stepShambler(G2, 0.05, [p], [], { ...opts, others: [G2, mate] }));
  assert.ok(ev.some((e) => e.k === 'clutch'), 'with a friend near: it grabs');
  assert.equal(G2.mode, 'hold');
  assert.ok(inGrab(ev.find((e) => e.k === 'clutch'), p.x, p.z));
});

test('hitting a grabber, or breaking free, makes it let go', () => {
  const G = createShambler(0, -30); G.mode = 'hold';
  assert.ok(hitShambler(G, 5, false, 'b').some((e) => e.k === 'release'));
  assert.equal(G.mode, 'stagger');
  const H = createShambler(0, -30); H.mode = 'hold';
  shoveShambler(H);
  assert.equal(H.mode, 'stagger');
});

test('they fan out round you: the nearest comes straight, the rest to either side', () => {
  const t = { id: 'a', x: 0, z: -40 };
  const all = [createShambler(0, -30), createShambler(0.5, -28), createShambler(-0.5, -27)];
  all.forEach((S) => { S.mode = 'chase'; S.target = { ...t }; });
  assignFlanks(all);
  assert.equal(all[0].flank, 0);
  assert.ok(all[1].flank > 0 && all[2].flank < 0);
  const p = { id: 'a', x: 0, z: -40, moving: true, alive: true };
  for (let i = 0; i < 60; i++) for (const S of all) stepShambler(S, 0.05, [p], [], { ...opts, others: all });
  assert.ok(all[1].x > 1 && all[2].x < -1, 'the flankers went wide: ' + all[1].x.toFixed(1) + ', ' + all[2].x.toFixed(1));
});

// a low rock (1.2 m) between x -1 and 1, z -31.2 to -30.8
const rock = { x0: -1, x1: 1, z0: -31.2, z1: -30.8, h: 1.2 };
const seeRock = (ax, az, bx, bz, hb = 1, ha = hb) => {
  if (rock.h < Math.min(ha, hb)) return true;
  const t = (rock.z0 + rock.z1) / 2;
  if ((az - t) * (bz - t) >= 0) return true;
  const x = ax + (bx - ax) * (t - az) / (bz - az);
  return x < rock.x0 || x > rock.x1;
};
const collideRock = (x, z, r) => {
  const cx = Math.max(rock.x0, Math.min(rock.x1, x)), cz = Math.max(rock.z0, Math.min(rock.z1, z)), d = Math.hypot(x - cx, z - cz);
  if (d >= r) return [x, z];
  if (d < 1e-6) return [x, z > -31 ? rock.z1 + r : rock.z0 - r];
  return [cx + (x - cx) / d * r, cz + (z - cz) / d * r];
};

test('it swipes over a low rock at someone standing behind it', () => {
  const S = createShambler(0, -30.2);
  const p = { id: 'a', x: 0, z: -31.6, moving: false, alive: true };
  const ev = [];
  for (let t = 0; t < 2; t += 0.05) ev.push(...stepShambler(S, 0.05, [p], [], { ...opts, canSee: seeRock, collide: collideRock }));
  assert.ok(ev.some((e) => e.k === 'slam'));
});

test('crouched behind a low rock, it works its way round to you', () => {
  const S = createShambler(0, -30.2);
  const p = { id: 'a', x: 0, z: -31.8, moving: false, crouch: true, alive: true };
  S.mode = 'chase'; S.target = { id: 'a', x: 0, z: -31.8 }; S.seenAt = 0;
  const ev = [];
  for (let t = 0; t < 6; t += 0.05) { S.seenAt = S.clock; ev.push(...stepShambler(S, 0.05, [p], [], { ...opts, canSee: seeRock, collide: collideRock })); }
  assert.ok(ev.some((e) => e.k === 'slam'), 'got round and struck (ended at ' + S.x.toFixed(1) + ', ' + S.z.toFixed(1) + ', ' + S.mode + ')');
});

test('limbs come off: forearm or whole arm, and a one-armed one cannot grab', () => {
  const S = createShambler(0, -30);
  let n = 0; while (loseLimb(S, () => 0.99)) n++;
  assert.equal(armsLeft(S), 0);
  assert.ok(n >= 2 && n <= 4);
  const G = createShambler(0, -30); G.grabber = true; loseLimb(G, () => 0);   // loses its left forearm
  const p = { id: 'a', x: 0, z: -31.3, moving: true, alive: true };
  const mate = createShambler(1.5, -33); mate.mode = 'chase';
  for (let t = 0; t < SH.noticeClose + 0.3; t += 0.05) stepShambler(G, 0.05, [p], [], { ...opts, others: [G, mate] });
  assert.equal(G.mode, 'windup', 'one arm: it swipes instead');
});

test('hits knock limbs off now and then, heavy ones more often', () => {
  let light = 0, heavy = 0;
  for (let i = 0; i < 2000; i++) {
    const a = createShambler(0, -30); a.hp = 1e9; if (hitShambler(a, 1, false, 'x').some((e) => e.k === 'limb')) light++;
    const b = createShambler(0, -30); b.hp = 1e9; if (hitShambler(b, 1, true, 'x').some((e) => e.k === 'limb')) heavy++;
  }
  assert.ok(light > 200 && light < 420, 'light ' + light);
  assert.ok(heavy > 700 && heavy < 900, 'heavy ' + heavy);
});

test('sent on a raid, an idle shambler heads for its goal instead of shuffling about', () => {
  const S = createShambler(0, -40);
  for (let i = 0; i < 100; i++) stepShambler(S, 0.1, [], [], { goal: () => ({ x: 0, z: -20 }) });
  assert.ok(S.z > -27, `walked towards the goal (z ${S.z.toFixed(1)})`);
  assert.equal(S.mode, 'idle');
});

test('a route to somewhere it no longer wants to go is dropped', () => {
  const S = createShambler(0, 0);
  S.route = [{ x: -20, z: 0 }]; S.routeTo = { x: -20, z: 0 }; S.routeAt = 0;
  for (let i = 0; i < 10; i++) stepShambler(S, 0.1, [], [], { goal: () => ({ x: 10, z: 0 }), path: () => null });
  assert.ok(S.x > 0, `went the new way (x ${S.x.toFixed(2)})`);
});

test('you can come up behind it: it sees well ahead, half as far to the side, hardly at all behind', () => {
  const sees = (x, z, crouch = false) => { const S = createShambler(0, -30); S.face = Math.PI; S.wander = { x: 0, z: -30 }; stepShambler(S, 0.05, [{ id: 'a', x, z, moving: true, crouch, alive: true }], [], opts); return S.mode === 'notice'; };
  assert.ok(sees(0, -46), '16 m ahead'); assert.ok(!sees(12, -30), '12 m to the side'); assert.ok(sees(8, -30), '8 m to the side');
  assert.ok(!sees(0, -25), '5 m behind'); assert.ok(!sees(0, -28, true), 'crouched 2 m behind'); assert.ok(sees(0, -28.5), 'walking right up behind it');
});
test('a noise makes it stop and turn before it goes to look', () => {
  const S = createShambler(0, -30); S.face = Math.PI; stepShambler(S, 0.05, [], [{ x: 6, z: -30, r: 15, by: 'a' }], opts); assert.equal(S.mode, 'notice');
  const x = S.x; for (let t = 0; t < 0.7; t += 0.05) stepShambler(S, 0.05, [], [], opts); assert.equal(S.x, x); assert.ok(Math.abs(S.face - Math.PI / 2) < 0.4);
  for (let t = 0; t < 2; t += 0.05) stepShambler(S, 0.05, [], [], opts); assert.ok(S.x > 0.5);
});
