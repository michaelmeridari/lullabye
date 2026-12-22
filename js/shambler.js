// The shambler: a reg. Zombie-like, roams in packs, moans as it goes so you hear a pack coming.
// One on its own is easy to put down; the danger is the pack, and the noise of the fight carrying
// to the Lullaby. When one spots you it wails, and the rest of the pack comes.
// Pure rules, no three.js, so they can be tested: node --test test/
//
//   const S = createShambler(x, z);
//   const events = stepShambler(S, dt, players, noises, { isSafe, canSee, collide, path, bounds });
//     players: [{ id, x, z, moving, crouch, alive }]
//     noises:  [{ x, z, r, by }]
//   events: [{ k: 'slam', x, z, face }]   it brings its arms down: whoever is in front of it, close, is hit
//   hitShambler(S, dmg, heavy, by, fromX, fromZ) → [{ k: 'groan', by }] (a loud noise), [{ k: 'die' }]
//   events from stepShambler also include { k: 'alert', target } when it first spots someone:
//   alertPack(all, S, target) then sets the rest of its pack (and any close by) on them.
//   stepPack(pack, dt, rand, bounds, roadX) moves a pack's roaming centre; members drift round it.
//
// Modes: idle (shuffles about near home), notice (it stops, turns to what it heard or saw, and works it out), chase (after a player it senses), windup (arms up: the tell,
// your cue to dodge), recover (after a slam: open to hits), stagger (a heavy hit broke its wind-up), dead.
import { view } from './senses.js';

export const SH = {
  hp: 55,                           // three quick hits, or a heavy one and a quick one
  shuffle: 0.45, chaseSpeed: 1.4,   // m/s: slower than your walk (1.6), so walking away works, slowly
  hear: 0.8,                        // it hears noises within this share of their radius
  sightStillHunting: 12,            // m: once it is after someone it is sharper: it spots you standing still within 12
  sight: 18, sightStill: 8,         // m: it sees you moving within 18 (better than the Lullaby), standing still within 8 (crouched: half)
  notice: 0.55, noticeHeard: 0.8, noticeVary: 0.6, noticeClose: 0.35,   // s it stands working out what it saw / heard (plus up to `vary`); less if you're right on it
  forget: 8,                        // s without sensing anyone: it gives up and goes back to shuffling
  reach: 1.6,                       // m: starts its wind-up when you are this close
  windup: 0.75, recover: 0.9, stagger: 0.9,
  slamRange: 2.1, slamArc: 0.9,     // m and radians either side: who the swipe hits (checked by each player)
  damage: 20, blocked: 0.35,        // a block takes most of it now: one is easy, the pack is the danger
  radius: 0.4,
  knock: 0.35, knockHeavy: 0.9,     // m it is shoved back by a hit
  alertRange: 18,                   // m: its wail reaches the rest of the pack and any others this close
  packSpeed: 0.35,                  // m/s: how fast a pack's roaming centre wanders
  // grabbers: some of them grab rather than swipe, but only when another is close to make use of it
  grabWindup: 0.45, grabRange: 1.7, grabArc: 0.6,  // arms thrust straight out: a different tell from the swipe
  hold: 2.4,                        // s it holds on, unless you break free (mash Space) or a friend hits it
  struggle: 4,                      // presses of Space to break free
  bite: 4, biteEvery: 0.6,          // damage while held
  flankDist: 4, flankFrom: 4.5,     // m: flankers aim this far to the side of you until they're this close
  // limbs: they come off. More often with a heavy hit; now and then one just rots off.
  limbLight: 0.15, limbHeavy: 0.4, headOnKill: 0.35, rotOff: 1 / 240,   // chance a hit / a killing heavy hit / per second roaming
  dropChance: 0.3,                  // not every reg carries something (bosses always do)
  // they don't stay down: wear one down and it drops, then gets back up unless you finish it
  downTime: 5, getUp: 1.0, upHp: 25,  // s on the ground, s to get up, the health it gets up with
  bodyHit: 0.5, glance: 0.5,        // body hits do half (the head takes the full blow); a glancing blow halves again
  gateBuffer: 0,                    // m: the gate is the line; chasing, they follow you right up to it (the outskirts are calm, not safe)
  roamBuffer: 36,                   // m: and roam no closer to town than this (about 26 m past the outer gate: out of sight of it)
  groan: 22,                        // m: the noise it makes when hit (a fight carries)
};

