// The shambler: a reg. Big, slow, hits hard. You can kill it, but fighting it is loud, and the noise
// carries to the Lullaby. The design doc: "dodge rather than block; loud to fight".
// Pure rules, no three.js, so they can be tested: node --test test/
//
//   const S = createShambler(x, z);
//   const events = stepShambler(S, dt, players, noises, { isSafe, canSee, collide, path, bounds });
//     players: [{ id, x, z, moving, crouch, alive }]
//     noises:  [{ x, z, r, by }]
//   events: [{ k: 'slam', x, z, face }]   it brings its arms down: whoever is in front of it, close, is hit
//   hitShambler(S, dmg, heavy, by) → events: [{ k: 'groan', by }] (a loud noise), [{ k: 'die' }]
//
// Modes: idle (shuffles about near home), chase (after a player it senses), windup (arms up: the tell,
// your cue to dodge), recover (after a slam: open to hits), stagger (a heavy hit broke its wind-up), dead.
export const SH = {
  hp: 120,
  shuffle: 0.5, chaseSpeed: 1.35,   // m/s: slower than your walk (1.6), so walking away works, slowly
  hear: 0.8,                        // it hears noises within this share of their radius
  sight: 10, sightStill: 5,         // m: it sees you moving within 10, standing still within 5 (crouched: half)
  forget: 8,                        // s without sensing anyone: it gives up and goes back to shuffling
  reach: 2.0,                       // m: starts its wind-up when you are this close
  windup: 0.9, recover: 1.3, stagger: 1.1,
  slamRange: 2.5, slamArc: 1.1,     // m and radians either side: who the slam hits (checked by each player)
  damage: 40, blocked: 0.5,         // a block only halves it: dodge rather than block
  radius: 0.6,
  groan: 9,                         // m: the noise it makes when hit
};

export const createShambler = (x, z) => ({ x, z, home: { x, z }, face: Math.PI, hp: SH.hp, mode: 'idle', t: 0, clock: 0, target: null, seenAt: -99, speed: 0, wander: null });

const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function stepShambler(S, dt, players, noises, opts = {}) {
  const ev = [];
  if (S.mode === 'dead') return ev;
  const isSafe = opts.isSafe || (() => false), canSee = opts.canSee || (() => true);
  const B = opts.bounds || { x0: -40, x1: 40, z0: -80, z1: 10 };
  S.clock += dt; S.t += dt;
  const go = (m) => { S.mode = m; S.t = 0; };
  const alive = players.filter((p) => p.alive && !isSafe(p.x, p.z));

  // senses: it sees better than the Lullaby (still things too, close up) and hears less well
  let seen = null, bestD = Infinity;
  for (const p of alive) {
    const d = d2(S, p), range = (p.moving ? SH.sight : SH.sightStill) * (p.crouch ? 0.5 : 1);
    if (d <= range && d < bestD && canSee(S.x, S.z, p.x, p.z, p.crouch ? 0.8 : 1.4)) { seen = p; bestD = d; }
  }
  if (seen) { S.target = { id: seen.id, x: seen.x, z: seen.z }; S.seenAt = S.clock; }
  else for (const n of noises) if (!isSafe(n.x, n.z) && d2(S, n) <= n.r * SH.hear && n.by !== 'sh') { S.target = { id: n.by, x: n.x, z: n.z }; S.seenAt = S.clock; }

  const moveTo = (tx, tz, speed) => {
    const len = Math.hypot(tx - S.x, tz - S.z);
    if (len < 0.05) { S.speed = 0; return true; }
    if (opts.path && (S.stuck || 0) > 0.4 && (!S.route || S.clock - S.routeAt > 1)) { S.route = opts.path(S.x, S.z, tx, tz, SH.radius); S.routeAt = S.clock; S.stuck = 0; }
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
    S.x = Math.max(B.x0, Math.min(B.x1, nx)); S.z = Math.max(B.z0, Math.min(B.z1 - 4, nz));
    S.speed = speed; S.face = Math.atan2(dx, dz);
    return len - s < 0.3;
  };
  const turnTo = (x, z, k) => { let d = Math.atan2(x - S.x, z - S.z) - S.face; d = Math.atan2(Math.sin(d), Math.cos(d)); S.face += d * Math.min(1, k * dt); };

  switch (S.mode) {
    case 'idle': {
      if (S.target && S.clock - S.seenAt < 0.1) { go('chase'); break; }
      if (!S.wander || moveTo(S.wander.x, S.wander.z, SH.shuffle) || (S.stuck || 0) > 2) {
        const a = Math.sin(S.clock * 12.9898 + S.home.x) * 43758.5453, r = (a - Math.floor(a));
        S.wander = { x: S.home.x + Math.cos(r * 6.283) * 4, z: S.home.z + Math.sin(r * 6.283) * 4 }; S.stuck = 0;
      }
      break;
    }
    case 'chase': {
      if (!S.target || S.clock - S.seenAt > SH.forget) { S.target = null; go('idle'); break; }
      const p = alive.find((q) => q.id === S.target.id);
      const tgt = p && S.clock - S.seenAt < 0.5 ? p : S.target;      // follow them while it senses them
      if (p && d2(S, p) <= SH.reach && canSee(S.x, S.z, p.x, p.z, 0.8)) { S.face = Math.atan2(p.x - S.x, p.z - S.z); S.speed = 0; go('windup'); break; }
      moveTo(tgt.x, tgt.z, SH.chaseSpeed);
      break;
    }
    case 'windup': {
      S.speed = 0;
      const p = S.target && alive.find((q) => q.id === S.target.id);
      if (p) turnTo(p.x, p.z, 1.5);                                  // it tracks you a little: step sideways or back
      if (S.t >= SH.windup) { ev.push({ k: 'slam', x: S.x, z: S.z, face: S.face }); go('recover'); }
      break;
    }
    case 'recover': S.speed = 0; if (S.t >= SH.recover) go('chase'); break;
    case 'stagger': S.speed = 0; if (S.t >= SH.stagger) go('chase'); break;
  }
  return ev;
}

// A hit lands. Heavy hits during its wind-up stagger it (and cancel the slam).
export function hitShambler(S, dmg, heavy, by) {
  if (S.mode === 'dead') return [];
  S.hp -= dmg;
  S.target = S.target || { id: by, x: S.x, z: S.z }; S.seenAt = S.clock;
  if (S.hp <= 0) { S.hp = 0; S.mode = 'dead'; S.t = 0; S.speed = 0; return [{ k: 'groan', by }, { k: 'die' }]; }
  if (heavy && (S.mode === 'windup' || S.mode === 'chase')) { S.mode = 'stagger'; S.t = 0; }
  else if (S.mode === 'idle') { S.mode = 'chase'; S.t = 0; }
  return [{ k: 'groan', by }];
}

// Is a player at (px, pz) caught by a slam from (x, z) facing `face`?
export function inSlam(e, px, pz) {
  const d = Math.hypot(px - e.x, pz - e.z);
  if (d > SH.slamRange) return false;
  let a = Math.atan2(px - e.x, pz - e.z) - e.face; a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= SH.slamArc;
}
