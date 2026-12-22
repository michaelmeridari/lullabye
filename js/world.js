// The world: what's solid, what works (gates, winches, hatch, the shop's stock) and how the monsters find their way.
// What it all looks like is in town.js and wild.js, built from the same numbers with the kit (kit.js).
// A gatehouse town (food store, shop, town hall, a shelter under the yard, flats at the back) and one winding road:
// 7 blocks to the old checkpoint (wild.js), then deep woods, a farm, the works (you have to go through it), the marsh,
// and the second town's gate (far.js).
//
//   const W = buildWorld(scene, air);
//   W.isSafe(x, z)        inside the town or the outpost (monsters never go in)
//   W.path(ax, az, bx, bz)    a route round the solid things, as waypoints (for the monsters)
//   W.canSee(ax, az, bx, bz, headB, eyeA)  true if the line from A's eyes to B's head clears everything
//   W.collide(x, z, r)    pushes a circle of radius r out of the solid boxes: returns [x, z]
//   W.groundY(x, z)       how high the ground is drawn there: for the eye only, the rules all run on the flat
//   W.spots               where things are: spawn, food, shop, shelter, plaque, outpost
//   W.near, W.bounds      the first stretch (gate to checkpoint), and all of it, for the monsters' wandering
//   W.wet(x, z)           true where you'd be wading   W.tight    the ways too narrow for the Lullaby
//   W.lull                collide and path as they are for her
//   W.blockAt(z)          which block of the road (1 to 7) you're in, 0 in town
import * as THREE from 'three';
import { createKit } from './kit.js';
import { mat, blockGeo, loft, noiseTile, TEX, standStill } from './art.js';
import { buildTown } from './town.js';
import { buildWild } from './wild.js';
import { buildFar } from './far.js';