export const createShambler = (x, z, pack = 0) => ({ x, z, pack, limbs: { foreL: true, foreR: true, armL: true, armR: true, head: true }, home: { x, z }, face: Math.PI, hp: SH.hp, mode: 'idle', t: 0, clock: 0, target: null, seenAt: -99, speed: 0, wander: null });

const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function stepShambler(S, dt, players, noises, opts = {}) {
  const chase = SH.chaseSpeed * (1 + 0.22 * (opts.night || 0));      // quicker in the dark: still slower than a walk, but not by much
  const ev = [];
  if (S.mode === 'dead') return ev;
  if (S.mode === 'down' || S.mode === 'getup') { S.clock += dt; S.t += dt; if (S.mode === 'down' && S.t >= SH.downTime) { S.mode = 'getup'; S.t = 0; } else if (S.mode === 'getup' && S.t >= SH.getUp) { S.hp = Math.max(S.hp, SH.upHp); S.mode = 'chase'; S.t = 0; } return ev; }
  const isSafe = opts.isSafe || (() => false), canSee = opts.canSee || (() => true);
  const B = opts.bounds || { x0: -40, x1: 40, z0: -80, z1: 10 };
  S.clock += dt; S.t += dt;
  const go = (m) => { S.mode = m; S.t = 0; };
  const alive = players.filter((p) => p.alive && !isSafe(p.x, p.z));

  // (it doesn't hear players who are already safe in town, even if their noise carries outside)
  const safeIds = new Set(players.filter((p) => isSafe(p.x, p.z)).map((p) => p.id));
  // senses: it sees better than the Lullaby (still things too, close up) and hears less well
  let seen = null, bestD = Infinity;
  for (const p of alive) {
    const d = d2(S, p), range = (p.moving ? SH.sight : S.mode === 'idle' ? SH.sightStill : SH.sightStillHunting) * (p.crouch ? 0.5 : 1)
      // it sees best ahead of it; but it won't lose someone it's after just because it's stepping round something
      * (S.mode !== 'idle' && S.mode !== 'notice' && S.target && S.target.id === p.id && S.clock - S.seenAt < 1 ? 1 : view(S.face, p.x - S.x, p.z - S.z));
    if (d <= range && d < bestD && canSee(S.x, S.z, p.x, p.z, p.crouch ? 1.0 : 1.6, 1.6)) { seen = p; bestD = d; }
  }
  if (seen) {
    S.target = { id: seen.id, x: seen.x, z: seen.z }; S.seenAt = S.clock;
  }
  else for (const n of noises) if (!isSafe(n.x, n.z) && !safeIds.has(n.by) && d2(S, n) <= n.r * SH.hear && n.by !== 'sh') { S.target = { id: n.by, x: n.x, z: n.z }; S.seenAt = S.clock; }

  const moveTo = (tx, tz, speed) => {
    const len = Math.hypot(tx - S.x, tz - S.z);
    if (len < 0.05) { S.speed = 0; return true; }
    if (S.route && S.routeTo && Math.hypot(S.routeTo.x - tx, S.routeTo.z - tz) > 2) S.route = null;   // it's after something else now
    if (opts.path && (S.stuck || 0) > 0.4 && (!S.route || S.clock - S.routeAt > 1)) { S.route = opts.path(S.x, S.z, tx, tz, SH.radius); S.routeAt = S.clock; S.routeTo = { x: tx, z: tz }; S.stuck = 0; }
    while (S.route && S.route.length && Math.hypot(S.route[0].x - S.x, S.route[0].z - S.z) < 0.4) S.route.shift();
    if (S.route && !S.route.length) S.route = null;
    const gx = S.route ? S.route[0].x : tx, gz = S.route ? S.route[0].z : tz;
    const dx = gx - S.x, dz = gz - S.z, gl = Math.hypot(dx, dz) || 1e-6, s = Math.min(gl, speed * dt);
    let nx = S.x + dx / gl * s, nz = S.z + dz / gl * s;
    if (isSafe(nx, nz)) { S.speed = 0; return true; }
    if (opts.collide) {
      [nx, nz] = opts.collide(nx, nz, SH.radius);
      const progress = Math.hypot(gx - S.x, gz - S.z) - Math.hypot(gx - nx, gz - nz);
      S.stuck = progress < s * 0.3 ? (S.stuck || 0) + dt : 0;
    }
    S.x = Math.max(B.x0, Math.min(B.x1, nx)); S.z = Math.max(B.z0, Math.min(B.z1 - SH.gateBuffer, nz));
    S.speed = speed; S.face = Math.atan2(dx, dz);
    return len - s < 0.3;
  };
  const turnTo = (x, z, k) => { let d = Math.atan2(x - S.x, z - S.z) - S.face; d = Math.atan2(Math.sin(d), Math.cos(d)); S.face += d * Math.min(1, k * dt); };

  switch (S.mode) {
    case 'idle': {
      if ((opts.rand || Math.random)() < SH.rotOff * dt) { const l = loseLimb(S, opts.rand); if (l) ev.push({ k: 'limb', limb: l }); }
      if (S.target && S.clock - S.seenAt < 0.1) {          // something: it stops and turns to it before it does anything
        S.noticed = { seen: !!seen, shout: true, dur: seen && bestD < 3.5 ? SH.noticeClose : (seen ? SH.notice : SH.noticeHeard) + (opts.rand || Math.random)() * SH.noticeVary };
        S.speed = 0; go('notice'); ev.push({ k: 'notice' }); break;
      }
      // something it's been sent to do (a raid): head there rather than shuffle about
      const G = opts.goal && opts.goal(S);
      if (G) { moveTo(G.x, G.z, G.speed || chase); break; }
      if (!S.wander || moveTo(S.wander.x, S.wander.z, SH.shuffle) || (S.stuck || 0) > 2) {
        const a = Math.sin(S.clock * 12.9898 + S.home.x) * 43758.5453, r = (a - Math.floor(a));
        S.wander = { x: S.home.x + Math.cos(r * 6.283) * 2.5, z: S.home.z + Math.sin(r * 6.283) * 2.5 }; S.stuck = 0;
      }
      break;
    }
    case 'notice': {
      const N = S.noticed || { dur: 0.5 }; S.speed = 0;
      if (seen) N.seen = true;
      if (S.target) turnTo(S.target.x, S.target.z, 5);
      if (S.t >= N.dur) { if (N.seen && N.shout && S.target) ev.push({ k: 'alert', target: { ...S.target } }); S.noticed = null; S.seenAt = S.clock; go('chase'); }
      break;
    }
    case 'chase': {
      if (!S.target || S.clock - S.seenAt > SH.forget) { S.target = null; S.route = null; go('idle'); break; }
      // they made it home: the shamblers lose interest and drift back out to their pack
      const tp = alive.find((q) => q.id === S.target.id);
      if (!tp && players.some((q) => q.id === S.target.id && isSafe(q.x, q.z)) || isSafe(S.target.x, S.target.z)) { S.target = null; S.route = null; go('idle'); break; }
      const p = alive.find((q) => q.id === S.target.id);
      const tgt = p && S.clock - S.seenAt < 0.5 ? p : S.target;      // follow them while it senses them
      // it reaches over low cover at someone standing; only crouching behind it keeps you out of reach
      const clear = p && canSee(S.x, S.z, p.x, p.z, p.crouch ? 1.0 : 1.6, 1.6);
      if (p && d2(S, p) <= SH.reach && clear) {
        S.face = Math.atan2(p.x - S.x, p.z - S.z); S.speed = 0;
        // a grabber only grabs when another of them is close enough to make the most of it
        const help = (opts.others || []).some((o) => o !== S && o.mode !== 'dead' && o.mode !== 'idle' && Math.hypot(o.x - p.x, o.z - p.z) < 5);
        go(S.grabber && help && armsLeft(S) === 2 ? 'grabwind' : 'windup'); break;
      }
      // flanking: unless it's the one coming straight at you, it aims to your side until it's close
      const fd = Math.hypot(S.x - tgt.x, S.z - tgt.z);
      if (p && fd < 3.5 && !clear) {
        // close, but something's in the way: work round it, keeping to one side
        S.circle = S.circle || (S.flank >= 0 ? 1 : -1);
        if ((S.stuck || 0) > 0.8) { S.circle = -S.circle; S.stuck = 0; }
        const a = Math.atan2(S.x - tgt.x, S.z - tgt.z) + S.circle * 1.1, r = Math.max(2, fd);
        moveTo(tgt.x + Math.sin(a) * r, tgt.z + Math.cos(a) * r, chase);
      } else if (S.flank && fd > SH.flankFrom) {
        const a = Math.atan2(S.x - tgt.x, S.z - tgt.z) + S.flank;
        moveTo(tgt.x + Math.sin(a) * SH.flankDist, tgt.z + Math.cos(a) * SH.flankDist, chase);
      } else moveTo(tgt.x, tgt.z, chase);
      break;
    }
    case 'windup': {
      S.speed = 0;
      const p = S.target && alive.find((q) => q.id === S.target.id);
      if (p) turnTo(p.x, p.z, 1.5);                                  // it tracks you a little: step sideways or back
      if (S.t >= SH.windup) { ev.push({ k: 'slam', x: S.x, z: S.z, face: S.face, arms: armsLeft(S) }); go('recover'); }
      break;
    }
    case 'grabwind': {
      S.speed = 0;
      const p = S.target && alive.find((q) => q.id === S.target.id);
      if (p) turnTo(p.x, p.z, 3);
      if (S.t >= SH.grabWindup) { ev.push({ k: 'clutch', x: S.x, z: S.z, face: S.face }); go('hold'); }
      break;
    }
    case 'hold': S.speed = 0; if (S.t >= SH.hold) go('recover'); break;     // hanging on (or grasping at air)
    case 'recover': S.speed = 0; if (S.t >= SH.recover) go('chase'); break;
    case 'stagger': S.speed = 0; if (S.t >= SH.stagger) go('chase'); break;
    case 'down': S.speed = 0; if (S.t >= SH.downTime) go('getup'); break;          // on the ground, twitching
    case 'getup': S.speed = 0; if (S.t >= SH.getUp) { S.hp = Math.max(S.hp, SH.upHp); go('chase'); } break;
  }
  return ev;
}

