// The townspeople who stay to fight in a raid (the rest hide). The host runs them, like the monsters; everyone sees
// them. They hold the yard behind the town gate, go for whatever gets in, and fall back underground when they've
// been hurt enough, or when they see the Lullaby. Nobody wins a raid with them: they buy time. No drawing in here.
//   const D = createDefenders([{ x, z, post: { x, z }, weapon }])
//   stepDefenders(dt, D, foes, { on, fear, path, collide, refuge }) → [{ k: 'strike', i, dmg, heavy, x, z, d }, { k: 'fall', n }]
//     foes: [{ x, z, y, mode }] (the shamblers)    fear: { x, z } | null (her)
//   hurtDefender(D[n]) → true if that was the one that sends them off
export const DEF = { hp: 6, reach: 1.7, guard: 11, run: 3.4, walk: 1.5, every: 1.35, swing: 0.45, dmg: 15, heavyDmg: 32, fear: 14 };

export const createDefenders = (list) => list.map((d, n) => ({ n, x: d.x, z: d.z, home: { x: d.x, z: d.z }, post: d.post, weapon: d.weapon || 'pipe', face: 0, speed: 0, mode: 'off', hp: DEF.hp, cool: 0, swing: -1, swings: 0, foe: -1, route: null, routeT: 0, goal: null }));

export function hurtDefender(D) {
  if (D.mode === 'off' || D.mode === 'gone' || D.mode === 'flee') return false;
  D.hp--; D.swing = -1; D.cool = Math.max(D.cool, 0.6);
  if (D.hp > 0) return false;
  D.mode = 'flee'; D.route = null; return true;
}

export function stepDefenders(dt, all, foes, o) {
  const ev = [];
  const go = (D, x, z, v) => {                     // walk there, round whatever's in the way; true once there
    const d = Math.hypot(x - D.x, z - D.z); if (d < 0.35) { D.speed = 0; return true; }
    D.routeT -= dt;
    if (!D.route || D.routeT <= 0 || !D.goal || Math.hypot(D.goal.x - x, D.goal.z - z) > 1) { D.route = (o.path && o.path(D.x, D.z, x, z)) || [{ x, z }]; D.routeT = 1.2; D.goal = { x, z }; }
    while (D.route.length > 1 && Math.hypot(D.route[0].x - D.x, D.route[0].z - D.z) < 0.5) D.route.shift();
    const p = D.route.length > 1 ? D.route[0] : { x, z }, a = p.x - D.x, b = p.z - D.z, l = Math.hypot(a, b) || 1, s = Math.min(v * dt, l);
    [D.x, D.z] = o.collide(D.x + a / l * s, D.z + b / l * s, 0.32); D.speed = v; D.face = Math.atan2(a, b); return false;
  };
  for (const D of all) {
    D.cool -= dt;
    if (!o.on && D.mode !== 'off' && D.mode !== 'home') { if (D.mode === 'gone') { D.x = o.refuge.x; D.z = o.refuge.z; } D.mode = 'home'; D.route = null; D.swing = -1; }
    if (o.on && (D.mode === 'off' || D.mode === 'home')) { D.mode = 'hold'; D.hp = DEF.hp; D.route = null; }
    if (D.mode === 'off' || D.mode === 'gone') { D.speed = 0; continue; }
    if (D.mode === 'home') { if (go(D, D.home.x, D.home.z, DEF.walk)) D.mode = 'off'; continue; }
    if (D.mode !== 'flee' && o.fear && Math.hypot(o.fear.x - D.x, o.fear.z - D.z) < DEF.fear) { D.mode = 'flee'; D.route = null; D.swing = -1; ev.push({ k: 'fall', n: D.n, fear: true }); }
    if (D.mode === 'flee') { if (go(D, o.refuge.x, o.refuge.z, DEF.run)) D.mode = 'gone'; continue; }
    // mid-swing: it lands part way through, if the thing is still there
    if (D.swing >= 0) {
      const was = D.swing; D.swing += dt; D.speed = 0; const f = foes[D.foe];
      if (f) D.face = Math.atan2(f.x - D.x, f.z - D.z);
      if (was < 0.15 && D.swing >= 0.15 && f && f.mode !== 'dead' && Math.hypot(f.x - D.x, f.z - D.z) < DEF.reach + 0.4) { const heavy = D.swings % 4 === 0; ev.push({ k: 'strike', n: D.n, i: D.foe, heavy, dmg: heavy ? DEF.heavyDmg : DEF.dmg, x: D.x, z: D.z }); }
      if (D.swing > DEF.swing) D.swing = -1;
      continue;
    }
    // whatever has got into the yard, the nearest to where they stand; they don't chase it far from their post
    let best = -1, bd = DEF.guard;
    foes.forEach((f, i) => { if (f.mode === 'dead' || f.mode === 'gone' || f.z < 0.3 || (f.y || 0) < -0.5) return; const d = Math.hypot(f.x - D.post.x, f.z - D.post.z) * 0.5 + Math.hypot(f.x - D.x, f.z - D.z) * 0.5; if (d < bd) { bd = d; best = i; } });
    D.foe = best;
    if (best < 0) { D.mode = 'hold'; if (go(D, D.post.x, D.post.z, DEF.run)) D.face = Math.atan2(-D.x, -D.z); continue; }
    const f = foes[best], d = Math.hypot(f.x - D.x, f.z - D.z); D.mode = 'fight';
    if (d > DEF.reach) go(D, f.x, f.z, DEF.run); else { D.speed = 0; D.face = Math.atan2(f.x - D.x, f.z - D.z); if (D.cool <= 0) { D.swing = 0; D.swings++; D.cool = DEF.every + (D.n % 3) * 0.15; } }
  }
  return ev;
}