const BLOCK = 15, BLOCKS = 7;   // m per block: 7 blocks of wild between the gate and the outpost
export const PASSAGE = 10;  // m: the gatehouse passage runs from the town wall (z 0) out to the outer gate (z -10)
// the road leaves the outer gate straight, then winds
// (dead straight through the works)
const c1 = (x) => Math.max(0, Math.min(1, x)), ease = (x, a, b) => { const k = c1((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const roadX = (z) => { const u = Math.max(0, -z - PASSAGE); return (Math.sin(u / 14) * 6 + Math.sin(u / 5.5) * 1.2) * (1 - ease(u, 208, 222) + ease(u, 302, 318)); };
export const WORKS = { x0: -30, x1: 30, z0: -310, z1: -234 }, MARSH = { z0: -384, z1: -314 }, END = -400;      // the far wall
// how far you can leave the road before the woods notice, and the places off it where it's all right to be
export const LINE = 17;
const HAVENS = [[18, -86, 10], [-17, -50, 5], [-20.5, -93, 14], [roadX(-204) + 14, -203, 16], [-19, -350, 11], [15, -350, 7], [18, -372, 9]];
export const strayOf = (x, z) => { if (z > -11 || z < WORKS.z1 + 2 && z > WORKS.z0 - 2 || z < -384) return 0; let d = Math.abs(x - roadX(z)) - LINE; for (const [a, b, r] of HAVENS) d = Math.min(d, Math.hypot(x - a, z - b) - r); return Math.max(0, d); };
export const FAR = { x: roadX(-391), z: -391, r: 7 };        // the ground before the second town's gate
// the causeway over the marsh has gone in two places; boards go round (points, with a width)
const GAPS = [[-339, -331], [-368, -358]], BOARDS = [
  [[roadX(-329.5) + 1, -329.5], [roadX(-333) + 7, -333], [roadX(-338) + 7.5, -338], [roadX(-341) + 1, -341.2]],
  [[roadX(-356) - 1, -356], [roadX(-359) - 6.5, -359.5], [roadX(-366) - 7, -367], [roadX(-370) - 1, -370]],
  [[roadX(-347) - 1, -347], [-10, -348], [-15.5, -349.5]],
], ISLES = [[-19, -350, 6.5], [15, -350, 4], [18, -372, 5]];
// the shelter, under the yard, and its stairs up (x, z extents; floor height)
const ROOM = { x0: 9.5, x1: 15.5, z0: 6, z1: 12, floor: -3 }, STAIR = { x0: 11.5, x1: 13.5, z0: 2, z1: 6 };
const OUTPOST = { x: roadX(-(BLOCKS * BLOCK + 6)), z: -(BLOCKS * BLOCK + 6), r: 7 };
export const FALLEN = { x: -20.5, z: -93, r: 7.5 };          // an outpost nobody holds any more, off the road to the west
export const TOWN = { x0: -26, x1: 26, z0: 0, z1: 46 };   // inside the wall

export function buildWorld(scene, air) {
  const boxes = [], hatchLeaves = [], stockCrates = [];
  let blocked = null;                     // the route grid in use
  const grids = new Map();                // one per body size (the Lullaby is wider than a shambler); rebuilt when a gate moves
  const K = createKit(scene, air, boxes), { M, block, solid, rod } = K, PW = 1.0;      // PW: half-width, the passage and its gates are 2 m wide
  // the ground out there rises and falls a little, away from the road, the town and the outpost
  const N = noiseTile(41), c01 = (x) => Math.max(0, Math.min(1, x));
  const railZ = -68;
  const toSeg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = c1(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const boardD = (x, z) => { let d = 99; for (const B of BOARDS) for (let i = 0; i < B.length - 1; i++) d = Math.min(d, toSeg(x, z, B[i], B[i + 1])); return d; };
  // how dry it is out in the marsh: the causeway, the islands (the boards are over the water, not on it)
  const soak = (z) => ease(-z, -MARSH.z1, -MARSH.z1 + 9) * (1 - ease(-z, -MARSH.z0 - 8, -MARSH.z0));
  const dry = (x, z) => { const g = Math.min(...GAPS.map(([a, b]) => Math.max(a - z, z - b))); let d = c1((3.9 - Math.abs(x - roadX(z))) / 1.5) * c1((g + 0.3) / 1.2 + 0.0); for (const [a, b, r] of ISLES) d = Math.max(d, c1((r - Math.hypot(x - a, z - b)) / 1.6)); return d; };
  const wet = (x, z) => z < MARSH.z1 && z > MARSH.z0 && soak(z) * (1 - dry(x, z)) > 0.5 && boardD(x, z) > 0.95;
  const groundY = (x, z) => {
    if (z < MARSH.z1 && soak(z) > 0) return (N.fbm(x / 20 + 5, z / 20 + 5, 4) - 0.45) * 0.3 * (1 - dry(x, z)) - 0.5 * soak(z) * (1 - dry(x, z)) * (boardD(x, z) < 0.95 ? 0 : 1);
    if (z > -13) return z > -1 ? 0 : (N.fbm(x / 60 + 5, z / 60 + 5, 4) - 0.45) * 1.2 * c01((Math.abs(x) - 30) / 10);
    const off = Math.abs(x - roadX(z)), away = c01((off - 3.6) / 5) * c01((-z - 14) / 8) * c01((Math.hypot(x - OUTPOST.x, z - OUTPOST.z) - 9) / 5) * c01((Math.hypot(x - FALLEN.x, z - FALLEN.z) - 9) / 5) * c01((Math.abs(z - railZ) - 2.6) / 3), far = (1 + c01((off - 24) / 20) * 2) * (1 - ease(-z, 224, 234) + ease(-z, 310, 316)) * (1 - ease(-z, 372, 382));
    return (N.fbm(x / 46 + 5, z / 46 + 5, 4) - 0.44) * 1.5 * far * away - 0.22 * (z < -228 ? 0 : 1) * Math.exp(-Math.pow((off - 2.9) / 0.6, 2)) * c01((-z - 16) / 5) * c01((Math.hypot(x - OUTPOST.x, z - OUTPOST.z) - 8) / 3) * c01((Math.abs(z - railZ) - 2.6) / 2);
  };
  Object.assign(K, { roadX, groundY, PASSAGE, ROOM, STAIR, OUTPOST, FALLEN, TOWN, PW, BLOCK, BLOCKS, railZ, crates: stockCrates, WORKS, MARSH, END, FAR, GAPS, BOARDS, ISLES, wet, strayOf, LINE });

  // ---------- the wall and the gatehouse ----------
  const { x0: TX0, x1: TX1, z1: TZ1 } = TOWN;
  for (const s of [-1, 1]) solid(Math.min(s * 2, s * 62), Math.max(s * 2, s * 62), -0.5, 0.5, 4);     // (the fence runs on past the town, so there's no way round)
  solid(TX0 - 0.5, TX0 + 0.5, 0, TZ1, 4); solid(TX1 - 0.5, TX1 + 0.5, 0, TZ1, 4); solid(TX0 - 0.5, TX1 + 0.5, TZ1 - 0.5, TZ1 + 0.5, 4);
  // the gatehouse: an airlock. A walled passage two people wide, out from a town door to an outer gate, each worked
  // by hand. Inside it nothing out there can see you; the outer gate has a spy slit.
  for (const s of [-1, 1]) solid(Math.min(s * PW, s * (PW + 1)), Math.max(s * PW, s * (PW + 1)), -PASSAGE / 2 - (PASSAGE + 1.4) / 2, -PASSAGE / 2 + (PASSAGE + 1.4) / 2, 4.2);

  // winches: a drum set into the wall with its round face towards you, and a spoked wheel on that face that
  // turns while someone winds it. Two per gate (either side). fx, fz: the way the face points, out from the wall.
  const winchSpokes = {};
  const mesh = (g, m, x = 0, y = 0, z = 0, into = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); into.add(o); return o; };
  const cyl = (r, len) => loft([[-len / 2, r, r], [len / 2, r, r]], { sides: 9, box: 1, shade: 0 });
  const winch = (name, x, z, fx, fz) => {
    const g = new THREE.Group(); g.position.set(x, 1.15, z); g.rotation.y = Math.atan2(fx, fz); scene.add(g);
    mesh(cyl(0.2, 0.22), M.rust, 0, 0, 0.11, g).rotation.x = Math.PI / 2;
    mesh(blockGeo(0.6, 0.6, 0.04, 1, { ao: 0 }), M.dark, 0, 0, 0, g);                                    // bolted to the wall
    for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(blockGeo(0.05, 0.05, 0.03, 1, { ao: 0 }), M.steel, a * 0.25, b * 0.25, 0.03, g);
    mesh(blockGeo(0.64, 0.12, 0.03, 1, { ao: 0 }), M.hazard, 0, 0.42, 0.0, g);
    const wheel = new THREE.Group(); wheel.position.z = 0.25; g.add(wheel);
    mesh(cyl(0.06, 0.06), M.steel, 0, 0, 0, wheel).rotation.x = Math.PI / 2;
    { const rim = new THREE.TorusGeometry(0.3, 0.018, 4, 14); rim.setAttribute('color', new THREE.Float32BufferAttribute(new Array(rim.attributes.position.count * 3).fill(1), 3)); mesh(rim, M.steel, 0, 0, 0, wheel); }
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i / 6 * Math.PI * 2; wheel.add(arm);
      mesh(blockGeo(0.035, 0.3, 0.035, 1, { ao: 0 }), M.steel, 0, 0.15, 0, arm); if (i % 2 === 0) mesh(cyl(0.025, 0.1), M.planks, 0, 0.3, 0.05, arm).rotation.x = Math.PI / 2;
    }
    winchSpokes[name] = wheel;
  };
  winch('inside', PW - 0.05, -PASSAGE + 0.75, -1, 0);      // the outer gate's, on the passage wall
  winch('outside', PW + 0.6, -PASSAGE - 0.92, 0, -1);      // and on the gatehouse front, facing the wild
  winch('townIn', PW - 0.05, -0.9, -1, 0);                 // the town gate's, on the passage wall
  winch('townOut', PW + 0.6, 0.72, 0, 1);                  // and on the town side of the wall
  const spinWinch = (name, a) => { if (winchSpokes[name]) winchSpokes[name].rotation.z += a; };
  // a pair of gate leaves that part in the middle and slide into the side walls (the outer pair has a spy slit)
  const leaves = (z, slit, skin) => {
    const pair = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * PW / 2, 0, z); scene.add(g);
      const lw = PW;
      if (slit) { mesh(blockGeo(lw, 1.45, 0.18, 2), skin, 0, 0.725, 0, g); mesh(blockGeo(lw, 2.0, 0.18, 2, { ao: 0 }), skin, 0, 2.65, 0, g); }
      else mesh(blockGeo(lw, 3.65, 0.18, 2), skin, 0, 1.825, 0, g);
      for (const y of [0.3, 1.2, 2.2, 3.3]) mesh(blockGeo(lw + 0.02, 0.12, 0.25, 1, { ao: 0 }), M.rust, 0, y, 0, g);
      mesh(blockGeo(0.09, 3.65, 0.27, 1, { ao: 0 }), M.dark, -s * (lw / 2 - 0.045), 1.825, 0, g);         // the meeting edge
      // where it's been beaten in and mended: boards across the outside, no two the same
      for (const [bx, by, bw, a] of s < 0 ? [[0.05, 0.75, 0.86, 0.09], [-0.05, 2.7, 0.8, -0.12]] : [[0, 1.0, 0.82, -0.07], [0.06, 1.85, 0.7, 0.1]]) if (!slit || by < 1.2 || by > 1.9) mesh(blockGeo(bw, 0.2, 0.05, 1, { ao: 0 }), M.planks, bx, by, -0.14, g).rotation.z = a;
      pair.push({ g, s });
    }
    const f = (k) => { for (const { g, s } of pair) g.position.x = s * (PW / 2 + k * PW * 0.92); };   // k 0 shut .. 1 slid into the walls
    f.show = (on) => { for (const { g } of pair) g.visible = on; };
    return f;
  };
  const slideGate = leaves(-PASSAGE, true, M.sheet), slideInner = leaves(-0.1, false, M.planks);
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
    for (let i = 0; i < 9; i++) {         // boards and torn sheet thrown down where the gate stood
      const tin = i % 3 === 0, m = new THREE.Mesh(tin ? blockGeo(0.5 + r2() * 0.4, 0.03, 0.6 + r2() * 0.8, 2, { ao: 0 }) : blockGeo(0.2, 0.06, 0.6 + r2() * 1.4, 1, { ao: 0 }), tin && which === 'outer' ? M.sheet : M.planks);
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

  // ---------- the hatch: two heavy leaves over the stairwell, hinged at the sides, that stand open like cellar doors ----------
  {
    const S = STAIR, L2 = S.z1 - S.z0, W2 = (S.x1 - S.x0) / 2;
    for (const side of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(side < 0 ? S.x0 : S.x1, 0.06, (S.z0 + S.z1) / 2); scene.add(g);
      mesh(blockGeo(W2 - 0.02, 0.08, L2 - 0.04, 2, { ao: 0 }), M.green, -side * W2 / 2, 0, 0, g);
      for (const bz of [-L2 * 0.35, 0, L2 * 0.35]) mesh(blockGeo(W2 - 0.04, 0.11, 0.12, 1, { ao: 0 }), M.rust, -side * W2 / 2, 0.01, bz, g);
      mesh(blockGeo(0.14, 0.05, 0.14, 1, { ao: 0 }), M.dark, -side * (W2 - 0.15), 0.06, -L2 * 0.4, g);
      hatchLeaves.push({ g, side });
    }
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

  // the solid things, sorted into 6 m strips along the road so nothing has to look at all of them
  // (gates and the hatch come and go, so they're looked up fresh)
  const STRIP = 6, strips = new Map(), loose = [gateBox, innerBox, hatchBox]; 
  function sort() { strips.clear(); for (const b of boxes) if (!loose.includes(b)) for (let k = Math.floor((b.z0 - 1) / STRIP); k <= Math.floor((b.z1 + 1) / STRIP); k++) { if (!strips.has(k)) strips.set(k, []); strips.get(k).push(b); } }
  const NONE = [];
  function around(x, z) { const l = strips.get(Math.floor(z / STRIP)) || NONE; return z > -PASSAGE - 2 ? [...l, ...loose.filter((b) => boxes.includes(b))] : l; }
  function between(z0, z1) { if (z0 > z1) [z0, z1] = [z1, z0]; const s = new Set(); for (let k = Math.floor(z0 / STRIP); k <= Math.floor(z1 / STRIP); k++) for (const b of strips.get(k) || NONE) s.add(b); if (z1 > -PASSAGE - 2) for (const b of loose) if (boxes.includes(b)) s.add(b); return s; }
  const T = buildTown(K), F = buildWild(K), Z = buildFar(K);
  K.flush(); sort(); standStill(scene);

  const spots = {
    spawn: { x: 12.5, z: 10.5 }, shelter: { x: 12.5, z: 10.5 }, food: { x: 0, z: 11 }, shop: { x: -11, z: 10 }, buyStones: { x: -13.4, z: 5 }, buyBandage: { x: -13.4, z: 7 }, buyPack: { x: -8.7, z: 4.1 }, upGates: { x: -13.2, z: 18.6 }, upBackroom: { x: -10.75, z: 18.6 }, upStash: { x: -8.3, z: 18.6 },
    plaque: { x: 11, z: 17 }, stash: { x: (ROOM.x0 + ROOM.x1) / 2, z: ROOM.z1 - 0.45 }, gate: { x: 0, z: -PASSAGE }, outpost: OUTPOST, fallen: FALLEN, far: FAR,
  };
  const inPassage = (x, z) => Math.abs(x) < 1.0 && z > -PASSAGE - 0.15 && z <= 0.5;
  const isSafe = (x, z) => z > 0.5 || Math.hypot(x - OUTPOST.x, z - OUTPOST.z) < OUTPOST.r || Math.hypot(x - FAR.x, z - FAR.z) < FAR.r;
  // the Lullaby won't go under a gatehouse: for her, the passage counts as town
  const isSafeLullaby = (x, z) => isSafe(x, z) || inPassage(x, z);
  // y: the level you're standing at (0 on the ground; below it in the shelter). Only what's at your height stops you.
  const collide = (x, z, r, y = 0, also = null) => {
    for (const b of also ? [...around(x, z), ...also] : around(x, z)) {
      if (b.h <= y + 0.1 || (b.y0 || 0) >= y + 1.8) continue;
      const cx = Math.max(b.x0, Math.min(b.x1, x)), cz = Math.max(b.z0, Math.min(b.z1, z));
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-4) { x = cx + dx / d * r; z = cz + dz / d * r; }
        else { x += r; }
      }
    }
    return [Math.max(-60, Math.min(60, x)), Math.max(END + 1, Math.min(TOWN.z1 - 1, z))];
  };
  // route finding for the monsters: A* over a 0.5 m grid of the wild, solid boxes grown by the
  // monster's radius so a route never scrapes a wall. Returns waypoints [{x, z}, ...] or null.
  const G = 0.5, GX0 = -32, GZ0 = END + 0, GW = 128, GH = Math.ceil((TOWN.z1 - GZ0) / G);   // covers x -32..32, the whole road, and the town
  const buildGrid = (r, also) => {
    blocked = new Uint8Array(GW * GH);
    for (const b of also ? [...boxes, ...also] : boxes) {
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
  const gs = new Float32Array(GW * GH), from = new Int32Array(GW * GH), stamp = new Int32Array(GW * GH), closed = new Int32Array(GW * GH); let run = 0;
  const path = (ax, az, bx, bz, r = 0.5, also = null) => {
    if (Math.abs(az - bz) > 70) { bz = az + Math.sign(bz - az) * 60; bx = roadX(bz); }      // a long way: as far as the road goes for now, then again
    const key = also ? r + 'L' : r; blocked = grids.get(key); if (!blocked) { buildGrid(r, also); grids.set(key, blocked); }
    const s = nearestFree(...cell(ax, az)), g = nearestFree(...cell(bx, bz));
    if (!s || !g) return null;
    run++;
    const heap = [], push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r2 = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top[1]; };
    const sk = s[1] * GW + s[0], gk = g[1] * GW + g[0];
    const h = (k) => { const dx = Math.abs((k % GW) - g[0]), dz = Math.abs(((k / GW) | 0) - g[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    gs[sk] = 0; stamp[sk] = run; from[sk] = -1; push(sk, h(sk));
    let found = false, steps = 0;
    while (heap.length && steps++ < 30000) {
      const k = pop(); if (closed[k] === run) continue; closed[k] = run;
      if (k === gk) { found = true; break; }
      const i = k % GW, j = (k / GW) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue;
        const n = b * GW + a; if (blocked[n] || closed[n] === run) continue;
        if (di && dj && (blocked[j * GW + a] || blocked[b * GW + i])) continue;   // no cutting corners
        const ng = gs[k] + (di && dj ? 1.414 : 1);
        if (stamp[n] !== run || ng < gs[n]) { stamp[n] = run; gs[n] = ng; from[n] = k; push(n, ng + h(n)); }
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
    for (const b of between(az, bz)) {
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
  T.setPath((ax, az, bx, bz) => path(ax, az, bx, bz, 0.35));
  const tight = Z.tight, lull = { collide: (x, z, r, y) => collide(x, z, r, y, z < WORKS.z1 && z > WORKS.z0 ? tight : null), path: (a, b, c, d, r) => path(a, b, c, d, r, tight) };
  return { stores: [...F.stores, ...Z.stores, ...T.stores], wet, stray: strayOf, fires: [[FAR.x - 1.8, FAR.z - 1.2], ...(F.fires || [])], tight, lull, loot: Z.loot, haunts: Z.haunts, works: WORKS, far: FAR, near: { x0: -30, x1: 30, z0: -BLOCKS * BLOCK, z1: -0.9 }, isSafe, isSafeLullaby, fighters: T.fighters, setFighters: T.setFighters, refuge: T.refuge, inPassage, collide, floorAt, canSee, path, boxes, spots, groundY, town: TOWN, update: (dt, t, at) => { T.update(dt, t, at); F.update(dt, t, at); Z.update(dt, t, at); K.cull(at.z); }, indoors: (x, y, z) => Math.max(T.indoors(x, y, z), Z.indoors(x, z)), fogAt: (x, z) => Math.max(F.fogAt(x, z), Z.fogAt(x, z)), setFood: T.setFood, setRaid: T.setRaid, bell: T.bell, setPlaque: T.setPlaque, setStash: T.setStash, setGate, setInner, spinWinch, PASSAGE, setStock: (k) => stockCrates.forEach((m, i) => { m.visible = i < k; }), setHatch, breakGate, mendGates, onStairs,
    gateShut: () => boxes.includes(gateBox), innerShut: () => boxes.includes(innerBox), hatchShut: () => hatchShut, broken,
    hatch: { top: { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.z0 - 0.4 }, below: { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.z0 + 2.6 }, inside: { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.z0 + 2.0 } },
    winches: { inside: { x: 0.55, z: -PASSAGE + 0.75 }, outside: { x: 1.6, z: -PASSAGE - 1.35 }, townIn: { x: 0.55, z: -0.9 }, townOut: { x: 1.6, z: 0.95 } }, door: { x: 0, z: -0.1 }, blockAt, bounds: { x0: -30, x1: 30, z0: END + 4, z1: -0.9 } };   // z1: right up to the wall
}