// A hit lands. Heavy hits during its wind-up stagger it (and cancel the slam).
// how: { zone: 'head' | 'body', glance: true } (no how = a clean blow to the head, full damage)
export function hitShambler(S, dmg, heavy, by, fromX, fromZ, collide, how = {}) {
  if (S.mode === 'dead') return [];
  const rand = Math.random, out = how.quiet ? [] : [{ k: 'groan', by }];     // (a knife from behind: not a sound)
  const head = how.zone !== 'body', glance = !!how.glance;
  S.target = S.target || { id: by, x: S.x, z: S.z }; S.seenAt = S.clock;
  const kill = () => {
    S.hp = 0; S.mode = 'dead'; S.t = 0; S.speed = 0;
    if (heavy && S.limbs.head && rand() < SH.headOnKill) { S.limbs.head = false; out.push({ k: 'limb', limb: 'head' }); }
    out.push({ k: 'die' }); return out;
  };
  // on the ground: a clean blow to the head (or any heavy) finishes it; anything else keeps it down a little longer
  if (S.mode === 'down' || S.mode === 'getup') {
    if ((head && !glance) || heavy) return kill();
    S.mode = 'down'; S.t = Math.max(0, S.t - 1.5);
    return out;
  }
  S.hp -= dmg * (head ? 1 : SH.bodyHit) * (glance ? SH.glance : 1);
  if (fromX !== undefined) {                       // shoved back, away from the blow
    const dx = S.x - fromX, dz = S.z - fromZ, d = Math.hypot(dx, dz) || 1, k = (heavy ? SH.knockHeavy : SH.knock) * (glance ? 0.6 : 1);
    let nx = S.x + dx / d * k, nz = S.z + dz / d * k;
    if (collide) [nx, nz] = collide(nx, nz, SH.radius);
    S.x = nx; S.z = nz;
  }
  if (!glance && rand() < (heavy ? SH.limbHeavy : SH.limbLight)) { const l = loseLimb(S, rand); if (l) out.push({ k: 'limb', limb: l }); }
  const freed = S.mode === 'hold';
  // worn down, or a heavy to the head that sends it sprawling: it goes down (a heavy that lands on a worn-down head kills outright)
  if (S.hp <= 0 && heavy && head && !glance) return kill();
  if (S.hp <= 0 || (heavy && !glance)) {
    S.mode = 'down'; S.t = 0; S.speed = 0; S.hp = Math.max(S.hp, 0);
    out.push({ k: 'down' }); if (freed) out.push({ k: 'release' });
    return out;
  }
  if (S.mode === 'windup' || S.mode === 'grabwind' || S.mode === 'hold') {   // any hit breaks its swing or its grip
    S.mode = 'stagger'; S.t = 0;
    if (freed) out.push({ k: 'release' });
  }
  else if (S.mode === 'idle' || S.mode === 'notice') { S.mode = 'chase'; S.t = 0; }
  return out;
}

