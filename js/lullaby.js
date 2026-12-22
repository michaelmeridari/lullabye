// The Lullaby's rules (concept doc, "The Lullaby: rules"), as pure logic so it can be tested
// without a browser. The host's game runs stepLullaby() and sends the result to everyone.
//
//   const L = createLullaby(x, z);
//   const events = stepLullaby(L, dt, players, noises, opts);
//     players: [{ id, x, z, moving, lit, alive }]   (everyone, the host too)
//     noises:  [{ x, z, r, by }]                     noises made since the last step (r: metres it carries)
//     opts:    { rand, isSafe(x, z), bounds: { x0, x1, z0, z1 } }
//   events: [{ k: 'grab' | 'drop' | 'eat', id }]
//
// Modes: drift (wanders, sings softly), listen (heard or glimpsed something: stops, goes quiet),
// hunt (heads for where it last sensed you), lock (properly onto you: comes fast, in lurching
// bursts), wail (just locked on: dead quiet, her head comes round to you, then the wail), search (circles the spot, then drifts again), grab (holding someone up).
// All the numbers are starting values, to tune in testing.

import { view } from './senses.js';

export const RULES = {
  driftSpeed: 0.8, huntSpeed: 2.5, followSpeed: 1.7,
  lockSpeed: 5.8,           // m/s at the top of a lurch at pace 1 (about 4 on average, your sprint). Her pace climbs past that:
                            // running buys you a quarter of a minute, no more; cover and quiet get you away
  listenTime: 1.2,          // s it stands still, listening, before it hunts
  searchTime: 20,           // s it circles the spot before it gives up
  loseLockTime: 4,          // s without sensing its target before a lock breaks
  sight: 17,                // m: it sees you moving within this, if nothing stands between you
  sightCrouch: 10,          // m: a slow crouch-walk is only seen this close
  eye: 2.5,                 // m: her eyes are high up: she looks over things that would hide you from a person
  headStand: 1.6, headCrouch: 1.0,   // m: where your head is, standing and crouched (sight is checked eyes to head)
  sightLit: 27,             // m: further if you carry a light
  lockSenses: 3, lockWindow: 6,   // sensing the same player this often within this many s locks on
  // locked on, she gathers pace: a slow, wondering start, as if she can't believe it's you, then faster and faster.
  // Lose her sight of you and she panics: she comes far quicker than you can run, to where you were.
  paceStart: 0.35, paceGain: 0.06, paceGrow: 0.26, paceMax: 1.3,   // share of lockSpeed; /s; /s more each second; the most while she can see you
  paceLost: 1.0, paceLostMax: 1.65,                                // /s when you're out of sight, and the most she reaches
  paceFade: 0.35,           // /s it ebbs once she's lost you altogether
  lockedSight: 1.6,         // she sees this much further once she's fixed on you
  wailQuiet: 1.3, wailCry: 1.0, wailEvery: 60,   // s of silence, s she stands wailing before she comes, and s before she'll do it again
  reach: 1.5,               // m: within this while hunting or locked, it grabs you
  bump: 1.2,                // m: walking into it while it drifts makes it listen
  radius: 0.5,              // m: its body, for bumping into walls
  huntTime: 15,             // s: a hunt that gets nowhere (a wall in the way) turns into a search
  grabTime: 2.2,            // s it holds you up before it eats you
  rescueWindow: 2.0,
  spare: 4,                 // s after it drops someone that it leaves them be (time to get up and run)        // s into the lift in which a noise elsewhere makes it drop you
  gateBuffer: 0,            // m: the gate itself is the line: anything after you can follow you right up to it
  wanderBuffer: 38,         // m: when it wanders it keeps this far out, so it isn't loitering at the gate
};

// how far each kind of noise carries (m)
export const NOISE = { crouch: 2, walk: 5, sprint: 15, melee: 18, land: 12, mutter: 6, gun: 60, wail: 35 };   // m: how far each carries

export const createLullaby = (x, z) => ({
  x, z, face: 0, mode: 'drift', t: 0, clock: 0,
  target: null, wander: null, senses: [], lockId: null, victim: null, speed: 0,
});

