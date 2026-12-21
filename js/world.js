// The grey-box world for the first slice (concept doc, Overview › First milestone):
// a gatehouse yard (food store, one shop, one shelter, the plaque), one hand-built winding road
// of 7 blocks (10 m each) out to one outpost. Plain grey shapes on purpose: rules before art.
//
//   const W = buildWorld(scene);
//   W.isSafe(x, z)        inside the town or the outpost (monsters never go in)
//   W.path(ax, az, bx, bz)    a route round the solid things, as waypoints (for the monsters)
//   W.canSee(ax, az, bx, bz, headB, eyeA)  true if the line from A's eyes to B's head clears everything
//   W.collide(x, z, r)    pushes a circle of radius r out of the solid boxes: returns [x, z]
//   W.spots               where things are: spawn, food, shop, shelter, plaque, outpost
//   W.bounds              the wild's edges, for the monsters' wandering
//   W.blockAt(z)          which block of the road (1 to 7) you're in, 0 in town
import * as THREE from 'three';

const BLOCK = 15, BLOCKS = 7;   // m per block: 7 blocks of wild between the gate and the outpost
export const PASSAGE = 10;  // m: the gatehouse passage runs from the town wall (z 0) out to the outer gate (z -10)
// the road leaves the outer gate straight, then winds
export const roadX = (z) => { const u = Math.max(0, -z - PASSAGE); return Math.sin(u / 14) * 6 + Math.sin(u / 5.5) * 1.2; };
// the shelter, under the yard, and its stairs up (x, z extents; floor height)
const ROOM = { x0: 9.5, x1: 15.5, z0: 6, z1: 12, floor: -3 }, STAIR = { x0: 11.5, x1: 13.5, z0: 2, z1: 6 };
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
  const boxes = [], hatchLeaves = [], stockCrates = [];
  let blocked = null;                     // the route grid in use
  const grids = new Map();                // one per body size (the Lullaby is wider than a shambler); rebuilt when a gate moves
  const grey = (v) => new THREE.MeshLambertMaterial({ color: v });
  const box = (x, y, z, w, h, d, color = 0x8a8a84, solid = true, name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), grey(color));
    m.position.set(x, y + h / 2, z); scene.add(m);
    if (solid) boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, h: y + h });
    if (name) { const l = label(name); l.position.set(x, y + h + 0.8, z); scene.add(l); }
    return m;
  };

  // ground: the town paving, the wild
  // (flat sheets with a hole cut where the shelter's stairs go down)
  const sheet = (x0, x1, z0, z1, y, colour) => {
    const s = new THREE.Shape(); s.moveTo(x0, -z1); s.lineTo(x1, -z1); s.lineTo(x1, -z0); s.lineTo(x0, -z0); s.lineTo(x0, -z1);
    const hole = new THREE.Path(); hole.moveTo(STAIR.x0, -STAIR.z0); hole.lineTo(STAIR.x1, -STAIR.z0); hole.lineTo(STAIR.x1, -STAIR.z1); hole.lineTo(STAIR.x0, -STAIR.z1); hole.lineTo(STAIR.x0, -STAIR.z0);
    s.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), grey(colour)); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m);
  };
  sheet(-80, 80, -150, 50, 0, 0x4a4c48);
  sheet(-15, 15, 0, 22, 0.01, 0x6c6c66);

  // the road: a strip of darker segments following roadX, a block marker every 10 m
  for (let z = -PASSAGE; z > -BLOCKS * BLOCK; z -= 1) {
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
  // the gatehouse: an airlock. A walled passage two people wide, out from a one-person town door to a one-person
  // outer gate, each worked by hand. Inside it nothing out there can see you; the outer gate has a spy slit.
  const PW = 1.0;                                              // half-width: the passage and its gates are 2 m wide
  box(-PW - 0.5, 0, -PASSAGE / 2, 1.0, 4.2, PASSAGE + 1.4, 0x6a6a64); box(PW + 0.5, 0, -PASSAGE / 2, 1.0, 4.2, PASSAGE + 1.4, 0x6a6a64);
  box(0, 4.2, -PASSAGE / 2, PW * 2 + 2, 0.5, PASSAGE + 1.4, 0x5e5e58, false);                 // roofed over
  box(-PW - 0.6, 0, -PASSAGE - 0.45, 1.2, 5, 0.9, 0x5a5a54, false, 'Gatehouse'); box(PW + 0.6, 0, -PASSAGE - 0.45, 1.2, 5, 0.9, 0x5a5a54, false);
  for (const lz of [-PASSAGE * 0.28, -PASSAGE * 0.72]) {     // two lamps down the passage
    const lamp = new THREE.PointLight(0xffc98a, 0.6, 6.5); lamp.position.set(0, 3.4, lz); scene.add(lamp);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.copy(lamp.position); scene.add(bulb);
  }
  const passFloor = new THREE.Mesh(new THREE.PlaneGeometry(PW * 2, PASSAGE), grey(0x5e5c56)); passFloor.rotation.x = -Math.PI / 2; passFloor.position.set(0, 0.015, -PASSAGE / 2); scene.add(passFloor);
  // winches: a drum set into the wall with its round face towards you, and a spoked wheel on that face that
  // turns while someone winds it. Two per gate (either side). fx, fz: the way the face points, out from the wall.
  const winchSpokes = {};
  const winch = (name, x, z, fx, fz) => {
    const g = new THREE.Group(); g.position.set(x, 1.15, z); g.rotation.y = Math.atan2(fx, fz); scene.add(g);
    const iron = grey(0x2e2e2c), dark = grey(0x3a3632);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 10), dark); drum.rotation.x = Math.PI / 2; drum.position.z = 0.11; g.add(drum);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.04), iron); plate.position.z = 0.0; g.add(plate);   // bolted to the wall
    const wheel = new THREE.Group(); wheel.position.z = 0.25; g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8), iron); hub.rotation.x = Math.PI / 2; wheel.add(hub);
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i / 6 * Math.PI * 2; wheel.add(arm);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.035), iron); spoke.position.y = 0.15; arm.add(spoke);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6), grey(0x5a4a36)); grip.rotation.x = Math.PI / 2; grip.position.set(0, 0.3, 0.04); arm.add(grip);
    }
    winchSpokes[name] = wheel;
  };
  winch('inside', PW - 0.02, -PASSAGE + 0.75, -1, 0);      // the outer gate's, on the passage wall
  winch('outside', PW + 0.6, -PASSAGE - 0.9, 0, -1);       // and on the gatehouse front, facing the wild
  winch('townIn', PW - 0.02, -0.9, -1, 0);                 // the town gate's, on the passage wall
  winch('townOut', PW + 0.6, 0.5, 0, 1);                   // and on the town side of the wall
  const spinWinch = (name, a) => { if (winchSpokes[name]) winchSpokes[name].rotation.z += a; };
  // a beam over each pair of gates, so there's no gap above them
  for (const zEnd of [-PASSAGE, -0.1]) box(0, 3.6, zEnd, PW * 2, 0.6, 0.5, 0x4a4640, false);
  // a pair of gate leaves that part in the middle and slide into the side walls (the outer pair has a spy slit)
  const leaves = (z, slit, colour) => {
    const pair = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * PW / 2, 0, z); scene.add(g);
      const wood = grey(colour), iron = grey(0x2e2e2c), lw = PW;
      if (slit) {
        const lo = new THREE.Mesh(new THREE.BoxGeometry(lw, 1.45, 0.22), wood); lo.position.y = 0.725; g.add(lo);
        const hi = new THREE.Mesh(new THREE.BoxGeometry(lw, 2.0, 0.22), wood); hi.position.y = 2.65; g.add(hi);
      } else { const d = new THREE.Mesh(new THREE.BoxGeometry(lw, 3.65, 0.22), wood); d.position.y = 1.825; g.add(d); }
      for (const y of [0.3, 1.2, 2.2, 3.3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.02, 0.1, 0.26), iron); b.position.y = y; g.add(b); }
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.65, 0.27), iron); post.position.set(-s * (lw / 2 - 0.04), 1.825, 0); g.add(post);   // the meeting edge
      pair.push({ g, s });
    }
    const f = (k) => { for (const { g, s } of pair) g.position.x = s * (PW / 2 + k * PW * 0.92); };   // k 0 shut .. 1 slid into the walls
    f.show = (on) => { for (const { g } of pair) g.visible = on; };
    return f;
  };
  const slideGate = leaves(-PASSAGE, true, 0x4e4234), slideInner = leaves(-0.1, false, 0x56483a);
  // in a raid they can be beaten down: the leaves go, splintered planks lie about, until they're mended
  const broken = { outer: false, inner: false }, wreck = { outer: [], inner: [] };
  const gateBox = { x0: -PW, x1: PW, z0: -PASSAGE - 0.15, z1: -PASSAGE + 0.15, h: 3.65 };
  boxes.push(gateBox);
  let gateUp = false;
  // the town gate: the same sliding pair (no slit); it slides shut by itself, and only opens while the outer gate is
  // down and nothing's in the passage
  const innerBox = { x0: -PW, x1: PW, z0: -0.25, z1: 0.05, h: 3.65 };
  boxes.push(innerBox);
  let innerShut = true;
  const setInner = (k) => {               // k: 0 shut .. 1 open (slid apart)
    slideInner(k);
    const shut = k < 0.6 && !broken.inner;
    if (shut && !innerShut) boxes.push(innerBox);
    if (!shut && innerShut) boxes.splice(boxes.indexOf(innerBox), 1);
    if (shut !== innerShut) grids.clear();          // the monsters' routes change
    innerShut = shut;
  };
  // k: 0 shut .. 1 fully up. It stops people (and sight) until it's well up.
  const setGate = (k) => {
    slideGate(k);
    const up = k > 0.65 || broken.outer;
    if (up && !gateUp) boxes.splice(boxes.indexOf(gateBox), 1);
    if (!up && gateUp) boxes.push(gateBox);
    if (up !== gateUp) grids.clear();
    gateUp = up;
  };
  const breakGate = (which) => {
    if (broken[which]) return;
    broken[which] = true;
    const z = which === 'outer' ? -PASSAGE : -0.1;
    (which === 'outer' ? slideGate : slideInner).show(false);
    let s2 = which === 'outer' ? 3 : 7; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 7; i++) {         // planks thrown down where the gate stood
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.6 + r2() * 1.4), grey(which === 'outer' ? 0x4e4234 : 0x56483a));
      m.position.set((r2() - 0.5) * 1.8, 0.05 + r2() * 0.1, z + (r2() - 0.5) * 2.4 + (which === 'outer' ? 1.2 : 1.0)); m.rotation.set(r2() * 0.3, r2() * 3, r2() * 0.3);
      scene.add(m); wreck[which].push(m);
    }
    if (which === 'outer') setGate(1); else setInner(1);
  };
  const mendGates = (only) => {          // rebuilt (one gate, or both): back in place, shut
    for (const which of only ? [only] : ['outer', 'inner']) {
      if (!broken[which]) continue;
      broken[which] = false; for (const m of wreck[which]) scene.remove(m); wreck[which] = [];
      (which === 'outer' ? slideGate : slideInner).show(true);
      if (which === 'outer') { gateUp = true; setGate(0); } else { innerShut = false; setInner(0); }
    }
  };
  box(-17, 0, 11, 1, 4, 22, 0x7a7a74); box(17, 0, 11, 1, 4, 22, 0x7a7a74); box(0, 0, 22, 35, 4, 1, 0x7a7a74);
  box(0, 0, 11, 3, 2.2, 3, 0x8c7a5a, true, 'Food store');
  // the shop: a front room with what's for sale set out on a shelf, and a backroom where the supplies are kept
  {
    const X0 = -14.5, X1 = -7.5, Z0 = 3.5, Z1 = 11.5, ZB = 8.5, H = 3, wall = 0x7a8288, t = 0.3;
    box(X0, 0, (Z0 + Z1) / 2, t, H, Z1 - Z0, wall); box((X0 + X1) / 2, 0, Z1, X1 - X0, H, t, wall); box((X0 + X1) / 2, 0, Z0, X1 - X0, H, t, wall);
    box(X1, 0, (Z0 + 4.85) / 2, t, H, 4.85 - Z0, wall); box(X1, 0, (6.85 + Z1) / 2, t, H, Z1 - 6.85, wall);      // the front, a doorway at z 4.85 .. 6.85
    box(X1, 2.3, 5.85, t, H - 2.3, 2.0, wall, false);                                                       // over the doorway
    box((X0 - 12) / 2, 0, ZB, -12 - X0, H, t, wall); box((-10 + X1) / 2, 0, ZB, X1 + 10, H, t, wall);   // the backroom wall, a doorway in the middle
    box(-11, 2.3, ZB, 2.0, H - 2.3, t, wall, false);
    box((X0 + X1) / 2, H, (Z0 + Z1) / 2, X1 - X0 + 0.4, 0.25, Z1 - Z0 + 0.4, 0x5c6266, false);              // the roof
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), grey(0x5a544c)); floor.rotation.x = -Math.PI / 2; floor.position.set((X0 + X1) / 2, 0.02, (Z0 + Z1) / 2); scene.add(floor);
    const sign = label('Shop'); sign.position.set(X1 + 0.3, 3.3, 5.85); scene.add(sign);
    // the shelf, and what's on it
    box(X0 + 0.55, 0, 6, 0.8, 0.9, 4, 0x5c4c36);
    for (const [dx, dz] of [[0, 0], [0.18, 0.12], [-0.1, 0.2], [0.06, -0.18]]) box(X0 + 0.55 + dx, 0.9, 5 + dz, 0.16, 0.12, 0.16, 0x6a6a64, false);   // stones
    box(X0 + 0.55, 0.9, 7, 0.3, 0.14, 0.22, 0xd8d4c8, false); box(X0 + 0.55, 1.04, 7, 0.22, 0.1, 0.16, 0xe8e4d8, false);                          // bandages
    const tag = (text, z) => { const l = label(text); l.scale.set(1.5, 0.37, 1); l.position.set(X0 + 0.75, 1.6, z); scene.add(l); };
    tag('Stones: 2 supplies', 5); tag('Bandage: 1 supply', 7);
    // the backroom: crates of supplies
    // one small crate per supply in stock, stacked against the back wall (up to 24: a full backroom)
    const crateGeo = new THREE.BoxGeometry(0.5, 0.42, 0.5), crateMat = [grey(0x6e5c40), grey(0x7a6646), grey(0x645236)];
    let n = 0;
    for (let lvl = 0; lvl < 3; lvl++) for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
      const m = new THREE.Mesh(crateGeo, crateMat[(n * 7 + lvl) % 3]);
      m.position.set(-14 + col * 0.56 + (lvl % 2) * 0.04, 0.21 + lvl * 0.43, 11.0 - row * 0.56); m.rotation.y = ((n * 37) % 9 - 4) * 0.02;
      m.visible = false; scene.add(m); stockCrates.push(m); n++;
    }
    boxes.push({ x0: -14.35, x1: -11.85, z0: 10.15, z1: 11.35, y0: 0, h: 1.3 });   // the stack's corner: solid either way
    const bl = label('Supplies'); bl.scale.set(1.6, 0.4, 1); bl.position.set(-12.8, 1.9, 10.4); scene.add(bl);
    const lamp = new THREE.PointLight(0xffc98a, 0.7, 7); lamp.position.set(-11, 2.5, 6.5); scene.add(lamp);
    const lamp2 = new THREE.PointLight(0xffc98a, 0.5, 4.5); lamp2.position.set(-11, 2.5, 10); scene.add(lamp2);
  }
  box(11, 0, 17, 3, 2.5, 0.4, 0x8a8890, true, 'Plaque');
  // the town hall: where the town's supplies are spent on making it stronger. Three tables, one for each upgrade.
  {
    const X0 = -15, X1 = -6.5, Z0 = 14, Z1 = 20.8, H = 3.4, wall = 0x8a8478, t = 0.3;
    box(X0, 0, (Z0 + Z1) / 2, t, H, Z1 - Z0, wall); box(X1, 0, (Z0 + Z1) / 2, t, H, Z1 - Z0, wall); box((X0 + X1) / 2, 0, Z1, X1 - X0, H, t, wall);
    box((X0 - 11.75) / 2, 0, Z0, -11.75 - X0, H, t, wall); box((-9.75 + X1) / 2, 0, Z0, X1 + 9.75, H, t, wall);   // the front, a doorway in the middle
    box(-10.75, 2.4, Z0, 2.0, H - 2.4, t, wall, false);
    box((X0 + X1) / 2, H, (Z0 + Z1) / 2, X1 - X0 + 0.4, 0.25, Z1 - Z0 + 0.4, 0x6a645a, false);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), grey(0x5e564a)); floor.rotation.x = -Math.PI / 2; floor.position.set((X0 + X1) / 2, 0.02, (Z0 + Z1) / 2); scene.add(floor);
    const sign = label('Town hall'); sign.position.set(-10.75, 3.7, Z0 - 0.3); scene.add(sign);
    for (const [x, name] of [[-13.2, 'Gates'], [-10.75, 'Backroom'], [-8.3, 'Stash']]) {
      box(x, 0, 19.6, 1.6, 0.85, 0.9, 0x5c4c36);                                                   // a table
      box(x, 0.85, 19.6, 0.9, 0.02, 0.6, 0xd8d0b8, false);                                         // plans laid out on it
      const l = label(name); l.scale.set(1.6, 0.4, 1); l.position.set(x, 1.7, 19.6); scene.add(l);
    }
    const lamp = new THREE.PointLight(0xffc98a, 0.8, 8); lamp.position.set(-10.75, 2.8, 17.5); scene.add(lamp);
  }

  // the shelter: a room under the yard, with stone steps up into the yard (you wake down here)
  {
    const R = ROOM, S = STAIR, D = R.floor, H = 2.6, stone = 0x5a5850, dark = 0x403e3a;
    box((R.x0 + R.x1) / 2, D - 0.2, (R.z0 + R.z1) / 2, R.x1 - R.x0, 0.2, R.z1 - R.z0, 0x4e4a44);          // floor
    box((R.x0 + R.x1) / 2, D + H, (R.z0 + R.z1) / 2, R.x1 - R.x0 + 0.4, 0.3, R.z1 - R.z0 + 0.4, dark, false); // ceiling
    box(R.x0 - 0.15, D, (R.z0 + R.z1) / 2, 0.3, H, R.z1 - R.z0, stone); box(R.x1 + 0.15, D, (R.z0 + R.z1) / 2, 0.3, H, R.z1 - R.z0, stone);
    box((R.x0 + R.x1) / 2, D, R.z1 + 0.15, R.x1 - R.x0, H, 0.3, stone);
    box((R.x0 + S.x0) / 2, D, R.z0 - 0.15, S.x0 - R.x0, H, 0.3, stone); box((S.x1 + R.x1) / 2, D, R.z0 - 0.15, R.x1 - S.x1, H, 0.3, stone);   // the wall the stairs come through
    box(S.x0 - 0.15, D, (S.z0 + S.z1) / 2, 0.3, -D, S.z1 - S.z0, stone); box(S.x1 + 0.15, D, (S.z0 + S.z1) / 2, 0.3, -D, S.z1 - S.z0, stone);   // stairwell sides
    box((S.x0 + S.x1) / 2, D + H, S.z1 + 0.1, S.x1 - S.x0, -D - H, 0.2, dark, false);                     // the wall above the bottom step, up to the yard
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const top = D + (i + 1) * (-D / steps), zA = S.z1 - (i + 1) * (S.z1 - S.z0) / steps;
      box((S.x0 + S.x1) / 2, D, zA + (S.z1 - S.z0) / steps / 2, S.x1 - S.x0, top - D, (S.z1 - S.z0) / steps, 0x6a665e, false);
    }
    // up top: a low stone surround on three sides, open towards the gate
    box(S.x0 - 0.25, 0, (S.z0 + S.z1 + 0.5) / 2, 0.5, 0.9, S.z1 - S.z0 + 0.5, stone); box(S.x1 + 0.25, 0, (S.z0 + S.z1 + 0.5) / 2, 0.5, 0.9, S.z1 - S.z0 + 0.5, stone);   // (flush with the top step: room to walk round in front)
    box((S.x0 + S.x1) / 2, 0, S.z1 + 0.25, S.x1 - S.x0 + 1, 0.9, 0.5, stone, true, 'Shelter');
    // the hatch: two heavy leaves over the stairwell, hinged at the sides, that swing up and stand open like cellar doors
    const wood = grey(0x4a3e30), iron = grey(0x2e2e2c), L2 = S.z1 - S.z0, W2 = (S.x1 - S.x0) / 2;
    for (const side of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(side < 0 ? S.x0 : S.x1, 0.06, (S.z0 + S.z1) / 2); scene.add(g);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(W2 - 0.02, 0.08, L2 - 0.04), wood); leaf.position.x = -side * W2 / 2; g.add(leaf);
      for (const bz of [-L2 * 0.35, 0, L2 * 0.35]) { const b = new THREE.Mesh(new THREE.BoxGeometry(W2 - 0.04, 0.1, 0.12), iron); b.position.set(-side * W2 / 2, 0.01, bz); g.add(b); }
      const ring = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.14), iron); ring.position.set(-side * (W2 - 0.15), 0.06, -L2 * 0.4); g.add(ring);
      hatchLeaves.push({ g, side });
    }
    // inside: bunks, a table, a lamp
    for (const [x, z] of [[R.x0 + 0.6, R.z0 + 1.5], [R.x0 + 0.6, R.z0 + 4.2], [R.x1 - 0.6, R.z0 + 4.2]]) box(x, D, z, 1, 0.5, 2.1, 0x5a4a3a);
    box(R.x1 - 1.0, D, R.z0 + 1.4, 1.2, 0.8, 0.8, 0x6a5440);
    box((R.x0 + R.x1) / 2, D, R.z1 - 0.45, 1.2, 0.7, 0.7, 0x5c4c36, true, 'Stash');   // a crate: what's hidden here, raiders can't take
    const lamp = new THREE.PointLight(0xffc98a, 1.0, 8); lamp.position.set((R.x0 + R.x1) / 2, D + 2.2, (R.z0 + R.z1) / 2); scene.add(lamp);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.copy(lamp.position); scene.add(bulb);
  }

  // shut, the hatch closes off the top of the stairs: nobody gets in from the yard, and from below you stop on the
  // stairs before your head meets it
  const hatchBox = { x0: STAIR.x0, x1: STAIR.x1, z0: STAIR.z0 - 0.1, z1: STAIR.z0 + 2.1, y0: ROOM.floor, h: 1.2 };
  boxes.push(hatchBox);
  let hatchShut = true;
  const setHatch = (k) => {               // k: 0 shut .. 1 standing open
    for (const { g, side } of hatchLeaves) g.rotation.z = -side * k * Math.PI / 2 * 0.97;   // up and out, away from the stairs
    const shut = k < 0.5;
    if (shut && !hatchShut) boxes.push(hatchBox);
    if (!shut && hatchShut) boxes.splice(boxes.indexOf(hatchBox), 1);
    if (shut !== hatchShut) grids.clear();
    hatchShut = shut;
  };

  // the outpost at the far end: a ring of low walls with a gap on the road
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    if (i === 0) continue;                       // the gap faces the road home
    box(OUTPOST.x + Math.sin(a) * OUTPOST.r, 0, OUTPOST.z + Math.cos(a) * OUTPOST.r, 3.5, 1.6, 0.6, 0x6e6e68);
  }
  const ol = label('Outpost'); ol.position.set(OUTPOST.x, 3, OUTPOST.z); scene.add(ol);

  // cover along the road: rocks, trees, a broken wall, to break its view and hide behind
  const OUTSKIRTS = PASSAGE + 9;   // a clearing in front of the outer gate
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 95; i++) {
    const z = -3 - rnd() * (BLOCKS * BLOCK - 2), side = rnd() < 0.5 ? -1 : 1;
    const x = roadX(z) + side * (2.6 + rnd() * 16);
    const tree = rnd() < 0.55, bw = 1 + rnd() * 2, bh = 0.6 + rnd() * 1.2, bd = 1 + rnd() * 2;
    if (z > -OUTSKIRTS) continue;                // the outskirts: bare ground between the gate and the wild
    if (tree) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 6, 6), grey(0x3c3a36));
      t.position.set(x, 3, z); scene.add(t);
      boxes.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3, h: 3 });
    } else box(x, 0, z, bw, bh, bd, 0x5c5c58);
  }
  box(roadX(-34) - 4.5, 0, -34, 5, 2.2, 0.6, 0x66665f);       // a broken wall near the middle of the road

  const spots = {
    spawn: { x: 12.5, z: 10.5 }, shelter: { x: 12.5, z: 10.5 }, food: { x: 0, z: 11 }, shop: { x: -11, z: 10 }, buyStones: { x: -13.4, z: 5 }, buyBandage: { x: -13.4, z: 7 }, upGates: { x: -13.2, z: 18.6 }, upBackroom: { x: -10.75, z: 18.6 }, upStash: { x: -8.3, z: 18.6 },
    plaque: { x: 11, z: 17 }, stash: { x: (ROOM.x0 + ROOM.x1) / 2, z: ROOM.z1 - 0.45 }, gate: { x: 0, z: -PASSAGE }, outpost: OUTPOST,
  };
  const inPassage = (x, z) => Math.abs(x) < 1.0 && z > -PASSAGE - 0.15 && z <= 0.5;
  const isSafe = (x, z) => z > 0.5 || Math.hypot(x - OUTPOST.x, z - OUTPOST.z) < OUTPOST.r;
  // the Lullaby won't go under a gatehouse: for her, the passage counts as town
  const isSafeLullaby = (x, z) => isSafe(x, z) || inPassage(x, z);
  // y: the level you're standing at (0 on the ground; below it in the shelter). Only what's at your height stops you.
  const collide = (x, z, r, y = 0) => {
    for (const b of boxes) {
      if (b.h <= y + 0.1 || (b.y0 || 0) >= y + 1.8) continue;
      const cx = Math.max(b.x0, Math.min(b.x1, x)), cz = Math.max(b.z0, Math.min(b.z1, z));
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-4) { x = cx + dx / d * r; z = cz + dz / d * r; }
        else { x += r; }
      }
    }
    return [Math.max(-60, Math.min(60, x)), Math.max(-(BLOCKS * BLOCK + 20), Math.min(21, z))];
  };
  // route finding for the monsters: A* over a 0.5 m grid of the wild, solid boxes grown by the
  // monster's radius so a route never scrapes a wall. Returns waypoints [{x, z}, ...] or null.
  const G = 0.5, GX0 = -32, GZ0 = -(BLOCKS * BLOCK + 16), GW = 128, GH = Math.ceil((22 - GZ0) / G);   // covers x -32..32, the whole road and outpost, and the town
  const buildGrid = (r) => {
    blocked = new Uint8Array(GW * GH);
    for (const b of boxes) {
      if (b.h <= 0.1) continue;                    // underground: the shelter's walls don't stop anyone up top
      const i0 = Math.max(0, Math.floor((b.x0 - r - GX0) / G)), i1 = Math.min(GW - 1, Math.floor((b.x1 + r - GX0) / G));
      const j0 = Math.max(0, Math.floor((b.z0 - r - GZ0) / G)), j1 = Math.min(GH - 1, Math.floor((b.z1 + r - GZ0) / G));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blocked[j * GW + i] = 1;
    }
  };
  const cell = (x, z) => [Math.max(0, Math.min(GW - 1, Math.floor((x - GX0) / G))), Math.max(0, Math.min(GH - 1, Math.floor((z - GZ0) / G)))];
  const nearestFree = (i, j) => {
    if (!blocked[j * GW + i]) return [i, j];
    for (let rr = 1; rr < 12; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
      const a = i + di, b = j + dj;
      if (a >= 0 && b >= 0 && a < GW && b < GH && !blocked[b * GW + a]) return [a, b];
    }
    return null;
  };
  const path = (ax, az, bx, bz, r = 0.5) => {
    blocked = grids.get(r); if (!blocked) { buildGrid(r); grids.set(r, blocked); }
    const s = nearestFree(...cell(ax, az)), g = nearestFree(...cell(bx, bz));
    if (!s || !g) return null;
    const N = GW * GH, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [], push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r2 = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top[1]; };
    const sk = s[1] * GW + s[0], gk = g[1] * GW + g[0];
    const h = (k) => { const dx = Math.abs((k % GW) - g[0]), dz = Math.abs(((k / GW) | 0) - g[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    gs[sk] = 0; push(sk, h(sk));
    let found = false, steps = 0;
    while (heap.length && steps++ < 20000) {
      const k = pop(); if (closed[k]) continue; closed[k] = 1;
      if (k === gk) { found = true; break; }
      const i = k % GW, j = (k / GW) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue;
        const n = b * GW + a; if (blocked[n] || closed[n]) continue;
        if (di && dj && (blocked[j * GW + a] || blocked[b * GW + i])) continue;   // no cutting corners
        const ng = gs[k] + (di && dj ? 1.414 : 1);
        if (ng < gs[n]) { gs[n] = ng; from[n] = k; push(n, ng + h(n)); }
      }
    }
    if (!found) return null;
    const pts = [];
    for (let k = gk; k !== -1; k = from[k]) pts.push({ x: GX0 + ((k % GW) + 0.5) * G, z: GZ0 + (((k / GW) | 0) + 0.5) * G });
    pts.reverse();
    // pull the string: keep only the corners, skipping points it can walk straight past
    const clear = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (G * 0.5)); for (let t = 1; t < n; t++) { const [ci, cj] = cell(p.x + (q.x - p.x) * t / n, p.z + (q.z - p.z) * t / n); if (blocked[cj * GW + ci]) return false; } return true; };
    const out = []; let a = pts[0];
    for (let i = 1; i < pts.length; i++) if (!clear(a, pts[i])) { a = pts[i - 1]; out.push(a); }
    out.push(pts[pts.length - 1]);
    return out;
  };
  // line of sight: is the straight line from a to b clear of anything tall enough to hide behind?
  // cover must reach minH: 0.8 m hides someone crouching, 1.4 m someone standing
  // in 3D: from the viewer's eyes (ha) to the target's head (hb). A tall viewer looks over a block
  // that hides you from a short one; a crouched head is lower, so it ducks behind more.
  const canSee = (ax, az, bx, bz, hb = 1.0, ha = hb) => {
    const dx = bx - ax, dz = bz - az;
    for (const b of boxes) {
      if (b.h < Math.min(ha, hb)) continue;
      let t0 = 0, t1 = 1;
      for (const [p, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
        let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < 1 && t1 > 0) {
        const lo = Math.max(0, t0), hi = Math.min(1, t1);
        if (Math.min(ha + (hb - ha) * lo, ha + (hb - ha) * hi) < b.h) return false;   // the line dips below its top
      }
    }
    return true;
  };
  // how high the floor is where you stand: down in the shelter, sloping up the stairs, else the ground
  // (over the room it's the room's floor only if you're already down there: up top you walk across the yard above it)
  const floorAt = (x, z, y = 0) => {
    if (x > ROOM.x0 && x < ROOM.x1 && z > ROOM.z0 && z < ROOM.z1) return y < -1 ? ROOM.floor : 0;
    if (x > STAIR.x0 && x < STAIR.x1 && z > STAIR.z0 && z <= ROOM.z0) return ROOM.floor * (z - STAIR.z0) / (STAIR.z1 - STAIR.z0);
    return 0;
  };
  const onStairs = (x, z) => x > STAIR.x0 && x < STAIR.x1 && z > STAIR.z0 && z <= STAIR.z1;
  const blockAt = (z) => (z > 0 ? 0 : Math.min(BLOCKS, Math.ceil(-z / BLOCK)));
  return { isSafe, isSafeLullaby, inPassage, collide, floorAt, canSee, path, boxes, spots, setGate, setInner, spinWinch, PASSAGE, setStock: (k) => stockCrates.forEach((m, i) => { m.visible = i < k; }), setHatch, breakGate, mendGates, onStairs,
    gateShut: () => boxes.includes(gateBox), innerShut: () => boxes.includes(innerBox), hatchShut: () => hatchShut, broken,
    hatch: { top: { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.z0 - 0.4 }, below: { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.z0 + 2.6 }, inside: { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.z0 + 2.0 } },
    winches: { inside: { x: 0.55, z: -PASSAGE + 0.75 }, outside: { x: 1.6, z: -PASSAGE - 1.35 }, townIn: { x: 0.55, z: -0.9 }, townOut: { x: 1.6, z: 0.95 } }, door: { x: 0, z: -0.1 }, blockAt, bounds: { x0: -30, x1: 30, z0: -BLOCKS * BLOCK, z1: -0.9 } };   // z1: right up to the wall
}