// Which limb comes off: a forearm, or (if that's already gone, or by chance) the whole arm.
export function loseLimb(S, rand = Math.random) {
  const L = S.limbs, can = [];
  for (const side of ['L', 'R']) {
    if (L['fore' + side]) can.push('fore' + side);
    if (L['arm' + side]) can.push('arm' + side);
  }
  if (!can.length) return null;
  const pick = can[Math.floor(rand() * can.length)];
  L[pick] = false;
  if (pick.startsWith('arm')) L['fore' + pick.slice(3)] = false;   // the forearm goes with the arm
  return pick;
}
export const armsLeft = (S) => (S.limbs.foreL ? 1 : 0) + (S.limbs.foreR ? 1 : 0);

// You broke free: it reels back.
export function shoveShambler(S) { if (S.mode === 'hold') { S.mode = 'stagger'; S.t = 0; } }

// Is a player caught by a grab? Narrower and shorter than the swipe.
export function inGrab(e, px, pz) {
  const d = Math.hypot(px - e.x, pz - e.z);
  if (d > SH.grabRange) return false;
  let a = Math.atan2(px - e.x, pz - e.z) - e.face; a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= SH.grabArc;
}

// Surrounding: of those after the same player, the nearest comes straight on, the rest fan out
// to the sides and round the back, alternating left and right.
const FLANKS = [0, 1.1, -1.1, 2.1, -2.1, 2.8, -2.8];
export function assignFlanks(all) {
  const by = new Map();
  for (const S of all) if (S.mode === 'chase' && S.target) { if (!by.has(S.target.id)) by.set(S.target.id, []); by.get(S.target.id).push(S); }
  for (const list of by.values()) {
    const t = list[0].target;
    list.sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z));
    list.forEach((S, i) => { S.flank = FLANKS[i % FLANKS.length]; });
  }
}