const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function stepLullaby(L, dt, players, noises, opts = {}) {
  const R = RULES, rand = opts.rand || Math.random, isSafe = opts.isSafe || (() => false);
  const B = opts.bounds || { x0: -40, x1: 40, z0: -80, z1: 10 }, H = opts.haunt || B;      // H: the stretch she wanders in just now
  const ev = [];
  L.clock += dt; L.t += dt;
  // someone it has just eaten may still look alive for a moment over the network: leave them be
  L.eaten = (L.eaten || []).filter((e) => L.clock - e.at < 30);   // (30 s: long enough that no one is eaten twice)
  const alive = players.filter((p) => p.alive && !isSafe(p.x, p.z) && !L.eaten.some((e) => e.id === p.id));

  // ---- senses: it hears well and sees poorly ----
  const fresh = [];
  // the town is safe: nothing made inside the walls carries to it
  for (const n of noises) if (!isSafe(n.x, n.z) && d2(L, n) <= n.r) fresh.push({ x: n.x, z: n.z, by: n.by, at: L.clock, seen: false });
  // it sees poorly: only movement, only close, and never through walls, rocks or trees
  const canSee = opts.canSee || (() => true);
  // best straight ahead, poorly to the side, hardly at all behind (unless she's already locked on to you)
  const eyesOn = (p) => ((L.mode === 'lock' || L.mode === 'wail') && L.lockId === p.id && L.senses.some((s) => s.by === p.id && L.clock - s.at < 1) ? R.lockedSight : view(L.face, p.x - L.x, p.z - L.z));
  for (const p of alive) if (p.moving && d2(L, p) <= (p.lit ? R.sightLit : p.crouch ? R.sightCrouch : R.sight) * eyesOn(p) && canSee(L.x, L.z, p.x, p.z, p.crouch ? R.headCrouch : R.headStand, R.eye)) fresh.push({ x: p.x, z: p.z, by: p.id, at: L.clock, seen: true });
  L.senses.push(...fresh);
  L.senses = L.senses.filter((s) => L.clock - s.at <= R.lockWindow);
  const last = fresh[fresh.length - 1];
  if (L.mode !== 'lock') { L.pace = Math.max(0, (L.pace || 0) - R.paceFade * dt); L.after = 0; }

  const go = (mode) => { L.mode = mode; L.t = 0; };
  const moveTo = (tx, tz, speed) => {
    const len = Math.hypot(tx - L.x, tz - L.z);
    if (len < 0.05) { L.speed = 0; L.route = null; return true; }
    // if it has been blocked, it plans a route round (re-planned now and then, as a chase moves on)
    if (opts.path && (L.stuck || 0) > 0.3 && (!L.route || L.clock - L.routeAt > 0.6)) {
      L.route = opts.path(L.x, L.z, tx, tz, R.radius); L.routeAt = L.clock; L.stuck = 0;
    }
    if (L.route && L.clock - L.routeAt > 0.6 && opts.path) { L.route = opts.path(L.x, L.z, tx, tz, R.radius); L.routeAt = L.clock; }
    while (L.route && L.route.length && Math.hypot(L.route[0].x - L.x, L.route[0].z - L.z) < 0.35) L.route.shift();
    if (L.route && !L.route.length) L.route = null;
    const gx = L.route ? L.route[0].x : tx, gz = L.route ? L.route[0].z : tz;
    const dx = gx - L.x, dz = gz - L.z, glen = Math.hypot(dx, dz) || 1e-6;
    const s = Math.min(glen, speed * dt);
    let nx = L.x + dx / glen * s, nz = L.z + dz / glen * s;
    if (isSafe(nx, nz)) { L.speed = 0; return true; }   // it never enters town
    if (opts.collide) {
      [nx, nz] = opts.collide(nx, nz, R.radius);          // solid things stop it
      if (!L.route && Math.hypot(nx - L.x, nz - L.z) < s * 0.5) {
        // no route yet: sidestep, keeping to one side so it doesn't dither
        const base = Math.atan2(dx, dz);
        for (const turn of [0.8, 1.4, 2.0]) {
          const ang = base + turn * (L.side || 1);
          const [ax, az] = opts.collide(L.x + Math.sin(ang) * s, L.z + Math.cos(ang) * s, R.radius);
          if (Math.hypot(ax - L.x, az - L.z) >= s * 0.5) { nx = ax; nz = az; break; }
          if (turn === 2.0) L.side = -(L.side || 1);
        }
      }
      // stuck means not getting any closer to where it wants to go (sliding about doesn't count)
      const progress = Math.hypot(gx - L.x, gz - L.z) - Math.hypot(gx - nx, gz - nz);
      L.stuck = progress < s * 0.3 ? (L.stuck || 0) + dt : 0;
    }
    nx = Math.max(B.x0, Math.min(B.x1, nx)); nz = Math.max(B.z0, Math.min(B.z1 - R.gateBuffer, nz));
    L.x = nx; L.z = nz; L.speed = speed; L.face = Math.atan2(dx, dz);
    return len - s < 0.3;
  };
  const tryGrab = () => {
    const v = alive.find((p) => !(L.spared && L.spared.id === p.id && L.clock < L.spared.until) && d2(L, p) <= R.reach && canSee(L.x, L.z, p.x, p.z, p.crouch ? R.headCrouch : R.headStand, R.eye));   // never through a wall
    if (!v) return false;
    L.victim = v.id; L.face = Math.atan2(v.x - L.x, v.z - L.z); L.speed = 0;
    go('grab'); ev.push({ k: 'grab', id: v.id });
    return true;
  };
  const lockCandidate = () => {
    for (const s of fresh) if (s.seen) return s.by;
    const counts = new Map();
    for (const s of L.senses) if (s.by) counts.set(s.by, (counts.get(s.by) || 0) + 1);
    for (const [id, n] of counts) if (n >= R.lockSenses) return id;
    return null;
  };

  // everyone it was after has made it inside: it gives up, and goes back to where it first noticed them
  if (!alive.length && !opts.noGiveUp && (L.mode === 'hunt' || L.mode === 'search' || L.mode === 'listen' || L.mode === 'lock' || L.mode === 'wail')) {
    if (!L.origin) L.origin = { x: L.x, z: Math.max(B.z0 + 5, L.z - 30) };    // (no spot to go back to: away from the walls)
    L.lockId = null; L.route = null; go('return');
  }

  switch (L.mode) {
    case 'return': {
      if (last) { L.target = { x: last.x, z: last.z }; go('listen'); break; }   // someone's out again: it stops
      if (moveTo(L.origin.x, L.origin.z, R.huntSpeed) || L.t > 40) { L.origin = null; L.wander = null; go('drift'); }
      break;
    }
    case 'drift': {
      // the people have moved on down the road: so does she, a little quicker, until she's among them again
      const off = Math.max(H.z0 - L.z, L.z - H.z1, 0); if (L.wander && (L.wander.z < H.z0 - 25 || L.wander.z > H.z1 + 25)) L.wander = null;
      if (!L.wander || moveTo(L.wander.x, L.wander.z, off > 25 ? R.followSpeed : R.driftSpeed) || L.stuck > 2) {
        L.stuck = 0;
        L.wander = { x: H.x0 + rand() * (H.x1 - H.x0), z: H.z0 + rand() * (H.z1 - R.wanderBuffer - H.z0) };
      }
      const bumped = alive.find((p) => d2(L, p) <= R.bump);
      if (bumped || last) L.origin = { x: L.x, z: L.z };   // where it first noticed someone: it goes back here when it gives up
      if (bumped) { L.target = { x: bumped.x, z: bumped.z }; go('listen'); }
      else if (last) { L.target = { x: last.x, z: last.z }; go('listen'); }
      break;
    }
    case 'listen':
      L.speed = 0;
      if (last) L.target = { x: last.x, z: last.z };
      if (L.target) { let d = Math.atan2(L.target.x - L.x, L.target.z - L.z) - L.face; d = Math.atan2(Math.sin(d), Math.cos(d)); L.face += Math.max(-2.2 * dt, Math.min(2.2 * dt, d)); }   // turning to it, slowly
      if (L.t >= R.listenTime) go('hunt');
      break;
    case 'hunt': {
      if (last) L.target = { x: last.x, z: last.z };
      const lock = lockCandidate();
      if (lock) {
        L.lockId = lock;
        if (L.clock >= (L.wailAt || 0)) { L.wailAt = L.clock + R.wailEvery; L.cried = false; L.speed = 0; go('wail'); } else go('lock');
        break;
      }
      if (tryGrab()) break;
      // arrived, or stuck behind something for too long: search where it is
      if (!L.target || moveTo(L.target.x, L.target.z, Math.max(R.huntSpeed, R.lockSpeed * 0.7 * (L.pace || 0))) || L.t > R.huntTime) go('search');
      break;
    }
    case 'wail': {
      L.speed = 0;
      if (!L.cried && L.t >= R.wailQuiet) { L.cried = true; ev.push({ k: 'wail', id: L.lockId }); }
      if (L.t >= R.wailQuiet + R.wailCry) go('lock');     // (what she sensed before and during it still counts: hide well enough and she's lost you)
      break;
    }
    case 'lock': {
      const p = alive.find((q) => q.id === L.lockId);
      const lastOf = [...L.senses].reverse().find((s) => s.by === L.lockId);
      if (!p || !lastOf || L.clock - lastOf.at > R.loseLockTime) {
        L.target = lastOf ? { x: lastOf.x, z: lastOf.z } : L.target;
        L.lockId = null; go('hunt'); break;
      }
      if (tryGrab()) break;
      const burst = 0.55 + 0.45 * Math.max(0, Math.sin(L.clock * 3));   // lurching: 3.2 to 5.8 m/s
      const inSight = canSee(L.x, L.z, p.x, p.z, p.crouch ? R.headCrouch : R.headStand, R.eye); L.after = (L.after || 0) + dt;
      L.pace = Math.max(L.pace || 0, R.paceStart);
      if (!inSight) L.pace = Math.min(R.paceLostMax, L.pace + R.paceLost * dt);
      else if (L.pace < R.paceMax) L.pace = Math.min(R.paceMax, L.pace + (R.paceGain + R.paceGrow * L.after) * dt);
      else L.pace = Math.max(R.paceMax, L.pace - R.paceFade * dt);                 // there you are again: she steadies
      moveTo(p.x, p.z, R.lockSpeed * burst * L.pace);
      break;
    }
    case 'search': {
      if (last) { L.target = { x: last.x, z: last.z }; go('hunt'); break; }
      if (tryGrab()) break;
      const a = L.clock * 0.4, c = L.target || L;
      moveTo(c.x + Math.cos(a) * 2, c.z + Math.sin(a) * 2, R.driftSpeed);
      if (L.t >= R.searchTime) { L.target = null; L.origin = null; go('drift'); }
      break;
    }
    case 'grab': {
      L.speed = 0;
      // only a friend can do it: a noise made by another player (not the gate being battered, not the dead)
      const rescue = noises.find((n) => n.by !== L.victim && players.some((p) => p.id === n.by) && d2(L, n) <= n.r);
      if (rescue && L.t <= R.rescueWindow) {
        ev.push({ k: 'drop', id: L.victim });
        L.spared = { id: L.victim, until: L.clock + R.spare };
        if (L.lockId === L.victim) L.lockId = null;
        L.victim = null; L.target = { x: rescue.x, z: rescue.z }; go('hunt');
      } else if (L.t >= R.grabTime) {
        ev.push({ k: 'eat', id: L.victim }); L.eaten.push({ id: L.victim, at: L.clock });
        L.target = { x: L.x, z: L.z }; L.victim = null; L.lockId = null; go('search');
      }
      break;
    }
  }
  return ev;
}

// what the song should sound like: 0 calm .. 1 fully distorted (for the audio)
export const menace = (L) => ({ drift: 0, listen: 0, search: 0.3, return: 0.2, hunt: 0.6, wail: 0, lock: 1, grab: 1 })[L.mode] ?? 0;
