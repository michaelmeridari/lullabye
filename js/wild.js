// The road out, the first biome: birch and fir, fields gone over, power lines with nothing in them, what was left
// where it stopped. 7 blocks from the gate to the old checkpoint. By block:
//   1-2 the outskirts, a bus in the trees; 2 a burnt-out farmhouse; 3 a field, a pylon line, a car; 4-5 the railway,
//   where the fog lies; 5-6 the edge of the works; 7 the checkpoint (the outpost).
import * as THREE from 'three';
import { TEX, mat, card, blockGeo, loft, cross, paint, mottled, noiseTile, rng } from './art.js';
import { createSurvivor } from './people.js';
import { buildStore } from './stores.js';

export function buildWild(K) {
  const { M, at, block, rod, put, pic, solid, shadow, lamp, drum, bags, hedgehog, crateBox, many, room, sign, lit, scene, air, roadX, groundY, railZ, OUTPOST: O, FALLEN: X0, BLOCK, BLOCKS, PASSAGE: P } = K;
  const PI = Math.PI, r = rng(91), N = noiseTile(41), no = { ao: 0 }, clamp = (x) => Math.max(0, Math.min(1, x)), moving = [], keep = [], stores = [];
  const store = (kind, x, z, ry = 0, y = groundY(x, z), tint) => { stores.push(buildStore(K, kind, x, z, ry, y, tint)); };
  const claim = (x0, x1, z0, z1) => keep.push([x0, x1, z0, z1]);                      // nothing grows or lies here
  const free = (x, z, m = 0) => !keep.some(([a, b, c, d]) => x > a - m && x < b + m && z > c - m && z < d + m);
  // something long and turned: a row of square solids along it
  const solidAlong = (x, z, w, len, ry, h) => { const n = Math.max(1, Math.ceil(len / w)); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n * len - len / 2, a = x + Math.sin(ry) * k, b = z + Math.cos(ry) * k, q = w * 0.55; solid(a - q, a + q, b - q, b + q, h); } };

  // ---------- the ground, the road, standing water ----------
  {
    const E = 0.8; for (let c = 0; c < 5; c++) {
      const g = new THREE.PlaneGeometry(240, 100, 120, 60); g.rotateX(-PI / 2); g.translate(0, 0, -50 - c * 100);
      const p = g.attributes.position, uv = g.attributes.uv, nn = g.attributes.normal, col = [], v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = groundY(x, z); p.setY(i, y - 0.01); uv.setXY(i, x / 5, z / 5); v.set((groundY(x - E, z) - groundY(x + E, z)) / (2 * E), 1, (groundY(x, z - E) - groundY(x, z + E)) / (2 * E)).normalize(); nn.setXYZ(i, v.x, v.y, v.z); const k = 0.62 + N.fbm(x / 40 + 3, z / 40 + 3, 5) * 0.75 + Math.max(-0.35, y) * 0.3, w = N.fbm(x / 90 + 9, z / 90 + 9, 4), D = z < -125 ? Math.min(1, (-125 - z) / 20) * 0.14 : 0; col.push(k * (0.94 + w * 0.14 - D), k * (1 - D * 0.7), k * (1.02 - w * 0.2 - D)); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(g, M.ground); scene.add(m); K.far.push([m, -100 - c * 100, -c * 100]);
    }
    for (const [x, z, w, d] of [[-73, 50, 94, 101], [73, 50, 94, 101], [0, 73, 53, 54]]) { const q = new THREE.PlaneGeometry(w, d), u = q.attributes.uv; q.rotateX(-PI / 2); for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * w / 5, u.getY(i) * d / 5); put(q, M.ground, x, -0.03, z, { tint: 0xf0f0e8 }); }
    const pos = [], u2 = [], idx = []; let n = 0, base = 0; for (let z = -P - 0.9; z > K.END; z -= 1) { if (K.GAPS.some(([a, b]) => z > a && z < b)) { n = 0; base = pos.length / 3; continue; } const x = roadX(z), s = (roadX(z - 0.5) - roadX(z + 0.5)), l = Math.hypot(s, 1), nx = 1 / l, nz = s / l; for (const e of [-1, 1]) { pos.push(x + e * 2.7 * nx, 0.02, z + e * 2.7 * nz); u2.push(e < 0 ? 0 : 1, -z / 12); } const b = base + n * 2; if (n) idx.push(b - 2, b - 1, b + 1, b - 2, b + 1, b); n++; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); rg.setIndex(idx); rg.computeVertexNormals(); scene.add(new THREE.Mesh(rg, mat({ map: TEX.road(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    for (const [dx, z, a, b] of [[-1.2, -16, 0.7, 0.5], [1.4, -24, 0.5, 1.4], [-1.2, -39, 0.5, 1.6], [0.8, -52, 1.0, 0.7], [-0.9, -61, 0.6, 1.3], [1.1, -77, 0.6, 1.0], [-1.0, -92, 0.9, 0.7]]) { const s = new THREE.Shape(); for (let i = 0; i <= 12; i++) { const t = i / 12 * 6.283, q = 0.75 + N.at(8, i % 12 / 12, Math.abs(dx) / 3) * 0.5; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * a * q, Math.sin(t) * b * q); } const w = new THREE.ShapeGeometry(s); w.rotateX(-PI / 2); put(w, air.water, roadX(z) + dx, 0.05, z); }
  }
  // the ground in front of the gate is kept clear: hedgehogs cut from rail, sandbags, drums, stakes
  for (const [x, z, a] of [[-6.4, -14.2, 0.3], [6.8, -13.4, 1.1], [9.4, -15.2, 0.6], [-9.6, -16.2, 2]]) hedgehog(x, z, a); bags(-3.3, -11.75, 2.2, 4); bags(3.4, -11.7, 1.5, 3); drum(5.6, -11.7); drum(6.2, -12.1); drum(-6.8, -11.6, { lie: 0.6 });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) rod(s * (12 + i * 1.5), 0.55, -13.4 - (i % 2) * 0.5, 0.05, 1.7, M.bark, { rot: [-0.75, 0, ((i * 7) % 5 - 2) * 0.05] });
  claim(-12, 12, -19, 0);

  // ---------- kilometre posts: a number each ----------
  for (let b = 1; b <= BLOCKS; b++) { const z = -b * BLOCK + 5, x = roadX(z) + 3.1; if (b === 1) continue; block(x, 0, z, 0.24, 1.05, 0.24, M.white, { tile: 2 }); block(x, 0.82, z, 0.26, 0.12, 0.26, M.dark, no); const n = paint(32, 32, mottled(0xb8b4a4, { seed: b, amt: 0.2 }), (g) => { g.fillStyle = '#22201c'; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.fillText(String(b), 16, 25); }, { card: true }); pic(n, x, 1.25, z + 0.02, 0.42, 0.42, 0); block(x, 1.05, z, 0.42, 0.42, 0.03, M.steel, no); }

  // ---------- 2: the bus, off the road and among the birches ----------
  {
    const x = 14.5, z = -26, ry = 0.62, y = groundY(x, z), A = at(x, y - 0.1, z, ry, 0.04, -0.06), side = lit(TEX.bus()), end = M.rust; claim(10.5, 18.5, -31, -21); solidAlong(x, z, 2.5, 9.2, ry, 2.9);
    for (const s of [-1, 1]) put(new THREE.PlaneGeometry(9.2, 2.35), side, s * 1.25, 1.75, 0, { at: A, rot: [0, s * PI / 2, 0] }); block(0, 0.58, 0, 2.46, 2.33, 9.16, end, { at: A, ao: 0 }); block(0, 2.9, 0, 2.2, 0.22, 8.8, M.rust, { ao: 0, at: A }); block(0, 0.3, 0, 2.2, 0.3, 8.4, M.dark, { at: A });
    for (const [a, b] of [[-1.12, 3], [1.12, 3], [-1.12, -2.8], [1.12, -2.8]]) rod(a, 0.42, b, 0.46, 0.3, M.dark, { rot: [0, 0, PI / 2], at: A, sides: 9 }); for (const s of [-1, 1]) for (const e of [-1, 1]) rod(s * 0.85, 1.05, e * 4.6, 0.13, 0.06, M.concrete, { rot: [PI / 2, 0, 0], at: A }); for (const e of [-1, 1]) block(0, 1.7, e * 4.59, 2.0, 0.95, 0.03, M.dark, { at: A, ao: 0 });
    shadow(x, z, 5, 11, ry, y + 0.05); store('suitcase', 11.3, -22.4, -0.9); store('suitcase', 12.5, -21.6, 0.4); store('rucksack', 17.9, -30.6, 0.9);
  }
  // ---------- 2-3: the farmhouse: walls to shoulder height, the stove still standing in the middle of it ----------
  {
    const o = { tile: 3, solid: true }, X = roadX(-34) - 4.5; claim(-7.6, 3.4, -42, -33);
    block(X, 0, -34, 5, 2.2, 0.6, M.brick, o); block(-5.9, 0, -34, 2.6, 2.7, 0.5, M.brick, o); block(-7, 0, -37.6, 0.5, 2.6, 7.2, M.brick, o); block(-5.4, 0, -41, 3.2, 2.5, 0.5, M.brick, o); block(-0.4, 0, -41, 3.4, 1.5, 0.5, M.brick, o); block(1.3, 0, -39.4, 0.5, 2.1, 3.0, M.brick, o);
    for (const [x, z, w, y, d] of [[X - 1.6, -34, 1.2, 2.2, 0.55], [X + 1.4, -34, 0.7, 2.2, 0.5], [-7, -39.6, 0.45, 2.6, 1.8], [-6.4, -41, 1.0, 2.5, 0.45], [1.3, -40.2, 0.45, 2.1, 0.8]]) block(x, y, z, w, 0.35, d, M.brick, { ao: 0, tile: 3 });
    block(-4.6, 0, -38.6, 1.7, 1.5, 1.5, M.pale, { solid: true, tile: 2 }); block(-4.6, 1.5, -38.9, 0.8, 3.4, 0.8, M.brick, { ao: 0, tile: 2 }); block(-4.6, 0.35, -37.83, 0.5, 0.45, 0.05, M.dark, no);
    for (const [x, y, z, l, q] of [[-2.8, 1.1, -37.6, 5.6, [0.35, 0.5, 0.42]], [-0.8, 0.7, -38.8, 4.6, [-0.2, 1.1, 0.3]], [-5.8, 1.6, -36.2, 4.4, [0.5, 0.1, 0.5]]]) block(x, y, z, l, 0.18, 0.18, M.dark, { ao: 0, rot: q }); block(-1.6, 0.02, -36.8, 1.7, 0.45, 0.7, M.rust, { rot: [0.06, 0.4, 0], tile: 1 });       // a bedstead under the beams
    store('pantry', -6.55, -36.2, PI / 2, 0); store('fridge', -1.3, -40.42, 0, 0); store('drawers', 0.72, -39.3, -PI / 2, 0);
    for (let i = 0; i < 26; i++) block(-6.4 + r() * 7.4, 0, -40.4 + r() * 6, 0.24, 0.09, 0.13, M.brick, { ao: 0, tile: 1, rot: [0, r() * 3, 0] }); put(new THREE.PlaneGeometry(8.2, 6.8).rotateX(-PI / 2), air.blobM, -2.9, 0.035, -37.5, { order: 1 });
    for (let i = 0; i < 9; i++) { const x = -8.6 - i * 1.6; rod(x, 0.55 + groundY(x, -33.4), -33.4, 0.045, 1.2, M.planks, { rot: [((i * 5) % 7 - 3) * 0.05, 0, ((i * 3) % 7 - 3) * 0.06] }); }
    rod(4.0 - 6.9 - 7.6, 0.9, -37, 0.5, 1.5, M.concrete, { sides: 9 }); solid(-11.0, -10.0, -37.5, -36.5, 1.6);                                                                             // the well
  }
  // ---------- 3: the open field to the left, a combine that ran out of fuel, hay gone black ----------
  {
    claim(-60, -9, -61, -43); const x = -21, z = -52, y = groundY(x, z), A = at(x, y, z, 0.9); solidAlong(x, z, 3, 7, 0.9, 3);
    block(0, 1.1, -0.6, 2.6, 1.9, 5.0, M.red, { at: A, ao: 0.4, tile: 3 }); block(0, 2.0, 2.4, 1.9, 1.5, 1.4, M.dark, { at: A, ao: 0 }); block(0, 3.5, 2.4, 2.1, 0.12, 1.7, M.red, { at: A, ao: 0 }); block(0, 0.5, 3.6, 4.6, 0.7, 0.9, M.rust, { at: A, ao: 0 }); for (let i = 0; i < 5; i++) rod(0, 1.25 + Math.sin(i * 1.257) * 0.42, 4.2 + Math.cos(i * 1.257) * 0.42, 0.03, 4.4, M.rust, { at: A, rot: [0, 0, PI / 2] }); rod(1.0, 3.6, -1.6, 0.13, 3.0, M.rust, { at: A, rot: [0.5, 0, -0.9] });
    for (const s of [-1, 1]) { rod(s * 1.5, 0.8, 1.5, 0.82, 0.55, M.dark, { at: A, rot: [0, 0, PI / 2], sides: 10 }); rod(s * 1.2, 0.45, -2.5, 0.45, 0.35, M.dark, { at: A, rot: [0, 0, PI / 2], sides: 9 }); } shadow(x, z, 6, 9, 0.9, y + 0.05);
    store('toolbox', -17.6, -50.2, 1.2);
    for (const [a, b] of [[-14, -48], [-17.5, -57], [-30, -46.5], [-13, -58.6]]) { const h = groundY(a, b); rod(a, h + 0.6, b, 0.62, 1.2, M.sack, { rot: [PI / 2, 0, a], sides: 10, tint: 0x8a7448 }); solid(a - 0.65, a + 0.65, b - 0.65, b + 0.65, 1.2); shadow(a, b, 2.4, 2.4, 0, h + 0.05); }
  }
  // the pylons cross here, high over everything. Nothing in the wires; one of them has come down.
  {
    const wire = new THREE.LineBasicMaterial({ color: 0x171614 }), tops = []; for (const [x, z] of [[-62, -40], [-17, -45.5], [25, -51], [72, -57]]) { const y = groundY(x, z), A = at(x, y, z, 0.13), H = 21; claim(x - 2.5, x + 2.5, z - 2.5, z + 2.5);
      for (const a of [-1, 1]) for (const b of [-1, 1]) { rod(a * 1.05, H / 2, b * 1.05, 0.1, H + 0.2, M.steel, { at: A, rot: [-b * 0.082, 0, a * 0.082] }); solid(x + a * 1.95 - 0.15, x + a * 1.95 + 0.15, z + b * 1.95 - 0.15, z + b * 1.95 + 0.15, 4); }
      for (let i = 0; i < 6; i++) { const w = 1.9 - i * 0.28, yy = 1 + i * 3; for (const s of [-1, 1]) for (const d of [-1, 1]) { const l = Math.hypot(w * 1.9, 3); rod(0, yy + 1.5, s * w, 0.05, l, M.steel, { at: A, rot: [0, 0, d * Math.atan2(w * 1.9, 3)], sides: 4 }); rod(s * w, yy + 1.5, 0, 0.05, l, M.steel, { at: A, rot: [d * Math.atan2(w * 1.9, 3), 0, 0], sides: 4 }); } }
      for (const [yy, l] of [[15.5, 9], [18.8, 6.4]]) block(0, yy, 0, 0.3, 0.3, l, M.steel, { at: A, ao: 0 }); const v = (a, b) => new THREE.Vector3(0, a, b).applyMatrix4(A); tops.push([v(14.6, -4.3), v(14.6, 4.3), v(18, -3), v(18, 3)]); for (const [a, b] of [[14.9, -4.3], [14.9, 4.3], [18.2, -3], [18.2, 3]]) rod(0, a, b, 0.09, 0.9, M.concrete, { at: A }); }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) { if (i === 1 && k === 0) continue; const a = tops[i][k], b = tops[i + 1][k], pts = []; for (let q = 0; q <= 16; q++) { const t = q / 16; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -Math.sin(t * PI) * 2.6, 0))); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire)); }
    const a = tops[1][0], pts = []; for (let k = 0; k <= 14; k++) { const t = k / 14, x = a.x + t * 13; pts.push(new THREE.Vector3(x, Math.max(groundY(x, a.z - t * 3) + 0.05, a.y * Math.pow(1 - t, 2.2)), a.z - t * 3)); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
  }
  // a small square saloon, doors gone, left where it stopped; another nose-down in the ditch further on
  const car = (x, z, ry, tint, tilt = 0) => {
    const y = groundY(x, z), A = at(x, y, z, ry, tilt, 0.04), pm = lit(TEX.rust(21), { color: tint }); solidAlong(x, z, 1.7, 4, ry, 1.2); claim(x - 2.3, x + 2.3, z - 2.6, z + 2.6);
    put(loft([[-2, 0.7, 0.16], [-1.9, 0.78, 0.27], [1.85, 0.78, 0.27], [2, 0.7, 0.18]], { sides: 8, box: 0.4, shade: 0 }), pm, 0, 0.5, 0, { at: A, rot: [PI / 2, 0, 0] }); put(loft([[0, 0.72, 1.12], [0.52, 0.58, 0.72], [0.56, 0.5, 0.65]], { sides: 8, box: 0.35 }), lit(paint(64, 32, (u, v) => v > 0.12 && v < 0.85 && (u * 8 % 1) > 0.12 ? [16, 18, 18] : [96, 84, 70])), 0, 0.73, 0.15, { at: A });
    for (const [a, b] of [[-0.7, 1.25], [0.7, 1.25], [-0.7, -1.2]]) rod(a, 0.29, b, 0.29, 0.18, M.dark, { at: A, rot: [0, 0, PI / 2], sides: 9 }); { const v = new THREE.Vector3(0, 0.76, -1.5).applyMatrix4(A); store('boot', v.x, v.z, ry + PI, v.y, pm); } block(0.72, 0, -1.9, 0.5, 0.04, 0.9, pm, { at: A, ao: 0, rot: [0, 0.5, 0.1] }); shadow(x, z, 2.8, 5.2, ry, y + 0.05);
  };
  car(roadX(-46) + 3.6, -46, -0.35, 0xb8c0b8); car(roadX(-86) - 4.4, -86.5, 0.5, 0xc09880, 0.12); car(roadX(-103.5) + 3.8, -101.5, 2.7, 0x98a0b0);

  // ---------- 4-5: the railway: rails across the road, wagons left where the line stopped ----------
  {
    const z = railZ, X = roadX(z); claim(-62, 62, z - 3, z + 3); block(0, 0, z, 124, 0.1, 3.4, M.concrete, { ao: 0, tile: 1.6, tint: 0x8a8274 });
    for (let x = -60; x < 60; x += 0.72) if (Math.abs(x - X) > 3) block(x, 0.06, z, 0.26, 0.12, 2.5, M.planks, { ao: 0, tile: 2, rot: [0, ((x * 13 | 0) % 5) * 0.01, 0] }); for (const s of [-1, 1]) { block(0, 0.12, z + s * 0.76, 124, 0.13, 0.08, M.rust, { ao: 0, tile: 3 }); } for (const s of [-1, 0, 1]) block(X, 0.02, z + s * 1.5, 5.6, 0.16, s ? 1.25 : 1.3, M.planks, { ao: 0, tile: 2 });
    const wagon = (x, m, open) => { solid(x - 6, x + 6, z - 1.45, z + 1.45, 3.6); const A = at(x, 0, z, PI / 2); block(0, 1.05, 0, 2.7, 0.18, 12, M.dark, { at: A, ao: 0 }); if (open) { block(0, 1.2, 0, 2.6, 0.12, 11.8, M.planks, { at: A, ao: 0 }); for (const s of [-1, 1]) block(s * 1.32, 1.2, 0, 0.08, 1.3, 11.8, m, { at: A, ao: 0 }); for (const e of [-1, 1]) block(0, 1.2, e * 5.9, 2.7, 1.3, 0.08, m, { at: A, ao: 0 }); for (let i = 0; i < 4; i++) rod((i % 2 - 0.5) * 0.9, 1.75 + (i >> 1) * 0.4, 0, 0.34, 10.5, M.bark, { at: A, rot: [PI / 2, 0, 0], sides: 8 }); }
      else { block(0, 1.2, 0, 2.7, 2.35, 11.8, m, { at: A, ao: 0, tile: 4 }); block(0, 3.52, 0, 2.85, 0.14, 12, M.dark, { at: A, ao: 0 }); for (const s of [-1, 1]) { block(s * 1.38, 1.3, 0.35, 0.06, 2.1, 2.2, M.planks, { at: A, ao: 0 }); block(s * 1.37, 1.3, -1.7, 0.04, 2.1, 1.6, M.dark, { at: A, ao: 0 }); } for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1) for (const s of [-1, 1]) block(s * 1.37, 1.2, i * 1.05, 0.07, 2.35, 0.09, M.rust, { at: A, ao: 0 }); }
      for (const e of [-1, 1]) { for (const q of [-0.9, 0.9]) for (const s of [-1, 1]) rod(s * 0.78, 0.6, e * 4 + q, 0.46, 0.12, M.rust, { at: A, rot: [0, 0, PI / 2], sides: 10 }); block(0, 0.55, e * 4, 2.0, 0.4, 2.4, M.dark, { at: A, ao: 0 }); for (const s of [-1, 1]) rod(s * 0.85, 1.1, e * 6.25, 0.16, 0.45, M.rust, { at: A, rot: [PI / 2, 0, 0] }); } put(new THREE.PlaneGeometry(14, 5).rotateX(-PI / 2), air.blobM, x, 0.13, z, { order: 1 }); };
    wagon(9, M.red); wagon(22, M.sheet, true); wagon(35, M.blue); wagon(-25, M.shed); wagon(-38, M.red);
    // the crossing: a barrier snapped off, one still up; a signal that stopped at stop; the keeper's hut
    for (const [s, q] of [[-1, 1.2], [1, 0]]) { const x = X + s * 3.4, zz = z + s * 3.6; block(x, 0, zz, 0.35, 1.1, 0.35, M.white, { tile: 2, solid: true }); if (q) rod(x + 0.8, 3.0, zz, 0.05, 4.4, M.hazard, { rot: [0, 0, -0.38] }); else { rod(x - 0.5, 1.0, zz, 0.05, 1.0, M.hazard, { rot: [0, 0, 1.4] }); rod(X - 0.4, 0.12, zz + 1.2, 0.05, 2.6, M.hazard, { rot: [0, 0.5, PI / 2] }); } }
    { const x = X - 8.5, zz = z + 3.4; rod(x, 2.7, zz, 0.07, 5.4, M.steel); block(x, 4.2, zz + 0.12, 0.42, 1.15, 0.14, M.dark, no); for (const [y, c] of [[5.05, 0x3a1410], [4.6, 0x14301c]]) { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8), new THREE.MeshBasicMaterial({ color: c })); g.rotation.x = PI / 2; g.position.set(x, y, zz + 0.21); scene.add(g); } solid(x - 0.1, x + 0.1, zz - 0.1, zz + 0.1, 5); }
    const hx = X + 8.5; claim(hx - 2.2, hx + 2.6, z + 4.4, z + 9.2); room({ x0: hx - 1.8, x1: hx + 1.8, z0: z + 5, z1: z + 8.6, h: 2.7, out: M.brick, within: M.oilBlue, floor: M.lino, roof: M.sheet, tile: 3, doors: [{ side: 'x0', a: z + 6, b: z + 7.6 }], windows: [{ side: 'z0', at: hx + 0.3, w: 1.2, h: 1.0, dead: 1 }] });
    store('locker', hx + 1.4, z + 5.75, -PI / 2, 0); store('medbox', hx - 0.4, z + 8.34, PI, 0); store('crate', X + 7.0, z - 3.2, 0.3);
    block(hx + 1.2, 0, z + 7.9, 0.8, 0.75, 0.9, M.planks, { tile: 1, solid: true }); block(hx + 1.2, 0.75, z + 8.0, 0.3, 0.18, 0.2, M.dark, no); { const c = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(hx + 1.1, 0.9, z + 8), new THREE.Vector3(hx + 0.75, 0.5, z + 7.7), new THREE.Vector3(hx + 0.75, 0.3, z + 7.7)]); scene.add(new THREE.Line(c, new THREE.LineBasicMaterial({ color: 0x151310 }))); }                // a telephone off the hook
  }

  // ---------- 5-6: the edge of the works: the fence, a yard of narrow ways between containers, the hall and its chimney ----------
  {
    const X = 7.5; claim(5.5, 34, -97.5, -74);
    for (let i = 0; i < 6; i++) { const z = -76.5 - i * 3.98; if (i === 2) { for (const s of [-1, 1]) block(X, 0, z + s * 1.95, 0.5, 3.3, 0.4, M.hazard, { tile: 1.6 }); block(X - 1.0, 0, z - 1.2, 0.12, 2.6, 2.9, M.sheet, { tile: 3, rot: [0, 0.7, 0.06] }); solid(X - 1.6, X - 0.2, z - 1.95, z - 0.9, 2.6); continue; } block(X, 0, z, 0.3, 3.2, 3.94, M.fence, { fit: true, rot: [0, 0, ((i * 7) % 5 - 2) * 0.008] }); solid(X - 0.25, X + 0.25, z - 2, z + 2, 3.2); }
    for (let i = 0; i < 6; i++) for (const z of [-74.5, -97.4]) { const x = X + 2 + i * 4; if (z < -90 && i === 3) continue; block(x, 0, z, 3.94, 3.2, 0.3, M.fence, { fit: true }); solid(x - 2, x + 2, z - 0.25, z + 0.25, 3.2); }
    block(19.5, 0.0, -86, 24, 0.03, 22.6, M.slabs, no);
    // containers, two high in places: the ways between them are a metre and a half
    const cont = (x, z, along, m, y = 0) => { const w = along ? 2.4 : 6, d = along ? 6 : 2.4; block(x, y, z, w, 2.5, d, m, { tile: 2.5, ao: y ? 0 : 1 }); for (const a of [-1, 1]) for (const b of [-1, 1]) block(x + a * (w / 2 - 0.05), y, z + b * (d / 2 - 0.05), 0.14, 2.52, 0.14, M.dark, no); if (!y) { solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 2.5); } };
    cont(11.2, -79, 1, M.blue); cont(15.2, -79, 1, M.red); cont(15.2, -79, 1, M.sheet, 2.52); cont(11.2, -91.6, 1, M.shed); cont(15.2, -91.6, 1, M.blue); cont(11.2, -91.6, 1, M.red, 2.52); cont(16.0, -85.3, 0, M.green);
    // the hall: shut. Its doors are chained from the outside.
    block(27, 0, -86, 14, 3.2, 21, M.brick, { tile: 3, solid: true }); block(27, 3.2, -86, 14.2, 4.8, 21.2, M.shed, { ao: 0 }); for (let i = 0; i < 5; i++) block(27, 8.3, -94.2 + i * 4.2, 14.4, 0.16, 3.4, M.shed, { ao: 0, rot: [0.42, 0, 0] }); for (let i = 0; i < 4; i++) block(19.86, 4.3, -93.4 + i * 5, 0.06, 1.9, 3.4, M.dark, no); block(19.9, 0, -85.6, 0.14, 3.0, 3.6, M.rust, { tile: 2 }); block(19.8, 1.2, -85.6, 0.08, 0.1, 1.5, M.steel, { ao: 0, rot: [0.3, 0, 0] });
    put(loft([[0, 1.5, 1.5], [26, 0.95, 0.95], [26.8, 1.1, 1.1]], { sides: 10, box: 1, shade: 0.3 }), M.brick, 24, 0, -103); solid(22.4, 25.6, -104.6, -101.4, 10); rod(13.5, 5.6, -74.8, 0.24, 13, M.rust, { rot: [0, 0, PI / 2] }); for (const x of [8.5, 13.5, 19]) rod(x, 2.8, -74.8, 0.09, 5.6, M.rust); store('rack', 19.55, -80.6, -PI / 2, 0); store('rack', 19.55, -90.4, -PI / 2, 0); store('locker', 8.1, -89.2, PI / 2, 0); store('medbox', 19.86, -83.2, -PI / 2, 0); store('toolbox', 13.3, -84.0, 0.5, 0); drum(9, -76.2); drum(9.6, -76.6); drum(18.6, -76); drum(9, -96.4); for (let i = 0; i < 3; i++) block(17.8, i * 0.15, -96.2, 1.2, 0.12, 1.0, M.planks, { tile: 1, ao: 0.5 });
  }

  // ---------- 7: the checkpoint, the far end ----------
  {
    claim(O.x - 11, O.x + 11, O.z - 11, O.z + 10);
    for (let i = 1; i < 10; i++) { const a = i / 10 * PI * 2, x = O.x + Math.sin(a) * O.r, z = O.z + Math.cos(a) * O.r; solid(x - 1.75, x + 1.75, z - 0.3, z + 0.3, 1.6); block(x, 0, z, 3.4, 0.95, 0.5, M.concrete, { tile: 3 }); block(x, 0.95, z, 3.4, 0.1, 0.36, M.hazard, { ao: 0, tile: 1.2 }); bags(x, z, 3.3, 3, 0, 1.04); }
    const wx = O.x - 4.2, wz = O.z - 2.2; for (const a of [-1, 1]) for (const b of [-1, 1]) { rod(wx + a * 1.0, 2.6, wz + b * 1.0, 0.08, 5.3, M.planks, { rot: [-b * 0.06, 0, a * 0.06] }); solid(wx + a * 1.15 - 0.1, wx + a * 1.15 + 0.1, wz + b * 1.15 - 0.1, wz + b * 1.15 + 0.1, 3); } for (const s of [-1, 1]) { block(wx, 1.6, wz + s * 1.1, 2.9, 0.1, 0.06, M.planks, { ao: 0, rot: [0, 0, s * 0.8] }); } block(wx, 5.1, wz, 2.7, 0.12, 2.7, M.planks, no); for (const [dx, dz, w, d] of [[0, 1.25, 2.6, 0.08], [0, -1.25, 2.6, 0.08], [1.25, 0, 0.08, 2.6], [-1.25, 0, 0.08, 2.6]]) block(wx + dx, 5.2, wz + dz, w, 0.85, d, M.planks, no); for (const a of [-1, 1]) for (const b of [-1, 1]) rod(wx + a * 1.2, 6.2, wz + b * 1.2, 0.05, 2.0, M.planks); block(wx, 7.15, wz, 3.2, 0.1, 3.2, M.sheet, { ao: 0, rot: [0.08, 0, 0] }); for (let i = 1; i < 15; i++) rod(wx + 1.28, i * 0.34, wz, 0.02, 0.45, M.planks, { rot: [PI / 2, 0, 0] }); for (const s of [-1, 1]) rod(wx + 1.28, 2.55, wz + s * 0.23, 0.03, 5.1, M.planks);
    // a brazier, cots under canvas, water, a barrier lifted
    const f = air.lamp({ x: O.x + 1.2, y: 1.2, z: O.z - 0.4, c: 0xff8a3a, i: 1.4, d: 13, flick: 1 }); drum(O.x + 1.2, O.z - 0.4, { m: M.rust }); { const m = new THREE.MeshBasicMaterial({ map: paint(32, 48, (u, v) => { const k = Math.max(0, 1 - Math.abs(u - 0.5) * (2.2 + (1 - v) * 2.6)); return [255, 120 + 110 * v * k, 40 * v, Math.min(1, k * 2.2 * v) * 255]; }, null, { card: true }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }), q = [0, 1].map((i) => { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.85), m); c.position.set(O.x + 1.2, 1.2, O.z - 0.4); c.rotation.y = i * PI / 2; scene.add(c); return c; }); moving.push((dt, t) => q.forEach((c, i) => c.scale.set(0.9 + Math.sin(t * 11 + i) * 0.12, 0.85 + Math.sin(t * 7.3 + i * 2) * 0.2, 1))); }
    block(O.x + 3.6, 2.15, O.z + 2.0, 3.6, 0.05, 3.6, M.cloth, { ao: 0, rot: [0.12, 0, 0.05], tint: 0x8a9070, tile: 3 }); for (const a of [-1, 1]) for (const b of [-1, 1]) rod(O.x + 3.6 + a * 1.7, 1.05, O.z + 2 + b * 1.7, 0.035, 2.1, M.planks); for (const s of [-1, 1]) { block(O.x + 3.6 + s * 0.85, 0.3, O.z + 2.2, 0.8, 0.07, 1.9, M.cloth, { ao: 0, tint: s > 0 ? 0xa8a090 : 0x8a8870 }); for (const e of [-1, 1]) block(O.x + 3.6 + s * 0.85, 0, O.z + 2.2 + e * 0.8, 0.8, 0.3, 0.05, M.planks); } store('crate', O.x - 1.6, O.z - 4.2, 0.2, 0); store('crate', O.x - 0.2, O.z - 4.7, -0.15, 0); store('rucksack', O.x + 5.0, O.z + 0.6, -0.8, 0); store('medbox', O.x - 3.1, O.z - 1.0, 0, 0); lamp(O.x + 3.6, 2.0, O.z + 2.6, { i: 0.6, d: 6, when: 'night', bare: true });
    rod(O.x - 2.6, 3.0, O.z + 7.6, 0.06, 5.4, M.hazard, { rot: [0, 0, 0.25] }); block(O.x - 3.2, 0, O.z + 7.6, 0.4, 1.0, 0.4, M.white, { tile: 2 }); pic(sign('shelter'), O.x + 3.4, 2.1, O.z + 7.3, 0.8, 0.8, 0); rod(O.x + 3.4, 1.2, O.z + 7.25, 0.04, 2.4, M.rust);
    // whoever holds the place
    const who = createSurvivor(scene, 'hood', { coat: 0xb8b098, scarf: 0x9a5a48 }), wa = Math.atan2(1.2 - 0.2, -0.4 + 1.1); moving.push((dt, t) => who.update(dt, t, { x: O.x + 0.4, y: 0, z: O.z - 1.0, face: wa, speed: 0, pose: 'warm' }));
  }

  // ---------- the other checkpoint, off the road to the west. It held for a while. ----------
  {
    const { x: FX, z: FZ, r: FR } = X0, q = rng(57); claim(FX - 11, FX + 10, FZ - 10.5, FZ + 10.5);
    // the ring, breached on two sides; what's left of it shoved about
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + 0.31, x = FX + Math.sin(a) * FR, z = FZ + Math.cos(a) * FR; if (i === 2 || i === 3 || i === 7) { if (i !== 2) block(x + 0.6, 0.0, z - 0.7, 3.2, 0.9, 0.5, M.concrete, { tile: 3, rot: [1.35, 0.5 + i, 0] }); continue; } solid(x - 1.75, x + 1.75, z - 0.3, z + 0.3, i % 3 ? 1.6 : 1.0); block(x, 0, z, 3.4, 0.95, 0.5, M.concrete, { tile: 3 }); block(x, 0.95, z, 3.4, 0.1, 0.36, M.hazard, { ao: 0, tile: 1.2, dim: 0.6 }); if (i % 3) bags(x, z, 3.0, i % 2 ? 3 : 2, 0, 1.04); }
    for (let i = 0; i < 9; i++) { const a = q() * 6.28, d = 1.5 + q() * 6; put(new THREE.PlaneGeometry(0.7 + q() * 1.6, 0.5 + q() * 1.2).rotateX(-PI / 2), air.blobM, FX + Math.sin(a) * d, 0.035, FZ + Math.cos(a) * d, { rot: [0, q() * 3, 0], order: 1 }); }                  // scorched ground
    // the watchtower, down across the wall it was meant to watch over
    { const A = at(FX + 2.2, 0.15, FZ - 1.2, 0.35, 0, -1.47); for (const a of [-1, 1]) for (const b of [-1, 1]) rod(a * 1.0, 2.6, b * 1.0, 0.08, 5.3, M.planks, { at: A, rot: [-b * 0.06, 0, a * 0.06] }); for (const s of [-1, 1]) block(0, 1.6, s * 1.1, 2.9, 0.1, 0.06, M.planks, { at: A, ao: 0, rot: [0, 0, s * 0.8] }); block(0, 5.1, 0, 2.7, 0.12, 2.7, M.planks, { at: A, ao: 0 }); for (const [dx, dz, w, d] of [[0, 1.25, 2.6, 0.08], [1.25, 0, 0.08, 2.6], [-1.25, 0, 0.08, 2.6]]) block(dx, 5.2, dz, w, 0.85, d, M.planks, { at: A, ao: 0 }); block(0.5, 7.0, 0.3, 3.2, 0.1, 3.2, M.sheet, { at: A, ao: 0, rot: [0.25, 0, 0.3] }); const v = (h, o) => new THREE.Vector3(o, h, 0).applyMatrix4(A); for (let h = 0.5; h < 7; h += 1.1) { const p = v(h, 0); solid(p.x - 0.95, p.x + 0.95, p.z - 0.95, p.z + 0.95, h > 4.5 ? 2.4 : 1.7); } }
    // the shelter they slept under, burnt; the drum gone cold; cots turned over
    for (const [a, b, t] of [[-1, -1, 0.1], [1, -1, 0.5], [-1, 1, -0.2], [1, 1, 0.05]]) rod(FX - 3.8 + a * 1.5, 0.95, FZ + 2.4 + b * 1.5, 0.035, 1.9, M.dark, { rot: [t, 0, t * 0.7] }); block(FX - 4.2, 0.55, FZ + 2.6, 2.6, 0.04, 2.2, M.cloth, { ao: 0, rot: [0.35, 0.3, -0.3], tint: 0x3a342e, tile: 3 }); drum(FX - 0.6, FZ + 1.6, { lie: 0.8 }); block(FX - 0.2, 0, FZ + 2.3, 0.9, 0.05, 0.6, M.dark, no);
    for (const [x, z, y, r1] of [[FX - 5.2, FZ + 0.6, 0.3, [1.2, 0.4, 0]], [FX - 2.6, FZ + 4.6, 0.25, [0.1, 1.1, 1.5]]]) { block(x, y, z, 0.8, 0.07, 1.9, M.cloth, { ao: 0, tint: 0x6a6250, rot: r1 }); block(x, 0, z, 0.9, 0.05, 1.7, M.dark, no); }
    // they counted the days on the wall, and stopped
    const tally = paint(128, 48, null, (g) => { g.strokeStyle = 'rgba(214,206,182,0.85)'; g.lineWidth = 2; let x = 5, y = 4; for (let i = 0; i < 38; i++) { if (i % 5 === 4) { g.beginPath(); g.moveTo(x - 19, y + 15); g.lineTo(x - 1, y + 3); g.stroke(); x += 5; if (x > 108) { x = 5; y += 21; } } else { g.beginPath(); g.moveTo(x + q() * 2, y + q() * 2); g.lineTo(x + q() * 2, y + 16 - q() * 2); g.stroke(); x += 5; } } }, { card: true });
    block(FX - 1.9, 0, FZ - 5.6, 5.8, 2.3, 0.3, M.concrete, { tile: 3, solid: true }); pic(tally, FX - 2.3, 1.35, FZ - 5.43, 2.6, 0.95, 0); pic(sign('shelter'), FX + 0.55, 0.55, FZ - 5.42, 0.7, 0.7, 0).rotation.z = 2.7;
    // one lamp still trying, on the ground where it was dropped
    rod(FX - 2.7, 0.06, FZ - 1.4, 0.05, 0.3, M.rust, { rot: [PI / 2, 0.6, 0] }); K.bulb(FX - 2.62, 0.07, FZ - 1.26, air.lamp({ x: FX - 2.5, y: 0.35, z: FZ - 1.0, c: 0xd8d0a0, i: 0.45, d: 6.5, flick: 'bad' }), 0.06);
    // what they never got to use
    store('crate', FX - 5.6, FZ - 3.2, 0.9, 0); store('crate', FX + 0.2, FZ + 5.0, -2.6, 0); store('locker', FX - 4.25, FZ - 5.2, 0, 0); store('medbox', FX - 0.45, FZ - 5.35, 0, 0); store('rucksack', FX - 3.4, FZ + 0.4, 2.1, 0); store('rucksack', FX + 1.6, FZ + 3.0, -1.0, 0); store('toolbox', FX + 4.6, FZ + 3.4, -0.7, 0);
    // from the road you'd only notice the markers: stakes with a rag on each, going off into the trees
    for (const [x, z, a] of [[roadX(-90) - 3.4, -90.4, 0.1], [-9.2, -91.2, -0.18], [-12.4, -92.6, 0.3]]) { const y = groundY(x, z); rod(x, y + 0.7, z, 0.035, 1.6, M.planks, { rot: [a, 0, a * 0.6] }); block(x + 0.14, y + 1.15, z, 0.3, 0.2, 0.02, M.red, { ao: 0, rot: [0, a * 3, 0.2], tile: 1 }); claim(x - 1, x + 1, z - 1, z + 1); }
  }

  // packs left where somebody rested, and didn't get up
  for (const [z, o, a] of [[-52.5, 7.5, 0.5], [-73, -8, -0.6], [-93, -7.5, 1.2]]) { const x = roadX(z) + o; store('rucksack', x, z, a); claim(x - 1, x + 1, z - 1, z + 1); }

  // ---------- poles along the road, their wires sagging or gone ----------
  {
    const wm = new THREE.LineBasicMaterial({ color: 0x171614 }), Q = []; for (let z = -21; z > -104; z -= 13.5) { const x = roadX(z) - 4.6; if (!free(x, z)) continue; const y = groundY(x, z), l = Math.sin(z * 3.1) * 0.07, A = at(x, y, z, 0, 0, l); rod(0, 3.7, 0, 0.14, 7.6, M.concrete, { at: A, r2: 0.1 }); block(0, 6.9, 0, 2.0, 0.13, 0.13, M.dark, { at: A, ao: 0 }); for (const d of [-0.85, 0, 0.85]) rod(d, 7.14, 0, 0.045, 0.2, M.concrete, { at: A }); Q.push([d3(A, -0.85), d3(A, 0), d3(A, 0.85)]); solid(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 5); shadow(x, z, 1.2, 1.2, 0, y + 0.05); }
    function d3(A, d) { return new THREE.Vector3(d, 7.2, 0).applyMatrix4(A); }
    for (let i = 0; i < Q.length - 1; i++) for (let k = 0; k < 3; k++) { if ((i * 3 + k) % 5 === 3) continue; const a = Q[i][k], b = Q[i + 1][k]; if (a.distanceTo(b) > 22) continue; const pts = []; for (let q = 0; q <= 10; q++) pts.push(new THREE.Vector3().lerpVectors(a, b, q / 10).add(new THREE.Vector3(0, -Math.sin(q / 10 * PI) * (0.7 + ((i * 7 + k) % 3) * 0.35), 0))); scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wm)); }
  }

  // ---------- cover along the road: the trees and stones to hide behind (their places are the game's, seeded) ----------
  const birch = [], fir = [];
  const tree = (x, z, s = 1, forced) => { const y = groundY(x, z), l = (forced ?? N.fbm(x / 50 + 2, z / 50 + 7, 4) > 0.46) ? birch : fir; l.push([x, y, z, s * (0.85 + r() * 0.45), r() * 6.28, (r() - 0.5) * 0.07]); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 3); shadow(x, z, 1.9, 1.9, 0, y + 0.05); };
  const placed = [], stone = (seed) => { const q = rng(seed), rings = [[0, 0.5, 0.5], [0.3, 0.52, 0.5], [0.62, 0.45, 0.42], [0.86, 0.3, 0.27], [1, 0.1, 0.1]].map(([y, a, b]) => [y, a * (0.86 + q() * 0.16), b * (0.86 + q() * 0.16), (q() - 0.5) * 0.08, (q() - 0.5) * 0.08]); return loft(rings, { sides: 7, box: 0.7, shade: 0.45 }); };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, OUTSKIRTS = P + 9;
  for (let i = 0; i < 95; i++) {
    const z = -3 - rnd() * (BLOCKS * BLOCK - 2), side = rnd() < 0.5 ? -1 : 1, x = roadX(z) + side * (2.6 + rnd() * 16), t = rnd() < 0.55, bw = 1 + rnd() * 2, bh = 0.6 + rnd() * 1.2, bd = 1 + rnd() * 2;
    if (z > -OUTSKIRTS || !free(x, z, t ? 0.3 : Math.max(bw, bd) / 2)) continue;
    placed.push([x, z]); if (t) { tree(x, z, 1); continue; }
    const y = groundY(x, z); solid(x - bw / 2, x + bw / 2, z - bd / 2, z + bd / 2, bh); shadow(x, z, bw + 1.2, bd + 1.2, 0, y + 0.05);
    if (i % 5 === 1) { const n = Math.max(2, Math.round(bh / 0.32)), h = bh / n; for (let k = 0; k < n; k++) block(x + ((k * 7) % 3 - 1) * 0.05, y + k * h, z + ((k * 5) % 3 - 1) * 0.05, bw * (1 - (k % 2) * 0.06), h - 0.03, bd * (1 - ((k + 1) % 2) * 0.05), M.concrete, { tile: 3, ao: k ? 0 : 1, rot: [0, ((k * 3) % 3 - 1) * 0.05, 0] }); }        // slabs, stacked and never used
    else if (i % 5 === 3 && bw > 1.4) { for (let k = 0; k < 3; k++) rod(x, y + 0.02 + bh * (k === 2 ? 0.74 : 0.27), z + (k === 2 ? 0 : (k ? 1 : -1) * bd * 0.25), bh * 0.27, bw, M.concrete, { rot: [0, 0, PI / 2], sides: 10 }); }                                                // drain pipes
    else put(stone(i + 3).scale(bw, bh, bd), M.concrete, x, y - 0.04, z, { rot: [0, (i % 4) * PI / 2 * 0, 0], tint: [0x9a9a88, 0x8a8c7c, 0xa09a8a][i % 3] });
  }
  // and the woods proper, thickening away from the road
  for (let i = 0; i < 1500 && birch.length + fir.length < 400; i++) {
    const z = -20 - r() * 104, x = (r() - 0.5) * 124, off = Math.abs(x - roadX(Math.max(z, -125))); if (off < 9.5 || !free(x, z, 1) || r() > clamp((off - 6) / 16) + 0.15) continue;
    if (placed.some(([a, b]) => Math.abs(a - x) < 2.7 && Math.abs(b - z) < 2.7)) continue; placed.push([x, z]); tree(x, z, 1.05);
  }
  for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1; tree(s * (31 + r() * 32), 4 + r() * 60, 1.1); }                                                    // and behind the town
  const by = (l, n) => Array.from({ length: n }, (_, k) => l.filter((_, i) => i % n === k)); by(birch, 3).forEach((l, i) => many(cross(6.4, 7.6, 3.2), card(TEX.twigs(i + 1)), l)); by(fir, 2).forEach((l, i) => many(cross(5.4, 10.8), card(TEX.fir(i + 1), { color: 0xd8dccc }), l.map(([x, y, z, s, a, t]) => [x, y - 0.15, z, s, a, t * 0.3])));
  many(loft([[0, 0.24, 0.24], [0.25, 0.15, 0.15], [4, 0.1, 0.1], [7.6, 0.04, 0.04]], { sides: 6, box: 1, shade: 0.35 }), M.birch, birch.map(([x, y, z, ...q]) => [x, y - 0.1, z, ...q])); many(loft([[0, 0.24, 0.24], [0.3, 0.15, 0.15], [5, 0.06, 0.06]], { sides: 6, box: 1, shade: 0.35 }), M.bark, fir.map(([x, y, z, ...q]) => [x, y - 0.1, z, ...q]));
  // grass, tall in the field, and scrub under the trees
  { const g = [], tall = []; for (let i = 0; i < 9000 && g.length < 3600; i++) { const z = -11 - r() * 118, x = roadX(z) + (r() - 0.5) * 74, off = Math.abs(x - roadX(z)); if (off < 2.3 || (x > 7.5 && x < 34 && z < -74 && z > -98) || (Math.abs(z - railZ) < 1.7 && r() < 0.8) || (x > -7 && x < 1.3 && z < -34 && z > -41) || (Math.hypot(x - O.x, z - O.z) < 7.5) || N.fbm(x / 25 + 9, z / 25 + 9, 5) < 0.42 + (off < 5 ? -0.12 : 0)) continue; g.push([x, groundY(x, z) - 0.05, z, 0.6 + r() * 0.9, r() * 3.1]); }
    for (let i = 0; i < 1100; i++) { const x = -10 - r() * 42, z = -43 - r() * 18; tall.push([x, groundY(x, z) - 0.08, z, 1.0 + r() * 0.7, r() * 3.1]); } many(cross(1.15, 0.62), M.grass, g); many(cross(1.1, 0.95), card(M.grass.map, { color: 0xe0cc98 }), tall); }
  // far off: blocks nobody has lit a window in for years
  { const T = lit(TEX.flats(12, 8, 0, 4).map); for (const [x, z, w, h, a] of [[-78, -92, 44, 25, 0.5], [-84, -150, 38, 21, 0.7], [82, -160, 30, 25, -0.4], [78, -120, 40, 21, -0.6]]) { const A = at(x, -1, z, a); block(0, 0, 0, w, h, 10, T, { fit: true, ao: 0, at: A }); block(0, h, 0, w + 0.4, 0.5, 10.4, M.dark, { ao: 0, at: A }); } }

  const ramp = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  return { stores, update: (dt, t) => { for (const f of moving) f(dt, t); }, fogAt: (x, z) => ramp(-z, 50, 62) - ramp(-z, 76, 90) };       // the fog lies along the railway
}
