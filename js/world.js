// The grey-box world for the first slice (concept doc, Overview › First milestone):
// a gatehouse yard (food store, one shop, one shelter, the plaque), one hand-built winding road
// of 7 blocks (10 m each) out to one outpost. Plain grey shapes on purpose: rules before art.
//
//   const W = buildWorld(scene);
//   W.isSafe(x, z)        inside the town or the outpost (monsters never go in)
//   W.canSee(ax, az, bx, bz)  true if nothing tall stands between the two points
//   W.collide(x, z, r)    pushes a circle of radius r out of the solid boxes: returns [x, z]
//   W.spots               where things are: spawn, food, shop, shelter, plaque, outpost
//   W.bounds              the wild's edges, for the monsters' wandering
//   W.blockAt(z)          which block of the road (1 to 7) you're in, 0 in town
import * as THREE from 'three';

const BLOCK = 10, BLOCKS = 7;
export const roadX = (z) => Math.sin(-z / 14) * 6 + Math.sin(-z / 5.5) * 1.2;   // the road winds
const OUTPOST = { x: roadX(-(BLOCKS * BLOCK + 6)), z: -(BLOCKS * BLOCK + 6), r: 7 };

const label = (text) => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#e8e8e0'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set(3, 0.75, 1);
  return s;
};

export function buildWorld(scene) {
  const boxes = [];
  const grey = (v) => new THREE.MeshLambertMaterial({ color: v });
  const box = (x, y, z, w, h, d, color = 0x8a8a84, solid = true, name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), grey(color));
    m.position.set(x, y + h / 2, z); scene.add(m);
    if (solid) boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: y + h / 2 });
    if (name) { const l = label(name); l.position.set(x, y + h + 0.8, z); scene.add(l); }
    return m;
  };

  // ground: the town paving, the wild
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 200), grey(0x4a4c48));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -50; scene.add(ground);
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), grey(0x6c6c66));
  yard.rotation.x = -Math.PI / 2; yard.position.set(0, 0.01, 11); scene.add(yard);

  // the road: a strip of darker segments following roadX, a block marker every 10 m
  for (let z = 0; z > -BLOCKS * BLOCK; z -= 1) {
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.05), grey(0x5a5650));
    seg.rotation.x = -Math.PI / 2; seg.position.set(roadX(z - 0.5), 0.02, z - 0.5);
    seg.rotation.z = -Math.atan(roadX(z - 1) - roadX(z)); scene.add(seg);
  }
  for (let b = 1; b <= BLOCKS; b++) {
    const z = -b * BLOCK + 5, x = roadX(z) + 2.6;
    box(x, 0, z, 0.25, 1.2, 0.25, 0x9a9a90, false);
    const l = label(`block ${b}`); l.scale.set(1.6, 0.4, 1); l.position.set(x, 1.6, z); scene.add(l);
  }

  // the gatehouse yard (town). The wall runs along z = 0 with the gate on the road.
  box(-9.5, 0, 0, 15, 4, 1, 0x7a7a74); box(9.5, 0, 0, 15, 4, 1, 0x7a7a74);
  box(-2.4, 0, 0, 0.8, 6, 1.4, 0x6a6a64, true, 'Gatehouse'); box(2.4, 0, 0, 0.8, 6, 1.4, 0x6a6a64);
  box(-17, 0, 11, 1, 4, 22, 0x7a7a74); box(17, 0, 11, 1, 4, 22, 0x7a7a74); box(0, 0, 22, 35, 4, 1, 0x7a7a74);
  box(0, 0, 11, 3, 2.2, 3, 0x8c7a5a, true, 'Food store');
  box(-11, 0, 8, 4, 3, 4, 0x7a8288, true, 'Shop');
  box(11, 0, 17, 3, 2.5, 0.4, 0x8a8890, true, 'Plaque');
  // the shelter: down a side alley in the corner, not straight off the yard
  box(13.5, 0, 6, 0.6, 3, 8, 0x7a7a74);
  box(15, 0, 3, 3, 1, 3, 0x3a3a3a, false, 'Shelter');

  // the outpost at the far end: a ring of low walls with a gap on the road
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    if (i === 0) continue;                       // the gap faces the road home
    box(OUTPOST.x + Math.sin(a) * OUTPOST.r, 0, OUTPOST.z + Math.cos(a) * OUTPOST.r, 3.5, 1.6, 0.6, 0x6e6e68);
  }
  const ol = label('Outpost'); ol.position.set(OUTPOST.x, 3, OUTPOST.z); scene.add(ol);

  // cover along the road: rocks, trees, a broken wall, to break its view and hide behind
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const z = -3 - rnd() * (BLOCKS * BLOCK - 2), side = rnd() < 0.5 ? -1 : 1;
    const x = roadX(z) + side * (2.6 + rnd() * 16);
    if (rnd() < 0.55) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 6, 6), grey(0x3c3a36));
      t.position.set(x, 3, z); scene.add(t);
      boxes.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3, h: 3 });
    } else box(x, 0, z, 1 + rnd() * 2, 0.6 + rnd() * 1.2, 1 + rnd() * 2, 0x5c5c58);
  }
  box(roadX(-34) - 4.5, 0, -34, 5, 2.2, 0.6, 0x66665f);       // a broken wall near the middle of the road

  const spots = {
    spawn: { x: 15, z: 3 }, shelter: { x: 15, z: 3 }, food: { x: 0, z: 11 }, shop: { x: -11, z: 8 },
    plaque: { x: 11, z: 17 }, gate: { x: 0, z: 0 }, outpost: OUTPOST,
  };
  const isSafe = (x, z) => z > 0.5 || Math.hypot(x - OUTPOST.x, z - OUTPOST.z) < OUTPOST.r;
  const collide = (x, z, r) => {
    for (const b of boxes) {
      const cx = Math.max(b.x0, Math.min(b.x1, x)), cz = Math.max(b.z0, Math.min(b.z1, z));
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-4) { x = cx + dx / d * r; z = cz + dz / d * r; }
        else { x += r; }
      }
    }
    return [Math.max(-60, Math.min(60, x)), Math.max(-90, Math.min(21, z))];
  };
  // line of sight: is the straight line from a to b clear of anything tall enough to hide behind?
  // (a crouched player, about 1 m, hides behind anything 0.8 m or taller)
  const canSee = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    for (const b of boxes) {
      if (b.h < 0.8) continue;
      let t0 = 0, t1 = 1;
      for (const [p, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
        let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < 1 && t1 > 0) return false;
    }
    return true;
  };
  const blockAt = (z) => (z > 0 ? 0 : Math.min(BLOCKS, Math.ceil(-z / BLOCK)));
  return { isSafe, collide, canSee, spots, blockAt, bounds: { x0: -30, x1: 30, z0: -BLOCKS * BLOCK, z1: -2 } };
}
