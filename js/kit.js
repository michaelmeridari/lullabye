// The builder's kit: materials painted once, and shapes that are merged as they're placed, so a whole town is a
// few dozen things to draw. Used by world.js (what's solid and what works), town.js and wild.js (what it looks like).
//   K.block(x, y, z, w, h, d, material, { solid, tile, tileY, fit, rot, at, dim, tint, ao })
//   K.rod(x, y, z, radius, length, material, { rot, at })    K.geo(geometry, material, matrix, { dim, tint })
//   K.at(x, y, z, ry, rx, rz)   a frame to build a prop in (pass it as `at`)
//   K.solid(x0, x1, z0, z1, h, y0)   something you can't walk through    K.flush()   merge it all
import * as THREE from 'three';
import { TEX, mat, card, blockGeo, loft, paint, mottled, rng, noiseTile } from './art.js';

const lit = (map, o = {}) => mat({ map, vertexColors: true, ...o });
const px = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
export const PIC = {                               // pictures for signs: nothing here is written in any language
  loaf: (g) => { px(g, '#b98a4a', 14, 30, 36, 14); px(g, '#d0a262', 17, 24, 30, 10); for (const x of [22, 31, 40]) px(g, '#7a5426', x, 25, 2, 8); px(g, '#c9c4b0', 10, 47, 44, 3); },
  pot: (g) => { px(g, '#c9c4b0', 14, 24, 36, 24); px(g, '#c9c4b0', 8, 28, 48, 4); px(g, '#c9c4b0', 18, 19, 28, 3); px(g, '#c9c4b0', 30, 15, 4, 4); },
  stones: (g) => { g.fillStyle = '#b6b2a4'; for (const [x, y, r] of [[22, 40, 9], [40, 41, 10], [31, 27, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } },
  bandage: (g) => { g.fillStyle = '#e0dac8'; g.beginPath(); g.arc(30, 32, 15, 0, 7); g.fill(); px(g, '#e0dac8', 30, 39, 24, 8); g.fillStyle = '#8a8272'; g.beginPath(); g.arc(30, 32, 5, 0, 7); g.fill(); },
  crate: (g) => { px(g, '#a88858', 14, 16, 36, 34); g.strokeStyle = '#4a3620'; g.lineWidth = 3; g.strokeRect(15, 17, 34, 32); g.beginPath(); g.moveTo(16, 18); g.lineTo(48, 48); g.stroke(); },
  gate: (g) => { px(g, '#c9c4b0', 10, 14, 6, 38); px(g, '#c9c4b0', 48, 14, 6, 38); px(g, '#c9c4b0', 10, 12, 44, 5); for (const x of [20, 27, 35, 42]) px(g, '#c9c4b0', x, 20, 3, 32); px(g, '#c9c4b0', 18, 34, 28, 3); },
  shelter: (g) => { g.fillStyle = '#c9c4b0'; g.beginPath(); g.moveTo(8, 30); g.lineTo(32, 10); g.lineTo(56, 30); g.lineTo(50, 30); g.lineTo(50, 54); g.lineTo(14, 54); g.lineTo(14, 30); g.fill(); g.fillStyle = '#2e3a34'; for (const x of [24, 40]) { g.beginPath(); g.arc(x, 32, 4.5, 0, 7); g.fill(); g.fillRect(x - 5, 38, 10, 14); } },
  hall: (g) => { g.fillStyle = '#c9c4b0'; g.beginPath(); g.moveTo(8, 24); g.lineTo(32, 10); g.lineTo(56, 24); g.fill(); for (const x of [12, 23, 36, 47]) g.fillRect(x, 27, 5, 20); g.fillRect(8, 49, 48, 5); },
  cross: (g) => { px(g, '#4f8a5c', 25, 12, 14, 40); px(g, '#4f8a5c', 12, 25, 40, 14); },
  drop: (g) => { px(g, '#c9c4b0', 20, 12, 24, 5); px(g, '#c9c4b0', 24, 17, 16, 26); px(g, '#c9c4b0', 18, 43, 28, 8); },
};
export const sign = (pic, bg = 0x44524a, { count = null, seed = 3 } = {}) => paint(64, count ? 88 : 64, mottled(bg, { seed, amt: 0.3 }), (g, w, h) => {
  PIC[pic](g); if (count) { g.save(); g.translate(count > 1 ? 4 : 18, 60); g.scale(0.44, 0.44); for (let i = 0; i < count; i++) { PIC.crate(g); g.translate(64, 0); } g.restore(); }     // its price, in crates
  g.strokeStyle = 'rgba(200,196,176,0.45)'; g.lineWidth = 1; g.strokeRect(2.5, 2.5, w - 5, h - 5); const r = rng(seed); for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(96,52,30,0.5)'; g.fillRect(r() * w | 0, r() * h | 0, 1 + r() * 2 | 0, 4 + r() * 14 | 0); }
}, { card: true });

// walls inside: gloss paint to shoulder height, a line, then whitewash gone yellow
const oil = (low, seed, high = 0xa8a48e) => { const a = mottled(low, { seed, amt: 0.22 }), b = mottled(high, { seed: seed + 1, amt: 0.18 }), N = noiseTile(seed + 2); return paint(128, 128, (u, v) => { if (v > 0.44 && v < 0.455) return [60, 52, 44]; const c = v > 0.45 ? a(u, v) : b(u, v), p = N.fbm(u, v, 5); return p > 0.68 ? [108, 104, 94] : c; }, (g, w, h) => { const r = rng(seed); for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(40,36,26,${0.1 + r() * 0.2})`; g.fillRect(r() * w | 0, 0, 1 + r() * 3 | 0, 20 + r() * 90 | 0); } g.fillStyle = 'rgba(24,20,16,0.6)'; g.fillRect(0, h - 7, w, 7); }); };
const paper = (bg, fg, seed) => { const m = mottled(bg, { seed, amt: 0.14 }); return paint(64, 64, m, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = x * 16 + (y % 2) * 8 + 4, Y = y * 16 + 5; g.fillStyle = fg; for (const [a, b] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [4, 4], [-2, 4]]) g.fillRect(X + a, Y + b, 1, 1); } g.fillStyle = 'rgba(90,80,60,0.25)'; for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 1, 64); }); };
// for a nursery: small moons and stars
const stars = () => paint(64, 64, mottled(0x9aa8a4, { seed: 71, amt: 0.12 }), (g) => { for (const [x, y] of [[12, 12], [44, 44]]) { g.fillStyle = '#d8cf9c'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = '#9aa8a4'; g.beginPath(); g.arc(x + 3, y - 2, 5, 0, 7); g.fill(); } g.fillStyle = '#e0dab8'; for (const [x, y] of [[44, 12], [12, 44], [30, 28], [60, 30], [28, 60]]) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); } });
const rug = () => paint(64, 96, mottled(0x5e2420, { seed: 72, amt: 0.3 }), (g, w, h) => { g.strokeStyle = '#b08a4a'; g.lineWidth = 2; g.strokeRect(4, 4, w - 8, h - 8); g.strokeStyle = '#26303a'; g.strokeRect(8, 8, w - 16, h - 16); for (const y of [28, 48, 68]) { g.fillStyle = '#b08a4a'; g.beginPath(); g.moveTo(32, y - 10); g.lineTo(46, y); g.lineTo(32, y + 10); g.lineTo(18, y); g.fill(); g.fillStyle = '#26303a'; g.fillRect(28, y - 3, 8, 6); } });

export function createKit(scene, air, boxes) {
  const M = {
    concrete: lit(TEX.concrete()), pale: lit(TEX.concrete(29), { color: 0xd8dcd0 }), fence: lit(TEX.fence()), sheet: lit(TEX.sheet()), shed: lit(TEX.sheet(11, 0x4e5650)), blue: lit(TEX.sheet(12, 0x465a6a)), red: lit(TEX.sheet(13, 0x6e3e32)), green: lit(TEX.sheet(14, 0x4c5c46)),
    rust: lit(TEX.rust()), brick: lit(TEX.brick()), planks: lit(TEX.planks()), slabs: lit(TEX.slabs()), hazard: lit(TEX.hazard()), dark: mat({ color: 0x24221f, vertexColors: true }), steel: mat({ color: 0x6a6c68, vertexColors: true }), white: lit(TEX.concrete(37), { color: 0xffffff }),
    ground: lit(TEX.ground()), patch: lit(TEX.ground(), { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), sack: lit(TEX.ground(), { color: 0xc8bc98 }), birch: lit(TEX.birch()), bark: lit(TEX.bark()), plaster: lit(TEX.concrete(44), { color: 0xe0cc98 }),
    oilGreen: lit(oil(0x4e6a58, 51)), oilBlue: lit(oil(0x4a6474, 54)), oilBrown: lit(oil(0x6a5040, 57)), tile: lit(paint(64, 64, (() => { const m = mottled(0xb8bcb0, { seed: 60, amt: 0.16 }); return (u, v, x, y) => ((x & 15) === 0 || (y & 15) === 0 ? [96, 96, 86] : m(u, v)); })())),
    paper: lit(paper(0x9a8a68, '#6a4a3a', 61)), stars: lit(stars()), rug: lit(rug()), lino: lit(paint(64, 64, (() => { const m = mottled(0x6a5a48, { seed: 62, amt: 0.25 }); return (u, v, x, y) => { const c = m(u, v), k = ((x >> 4) + (y >> 4)) & 1 ? 1.1 : 0.82; return c.map((q) => q * k); }; })())),
    parquet: lit(paint(64, 64, (() => { const m = mottled(0x6e5236, { seed: 63, amt: 0.3 }); return (u, v, x, y) => { const c = m(u, v), a = ((x >> 4) + (y >> 4)) & 1, e = a ? x & 3 : y & 3; return c.map((q) => q * (e === 0 ? 0.6 : 0.85 + (((x >> 4) * 5 + (y >> 4) * 3) % 4) * 0.07)); }; })())),
    cloth: lit(paint(32, 32, mottled(0x6a6656, { seed: 64, amt: 0.35 }))), wire: card(TEX.wire()), grass: card(TEX.grass()), paperM: mat({ color: 0xc8c0a4, vertexColors: true }),
  };
  M.wire.map.wrapS = THREE.RepeatWrapping;
  const bins = new Map(), o3 = new THREE.Object3D(), tmp = new THREE.Matrix4(), v = new THREE.Vector3();
  const at = (x, y, z, ry = 0, rx = 0, rz = 0) => { o3.position.set(x, y, z); o3.rotation.set(rx, ry, rz, 'YXZ'); o3.scale.set(1, 1, 1); o3.updateMatrix(); return o3.matrix.clone(); };
  // hand a shape over to be merged: with others of its material, in its own 24 m stretch of the world
  const geo = (g, m, mx, { dim = 1, tint = null, order = 0 } = {}) => {
    v.setFromMatrixPosition(mx); const key = m.uuid + '|' + Math.floor(v.z / 24) + '|' + Math.floor(v.x / 40);
    let b = bins.get(key); if (!b) bins.set(key, b = { m, list: [], order }); b.list.push({ g, mx: mx.clone(), dim, tint: tint === null ? null : new THREE.Color(tint) });
  };
  const place = (g, m, x, y, z, o) => { o3.position.set(x, y, z); o3.rotation.set(...(o.rot || [0, 0, 0]), 'XYZ'); o3.scale.set(...(o.scale || [1, 1]), 1); o3.updateMatrix(); tmp.copy(o3.matrix); if (o.at) tmp.premultiply(o.at); geo(g, m, tmp, o); };
  const solid = (x0, x1, z0, z1, h, y0 = 0) => { const b = { x0, x1, z0, z1, y0, h }; boxes.push(b); return b; };
  const block = (x, y, z, w, h, d, m, o = {}) => { place(blockGeo(w, h, d, o.tile || 4, { y0: Math.max(0, y), ao: 1, ...o }), m, x, y + h / 2, z, o); if (o.solid) solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h, y); };
  const rod = (x, y, z, rad, len, m, o = {}) => place(loft([[-len / 2, rad, rad], [len / 2, o.r2 || rad, o.r2 || rad]], { sides: o.sides || 6, box: 1, shade: 0 }), m, x, y, z, o);
  const put = (g, m, x, y, z, o = {}) => place(g, m, x, y, z, o);
  // a flat picture on a wall (its face towards +z before turning)
  const pic = (tex, x, y, z, w, h, ry = 0, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.m || mat({ map: tex, alphaTest: 0.3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const quad = new THREE.PlaneGeometry(1, 1);
  const shadow = (x, z, w, d = w, ry = 0, y = 0.045) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); place(g, air.blobM, x, y, z, { rot: [0, ry, 0], order: 1 }); };
  const bulb = (x, y, z, src, s = 0.12) => { const m = new THREE.MeshBasicMaterial({ color: 0x333333 }), b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), m); b.position.set(x, y, z); scene.add(b); air.glow(m, src.glowC || 0xffd9a0, src.when, src); return b; };
  // a hanging lamp: a flex, a tin shade, a bulb and its light
  const lamp = (x, y, z, o = {}) => { const s = air.lamp({ x, y: y - 0.12, z, ...o }); if (!o.bare) { rod(x, y + 0.28, z, 0.01, 0.4, M.dark); put(loft([[0, 0.17, 0.17], [0.08, 0.05, 0.05]], { sides: 7, box: 1 }), M.dark, x, y + 0.03, z); } bulb(x, y, z, s); return s; };
  // a lamp post in the street
  const post = (x, z, ry = 0, o = {}) => { const A = at(x, 0, z, ry); rod(0, 2.7, 0, 0.07, 5.4, M.concrete, { at: A, r2: 0.05 }); rod(0, 5.35, 0.5, 0.03, 1.1, M.dark, { at: A, rot: [1.45, 0, 0] }); block(0, 5.32, 1.05, 0.26, 0.1, 0.5, M.dark, { at: A, ao: 0 }); v.set(0, 5.26, 1.05).applyMatrix4(A); const s = air.lamp({ x: v.x, y: v.y - 0.3, z: v.z, c: 0xffb468, i: 1.0, d: 15, when: 'night', ...o }); bulb(v.x, v.y + 0.02, v.z, s, 0.2); solid(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 5); shadow(x, z, 0.9); return s; };
  const drum = (x, z, o = {}) => { place(loft([[-0.44, 0.29, 0.29], [-0.15, 0.29, 0.29], [-0.13, 0.31, 0.31], [-0.11, 0.29, 0.29], [0.13, 0.29, 0.29], [0.15, 0.31, 0.31], [0.17, 0.29, 0.29], [0.44, 0.29, 0.29]], { sides: 9, box: 1 }), o.m || M.rust, x, (o.y || 0) + (o.lie ? 0.29 : 0.44), z, { rot: o.lie ? [Math.PI / 2, 0, o.lie] : [0, x, 0] }); shadow(x, z, 1.1); if (o.solid !== false) solid(x - 0.28, x + 0.28, z - 0.28, z + 0.28, o.lie ? 0.58 : 0.88); };
  const bagG = loft([[-0.32, 0.1, 0.06], [-0.24, 0.13, 0.1], [0.24, 0.13, 0.1], [0.32, 0.1, 0.06]], { sides: 6, box: 0.8, shade: 0 });
  const bags = (x, z, len, rows, ry = 0, y0 = 0) => { const A = at(x, y0, z, ry), n = Math.max(1, Math.round(len / 0.6)); for (let y = 0; y < rows; y++) for (let i = 0; i < n - (y % 2); i++) put(bagG, M.sack, (i - (n - 1) / 2) * 0.6 + (y % 2) * 0.3, 0.11 + y * 0.19, ((i * 7 + y * 3) % 5 - 2) * 0.012, { at: A, rot: [0, ((i * 5 + y) % 5 - 2) * 0.04, Math.PI / 2] }); };
  const hedgehog = (x, z, a) => { const A = at(x, 0.62, z, a); for (const q of [[0.62, 0, 0.8], [-0.62, 0.9, 0.75], [1.45, 0.5, -0.6]]) block(0, -0.95, 0, 0.14, 1.9, 0.14, M.rust, { ao: 0, at: A, rot: q }); shadow(x, z, 2.2); solid(x - 0.55, x + 0.55, z - 0.55, z + 0.55, 1.1); };
  const crateBox = (x, z, w, h, d, ry = 0, y = 0) => { const A = at(x, y, z, ry); block(0, 0, 0, w, h, d, M.planks, { at: A, tile: 1, ao: 0.6 }); for (const s of [-1, 1]) { block(s * (w / 2 - 0.05), -0.005, 0, 0.09, h + 0.01, d + 0.03, M.planks, { at: A, tile: 1, tint: 0x9a8a78 }); } };
  const flush = () => {
    for (const { m, list, order } of bins.values()) {
      let n = 0, ni = 0; for (const { g } of list) { n += g.attributes.position.count; ni += g.index.count; }
      const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), I = new Uint32Array(ni), nm = new THREE.Matrix3(); let a = 0, b = 0;
      for (const { g, mx, dim, tint } of list) {
        const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color; nm.getNormalMatrix(mx);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mx); P.set([v.x, v.y, v.z], (a + i) * 3); v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); Nn.set([v.x, v.y, v.z], (a + i) * 3); U.set([u.getX(i), u.getY(i)], (a + i) * 2); C.set([(c ? c.getX(i) : 1) * dim * (tint ? tint.r : 1), (c ? c.getY(i) : 1) * dim * (tint ? tint.g : 1), (c ? c.getZ(i) : 1) * dim * (tint ? tint.b : 1)], (a + i) * 3); }
        for (let i = 0; i < g.index.count; i++) I[b + i] = g.index.getX(i) + a; a += p.count; b += g.index.count;
      }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setIndex(new THREE.BufferAttribute(I, 1));
      const mesh = new THREE.Mesh(G, m); mesh.renderOrder = order; mesh.matrixAutoUpdate = false; scene.add(mesh); G.computeBoundingBox(); far.push([mesh, G.boundingBox.min.z, G.boundingBox.max.z]);
    }
    bins.clear();
  };
  // many of one thing that aren't merged (trees, grass)
  const many = (g, m, list) => {
    const by = new Map(); for (const q of list) { const k = Math.floor(q[2] / 40); if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
    const o = new THREE.Object3D(); for (const [k, l] of by) { const I = new THREE.InstancedMesh(g, m, l.length); l.forEach(([x, y, z, s = 1, ry = 0, tilt = 0], i) => { o.position.set(x, y, z); o.rotation.set(tilt, ry, tilt * 0.6); o.scale.setScalar(s); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.frustumCulled = false; scene.add(I); far.push([I, k * 40, k * 40 + 40]); }
  };
  // what's too far down the road to see isn't drawn
  const far = [], cull = (z, d = 125) => { for (const [m, a, b] of far) m.visible = z > a - d && z < b + d; };
  // a wall you can go behind: its outside, and a lining within that the daylight hardly reaches
  const lining = (x, z, w, d, h, m, y = 0) => block(x, y, z, w, h, d, m, { ao: 0.4, dim: 0.62, tile: 3, tileY: h, });
  // ---------- rooms: walls with gaps for doors, dressed outside and in ----------
  const glassT = (lit) => paint(48, 48, (() => { const m = mottled(lit ? 0xd89a50 : 0x2a3032, { seed: 81, amt: 0.35 }); return (u, v, x, y) => (x < 3 || x > 44 || y < 3 || y > 44 || (x > 22 && x < 25) || (y > 15 && y < 18) ? [96, 90, 76] : m(u, v)); })(), null, { card: true });
  const glass = lit(glassT(false)); { const e = glassT(true); glass.emissiveMap = e; glass.emissive.setHex(0); air.glow(glass, 0xffffff, 'night'); }
  const dead = lit(glassT(false)), pane = air.pane = new THREE.MeshBasicMaterial({ map: paint(48, 48, (u, v, x, y) => (x < 3 || x > 44 || y < 3 || y > 44 || (x > 22 && x < 25) || (y > 15 && y < 18) ? [50, 46, 40] : [255, 255, 255]), null, { card: true }) });
  // side: 'x0' | 'x1' | 'z0' | 'z1'. doors: [{ side, a, b, h }]. windows: [{ side, at, w, h, y, lit }] (you can't climb through)
  const room = ({ x0, x1, z0, z1, h, y = 0, t = 0.3, out, within, floor, roof = M.dark, over = 0.25, doors = [], windows = [], tile = 4, tileY = tile, frame = M.planks, solidWalls = true, skip = [] }) => {
    for (const side of ['x0', 'x1', 'z0', 'z1']) {
      if (skip.includes(side)) continue;
      const isX = side[0] === 'x', c = { x0, x1, z0, z1 }[side], lo = isX ? z0 : x0, hi = isX ? z1 : x1, inn = side[1] === '0' ? 1 : -1;
      const seg = (a, b, yy, hh, sld) => {
        if (b - a < 0.01) return; const m = (a + b) / 2, l = b - a;
        isX ? block(c, y + yy, m, t, hh, l, out, { solid: sld && solidWalls, tile, tileY, ao: yy ? 0 : 1 }) : block(m, y + yy, c, l, hh, t, out, { solid: sld && solidWalls, tile, tileY, ao: yy ? 0 : 1 });
        const li = Math.max(a, lo + t / 2), lj = Math.min(b, hi - t / 2), lm = (li + lj) / 2, q = c + inn * (t / 2 + 0.015), o = { ao: 0.5, dim: 0.7, tile: 3, tileY: 3, y0: yy };
        if (within) isX ? block(q, y + yy, lm, 0.03, hh, lj - li, within, o) : block(lm, y + yy, q, lj - li, hh, 0.03, within, o);
      };
      let from = lo; for (const d of doors.filter((q) => q.side === side).sort((p, q) => p.a - q.a)) {
        seg(from, d.a, 0, h, true); const dh = d.h || 2.3; seg(d.a, d.b, dh, h - dh, false); from = d.b;
        const m = (d.a + d.b) / 2; for (const e of [d.a, d.b]) isX ? block(c, y, e, t + 0.1, dh, 0.1, frame, { ao: 0.5, tile: 2 }) : block(e, y, c, 0.1, dh, t + 0.1, frame, { ao: 0.5, tile: 2 }); isX ? block(c, y + dh, m, t + 0.1, 0.1, d.b - d.a + 0.1, frame, { ao: 0 }) : block(m, y + dh, c, d.b - d.a + 0.1, 0.1, t + 0.1, frame, { ao: 0 });
      }
      seg(from, hi, 0, h, true);
      for (const w of windows.filter((q) => q.side === side)) for (const o of [0, 1]) {
        const s = o ? inn : -inn, q = c + s * (t / 2 + (o ? 0.04 : 0.012)), ry = isX ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : (s > 0 ? 0 : Math.PI);
        put(quad, o ? pane : w.dead ? dead : glass, isX ? q : w.at, y + (w.y || 1.6), isX ? w.at : q, { rot: [0, ry, 0], at: null, scale: [w.w || 1.3, w.h || 1.2] });
        if (!o) isX ? block(q, y + (w.y || 1.6) - (w.h || 1.2) / 2 - 0.08, w.at, 0.16, 0.07, (w.w || 1.3) + 0.2, M.concrete, { ao: 0 }) : block(w.at, y + (w.y || 1.6) - (w.h || 1.2) / 2 - 0.08, q, (w.w || 1.3) + 0.2, 0.07, 0.16, M.concrete, { ao: 0 });
      }
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
    if (roof) { block(cx, y + h, cz, W + 2 * over, 0.22, D + 2 * over, roof, { ao: 0 }); if (within) block(cx, y + h - 0.03, cz, W - t, 0.03, D - t, M.white, { ao: 0, dim: 0.42 }); }
    if (floor) block(cx, y - 0.18, cz, W, 0.21, D, floor, { ao: 0, dim: 0.75, tile: 2 });
  };
  return { room, glass, scene, air, M, at, geo, block, rod, put, pic, solid, shadow, bulb, lamp, post, drum, bags, hedgehog, crateBox, many, cull, far, flush, lining, sign, quad, lit };
}