// Is a player at (px, pz) caught by a slam from (x, z) facing `face`?
export function inSlam(e, px, pz) {
  const d = Math.hypot(px - e.x, pz - e.z);
  if (d > SH.slamRange) return false;
  let a = Math.atan2(px - e.x, pz - e.z) - e.face; a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= SH.slamArc;
}

// One shambler's wail sets the rest of its pack, and any others close by, on the same target.
export function alertPack(all, from, target, rand = Math.random) {
  const woke = [];
  for (const S of all) {
    if (S === from || S.mode === 'dead' || S.mode !== 'idle') continue;
    if (S.pack !== from.pack && Math.hypot(S.x - from.x, S.z - from.z) > SH.alertRange) continue;
    S.target = { ...target }; S.seenAt = S.clock; S.mode = 'notice'; S.noticed = { seen: true, shout: false, dur: 0.25 + rand() * 0.7 }; S.speed = 0; S.t = 0; woke.push(S);   // heads come up one after another
  }
  return woke;
}

// A pack roams: its centre wanders the wild, and idle members shuffle about it.
export const createPack = (x, z) => ({ x, z, goal: null });
export function stepPack(P, members, dt, rand, B, roadX) {
  if (!P.goal || Math.hypot(P.goal.x - P.x, P.goal.z - P.z) < 1) {
    const z = B.z0 + 6 + rand() * (B.z1 - SH.roamBuffer - B.z0 - 6);
    P.goal = { x: roadX(z) + (rand() - 0.5) * 24, z };
  }
  // the pack only moves on while its members are idle and keeping up
  const idle = members.filter((S) => S.mode === 'idle');
  if (idle.length < members.filter((S) => S.mode !== 'dead').length) return;
  // members that wandered off after a chase: the pack regroups where they are, rather than waiting
  const lag = idle.some((S) => Math.hypot(S.x - P.x, S.z - P.z) > 5);
  if (lag) {
    const mx = idle.reduce((a, S) => a + S.x, 0) / idle.length, mz = idle.reduce((a, S) => a + S.z, 0) / idle.length;
    P.x += (mx - P.x) * Math.min(1, dt * 0.5); P.z += (mz - P.z) * Math.min(1, dt * 0.5);
  } else {
    const dx = P.goal.x - P.x, dz = P.goal.z - P.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, SH.packSpeed * dt);
    P.x += dx / d * s; P.z += dz / d * s;
  }
  P.z = Math.min(P.z, B.z1 - SH.roamBuffer);                 // and drifts back out, away from the gate
  members.forEach((S, i) => { const a = i * 2.4; S.home = { x: P.x + Math.cos(a) * 1.6, z: P.z + Math.sin(a) * 1.6 }; });
  return;
}

// Bodies don't stand inside each other: push apart any two closer than their size.
export function separate(all, collide) {
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (a.mode === 'dead' || b.mode === 'dead' || a.mode === 'down' || b.mode === 'down') continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = SH.radius * 2;
    if (d >= min) continue;
    const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0, push = (min - d) / 2;
    a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push;
    if (collide) { [a.x, a.z] = collide(a.x, a.z, SH.radius); [b.x, b.z] = collide(b.x, b.z, SH.radius); }
  }
}
