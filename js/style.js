// Lullabye: style test, second version. One stretch of the new setting in its three looks, with the people in it.
// Not the game: a sketch of how it will look. The materials (art.js) and people (people.js) are written to be
// lifted into the game as they are. Keys: 1 day, 2 night, 3 fog, T let a day pass, V next place, WASD + mouse.
import * as THREE from 'three';
import { TEX, mat, card, blockGeo, loft, cross, noiseTile, rng, snap, paint } from './art.js';
import { createSurvivor, dressWorker } from './people.js';
import { createShamblerModel } from './shambler-model.js';
import { createLullaby } from './lullaby-art.js';
import { ps1 } from './art.js';
import { createForester } from './forester.js';

const $ = (id) => document.getElementById(id), canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); renderer.setPixelRatio(1);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, 420); scene.add(camera);
const r = rng(77), N = noiseTile(41), clamp = (x) => Math.max(0, Math.min(1, x)), lerp = (a, b, k) => a + (b - a) * k;

// ---------- materials, made once ----------
const lit = (map, o = {}) => mat({ map, vertexColors: true, ...o });
const M = { concrete: lit(TEX.concrete()), fence: lit(TEX.fence()), sheet: lit(TEX.sheet()), shed: lit(TEX.sheet(11, 0x4e5650)), rust: lit(TEX.rust()), brick: lit(TEX.brick()), planks: lit(TEX.planks()), slabs: lit(TEX.slabs()), hazard: lit(TEX.hazard()), dark: mat({ color: 0x24221f, vertexColors: true }), birch: lit(TEX.birch()), bark: lit(TEX.bark()) };
const block = (x, y, z, w, h, d, m, o = {}) => { const b = new THREE.Mesh(blockGeo(w, h, d, o.tile || 4, { y0: y, ...o }), m); b.position.set(x, y + h / 2, z); if (o.rot) b.rotation.set(...o.rot); (o.into || scene).add(b); return b; };
const rod = (x, y, z, rad, len, m, rot = [0, 0, 0], into = scene) => { const c = new THREE.Mesh(loft([[-len / 2, rad, rad], [len / 2, rad, rad]], { sides: 6, box: 1, shade: 0 }), m); c.position.set(x, y, z); c.rotation.set(...rot); into.add(c); return c; };
const blobM = new THREE.MeshBasicMaterial({ map: TEX.blob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const shadow = (x, z, w, d = w, y = null) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobM); b.rotation.x = -Math.PI / 2; b.position.set(x, (y ?? groundY(x, z)) + 0.045, z); b.renderOrder = 1; scene.add(b); return b; };
const instances = (geo, m, list) => { const I = new THREE.InstancedMesh(geo, m, list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, s = 1, ry = 0, tilt = 0], i) => { o.position.set(x, y, z); o.rotation.set(tilt, ry, tilt * 0.6); o.scale.setScalar(s); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.frustumCulled = false; scene.add(I); return I; };
const bulb = (x, y, z, s = 0.12, into = scene) => { const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial({ color: 0x333333 })); b.position.set(x, y, z); into.add(b); return b; };

// ---------- the ground: flat in town and on the road, a ditch either side, rough beyond ----------
const FACT = { x: 21, z: -44 };                                          // the works
function groundY(x, z) {
  if (z > -1.5) return 0;
  const out = Math.abs(x), wild = clamp((out - 4.5) / 6) * clamp((-z - 6) / 8), works = clamp((Math.hypot((x - FACT.x - 2) / 1.2, z - FACT.z + 3) - 17) / 6);
  return ((N.fbm(x / 60 + 5, z / 60 + 5, 4) - 0.45) * 1.9 * wild - 0.32 * Math.exp(-Math.pow((out - 4.7) / 0.7, 2)) * clamp((-z - 8) / 5)) * works;
}
{
  const g = new THREE.PlaneGeometry(130, 130, 104, 104); g.rotateX(-Math.PI / 2); g.translate(0, 0, -50);
  const p = g.attributes.position, uv = g.attributes.uv, col = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, groundY(x, z) - (z > 0.5 ? 0.1 : 0)); uv.setXY(i, x / 5, z / 5); const k = 0.62 + N.fbm(x / 40 + 3, z / 40 + 3, 5) * 0.75 + groundY(x, z) * 0.35, w = N.fbm(x / 90 + 9, z / 90 + 9, 4); col.push(k * (0.94 + w * 0.14), k, k * (1.02 - w * 0.2)); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const gm = lit(TEX.ground()); scene.add(new THREE.Mesh(g, gm));
  const far = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), mat({ color: 0x4e4a38 })); far.rotation.x = -Math.PI / 2; far.position.y = -1.6; scene.add(far);
  const road = new THREE.PlaneGeometry(7, 116, 1, 58); road.rotateX(-Math.PI / 2); road.translate(0, 0.03, -57); const u = road.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * 116 / 14);
  scene.add(new THREE.Mesh(road, mat({ map: TEX.road(), alphaTest: 0.5 })));
  block(0, -0.2, 17, 56, 0.23, 34, M.slabs, { ao: 0, tile: 4 });
}
// standing water: it holds the colour of the sky
const water = new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.5, depthWrite: false });
for (const [x, z, a, b] of [[-1.7, -10.4, 0.7, 0.5], [2.1, -17.5, 0.5, 1.6], [-1.6, -26, 0.5, 1.9], [1.0, -38, 1.1, 0.7], [FACT.x - 3.6, -27, 1.6, 0.8]]) { const s = new THREE.Shape(); for (let i = 0; i <= 12; i++) { const t = i / 12 * 6.283, q = 0.75 + N.at(8, i % 12 / 12, x) * 0.5; s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * a * q, Math.sin(t) * b * q); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s), water); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); scene.add(m); }

// ---------- the town's edge: cast panels, wire, and the gatehouse ----------
for (let x = 5.6; x < 40; x += 4) for (const s of [-1, 1]) { block(s * (x + 0.5), 0, 0, 3.96, 3.4, 0.3, M.fence, { rot: [((x * 7) % 5 - 2) * 0.006, 0, ((x * 3) % 5 - 2) * 0.004], fit: true }); block(s * (x - 1.5), 0, 0, 0.35, 3.6, 0.5, M.concrete); }
{ const w = card(TEX.wire()); w.map.wrapS = THREE.RepeatWrapping; for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(36, 0.75); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * 12); const m = new THREE.Mesh(g, w); m.position.set(s * 21.6, 3.75, 0); scene.add(m); } }
block(-3.1, 0, -0.4, 3.2, 5.0, 3.6, M.concrete); block(3.0, 0, -0.4, 3.0, 4.4, 3.6, M.concrete);             // two unequal towers
block(0, 3.9, -0.2, 3.1, 1.2, 2.6, M.concrete, { ao: 0 }); block(-3.1, 5.0, -0.4, 3.6, 0.2, 4.0, M.dark, { ao: 0 }); block(3.0, 4.4, -0.4, 3.4, 0.2, 4.0, M.dark, { ao: 0 });
for (const s of [-1, 1]) block(s * 1.5, 0, -1.72, 0.22, 3.95, 0.3, M.rust); block(0, 3.75, -1.72, 3.2, 0.24, 0.34, M.rust, { ao: 0 });   // the gate's steel frame
for (const s of [-1, 1]) { block(s * 0.71, 0.06, -1.62, 1.4, 3.68, 0.1, M.sheet); block(s * 0.71, 0.5, -1.7, 1.36, 0.16, 0.07, M.rust); block(s * 0.71, 2.9, -1.7, 1.36, 0.16, 0.07, M.rust, { ao: 0 }); }
block(-0.7, 1.15, -1.72, 1.3, 0.24, 0.05, M.planks, { rot: [0, 0, 0.09] }); block(-0.62, 1.95, -1.72, 1.2, 0.22, 0.05, M.planks, { ao: 0, rot: [0, 0, -0.14] }); block(0.72, 1.5, -1.71, 0.9, 0.7, 0.05, M.rust, { ao: 0, rot: [0, 0, 0.05] });   // where it's been beaten in and mended
for (const s of [-1, 1]) block(s * 1.75, 0, -2.35, 0.34, 1.0, 0.34, M.hazard, { tile: 1 });
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), mat({ map: TEX.mark() })); m.position.set(0, 4.5, -1.52); m.rotation.y = Math.PI; scene.add(m); }
// the watch hut on the tall tower: planks, a tin roof, a lit window. Somebody is always up there.
block(-3.1, 5.2, -0.5, 2.6, 1.9, 2.6, M.planks, { ao: 0, tile: 2 }); block(-3.1, 7.05, -0.6, 3.3, 0.12, 3.4, M.sheet, { ao: 0, rot: [0.1, 0, 0] });
const hutM = new THREE.MeshBasicMaterial({ color: 0x333 }); { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.75), hutM); w.position.set(-3.1, 6.25, -1.81); w.rotation.y = Math.PI; scene.add(w); block(-3.1, 5.86, -1.83, 0.07, 0.78, 0.05, M.dark, { ao: 0 }); const sil = new THREE.Mesh(loft([[0, 0.2, 0.05], [0.2, 0.22, 0.05], [0.3, 0.08, 0.05], [0.36, 0.1, 0.05], [0.5, 0.1, 0.05], [0.56, 0.04, 0.03]]), new THREE.MeshBasicMaterial({ color: 0x080605 })); sil.position.set(-3.45, 5.86, -1.84); sil.scale.set(1, 1, 0.15); scene.add(sil); }
// the alarm bell on its bracket, and the gate lamp in its cage
rod(1.9, 4.95, -1.2, 0.04, 1.5, M.rust); rod(1.9, 5.65, -1.55, 0.03, 0.8, M.rust, [Math.PI / 2, 0, 0]); { const b = new THREE.Mesh(loft([[-0.2, 0.24, 0.24], [-0.12, 0.18, 0.18], [0.1, 0.13, 0.13], [0.16, 0.05, 0.05]], { box: 1 }), M.rust); b.position.set(1.9, 5.4, -1.9); scene.add(b); }
rod(0.0, 5.25, -1.9, 0.03, 1.0, M.dark, [Math.PI / 2, 0, 0]); { const s = new THREE.Mesh(loft([[0, 0.3, 0.3], [0.12, 0.1, 0.1], [0.2, 0.05, 0.05]], { box: 1 }), M.dark); s.position.set(0, 5.02, -2.4); scene.add(s); } const gateBulb = bulb(0, 4.98, -2.4, 0.16);
// what keeps the crowds off the gate: hedgehogs cut from rail, sandbags, drums
for (const [x, z, a] of [[-5.6, -5.2, 0.3], [5.4, -4.8, 1.1], [7.6, -5.8, 0.6], [-8, -6, 2]]) { const g = new THREE.Group(); g.position.set(x, 0.62, z); g.rotation.y = a; scene.add(g); for (const q of [[0.62, 0, 0.8], [-0.62, 0.9, 0.75], [1.45, 0.5, -0.6]]) block(0, -0.95, 0, 0.14, 1.9, 0.14, M.rust, { ao: 0, into: g }).rotation.set(...q); g.children.forEach((c) => c.position.set(0, 0, 0)); shadow(x, z, 2.2); }
{ const bag = loft([[-0.32, 0.1, 0.06], [-0.24, 0.13, 0.1], [0.24, 0.13, 0.1], [0.32, 0.1, 0.06]], { sides: 6, box: 0.8, shade: 0 }), sack = lit(TEX.ground(), { color: 0xc8bc98 }); for (const s of [-1, 1]) for (let y = 0; y < 4; y++) for (let i = 0; i < 4 - (y > 2 ? 1 : 0); i++) { const b = new THREE.Mesh(bag, sack); b.position.set(s * (2.35 + i * 0.6 + (y % 2) * 0.28), 0.11 + y * 0.19, -3.1 - r() * 0.08); b.rotation.set(0, (r() - 0.5) * 0.2, Math.PI / 2); scene.add(b); } }
const drum = (x, z, lie = 0) => { const d = new THREE.Mesh(loft([[-0.44, 0.29, 0.29], [-0.15, 0.29, 0.29], [-0.13, 0.31, 0.31], [-0.11, 0.29, 0.29], [0.13, 0.29, 0.29], [0.15, 0.31, 0.31], [0.17, 0.29, 0.29], [0.44, 0.29, 0.29]], { sides: 9, box: 1 }), M.rust); d.position.set(x, groundY(x, z) + (lie ? 0.29 : 0.44), z); if (lie) d.rotation.set(Math.PI / 2, 0, lie); scene.add(d); shadow(x, z, 1.1); };
drum(4.6, -3); drum(5.3, -3.3); drum(4.0, -11.4, 0.7); drum(-5.4, -33, 2);

// ---------- behind the wall: people still live here ----------
const F1 = TEX.flats(16, 8, 0.2, 5), F2 = TEX.flats(12, 5, 0.12, 9), F0 = TEX.flats(16, 9, 0, 4), glows = [];
const flats = (x, z, w, h, d, T, ry, o = {}) => { const m = lit(T.map, { emissiveMap: T.glow, emissive: 0 }), g = new THREE.Group(); g.position.set(x, o.y || 0, z); g.rotation.y = ry; scene.add(g); block(0, 0, 0, w, h, d, m, { fit: true, ao: 0, into: g }); block(0, h, 0, w + 0.4, 0.5, d + 0.4, M.dark, { ao: 0, into: g }); for (let i = -1; i < 2; i++) block(i * w * 0.3, h, 0, 2, 2, 2.4, M.concrete, { ao: 0, into: g }); if (!o.dead) glows.push(m); return g; };
flats(-11, 27, 40, 23, 9, F1, 0.06); flats(24, 24, 26, 14, 9, F2, -0.32);
for (let i = 0; i < 5; i++) rod(-20 + i * 5 + r() * 2, 25.3, 26 + r() * 3, 0.03, 3 + r() * 2, M.dark);                                    // aerials
block(12.5, 0, 9, 9, 5, 6, M.brick); block(12.5, 5, 9, 9.6, 0.3, 6.6, M.dark, { ao: 0 }); rod(15.5, 7.2, 9, 0.28, 4.6, M.brick);         // the old offices, a stove pipe
{ const x = 33, z = 34; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) rod(x + a * 2.6, 9, z + b * 2.6, 0.22, 18, M.rust, [b * 0.05, 0, -a * 0.05]); const t = new THREE.Mesh(loft([[0, 1, 1], [1.6, 3.6, 3.6], [6, 3.6, 3.6], [8, 0.4, 0.4]], { sides: 10, box: 1 }), M.sheet); t.position.set(x, 17.5, z); scene.add(t); }   // the water tower

// ---------- the wild: birch, fir, dead grass ----------
const clear = (x, z) => Math.abs(x) < 6.5 || (z > -9 && Math.abs(x) < 13) || (x > FACT.x - 9.5 && x < FACT.x + 14 && z < -24 && z > -66) || Math.hypot(x + 14, z + 27) < 6.5 || (x > -13 && x < -5 && z < -26 && z > -38 && r() < 0.8);
const birches = [[], [], []], firs = [[], []], trunks = [], roots = [];
for (let i = 0; i < 420; i++) { const x = (r() - 0.5) * 118, z = -4 - r() * 104; if (clear(x, z)) continue; const y = groundY(x, z), birchy = N.fbm(x / 50 + 2, z / 50 + 7, 4) > 0.46, s = 0.8 + r() * 0.55, a = r() * 6.28, tl = (r() - 0.5) * 0.09; if (birchy) { birches[i % 3].push([x, y, z, s, a, tl]); trunks.push([x, y - 0.1, z, s, a, tl]); } else firs[i % 2].push([x, y - 0.15, z, s * 1.15, a, tl * 0.3]); if (Math.hypot(x, z + 20) < 48) roots.push([x, z]); }
birches.forEach((l, i) => instances(cross(6.4, 7.6, 3.2), card(TEX.twigs(i + 1)), l)); firs.forEach((l, i) => instances(cross(5.4, 10.8), card(TEX.fir(i + 1), { color: 0xd8dccc }), l));
instances(loft([[0, 0.17, 0.17], [0.25, 0.125, 0.125], [4, 0.095, 0.095], [7.6, 0.04, 0.04]], { sides: 6, box: 1, shade: 0.35 }), M.birch, trunks);
roots.forEach(([x, z]) => shadow(x, z, 1.9));
{ const l = []; for (let i = 0; i < 2600; i++) { const x = (r() - 0.5) * 90, z = -1 - r() * 74, o = Math.abs(x); if (o < 3.4 || (o < 9 && z > -4 && o < 5.5) || (x > FACT.x - 4.5 && x < FACT.x + 13 && z < -32 && z > -66) || N.fbm(x / 25, z / 25, 5) < 0.42 + (o < 6 ? -0.1 : 0)) continue; l.push([x, groundY(x, z) - 0.05, z, 0.6 + r() * 0.9, r() * 3.1]); } instances(cross(1.15, 0.62), card(TEX.grass()), l); }

// ---------- the road out: poles with nothing in the wires, a bus, a car, the dead estate ----------
{ const wire = new THREE.LineBasicMaterial({ color: 0x171614 }), P = []; for (let z = -8; z > -112; z -= 15) { const l = Math.sin(z * 3.1) * 0.05, x = -5.9; const p = rod(x, 4.4 + groundY(x, z), z, 0.15, 9.4, M.concrete, [0, 0, l]); block(0, 3.7, 0, 2.3, 0.14, 0.14, M.dark, { ao: 0, into: p }); for (const d of [-1, 0, 1]) rod(d, 3.95, 0, 0.05, 0.2, M.concrete, [0, 0, 0], p); P.push([x - Math.sin(l) * 4, groundY(x, z) + 8.4, z]); shadow(x, z, 1.3); }
  for (let i = 0; i < P.length - 1; i++) for (const d of [-1, 0, 1]) { if (i === 2 && d === 1) continue; const [a, b] = [P[i], P[i + 1]], pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(lerp(a[0], b[0], t) + d, lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * (0.9 + (i * 7 + d) % 3 * 0.2), lerp(a[2], b[2], t))); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire)); }
  const a = P[2], pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector3(a[0] + 1 + t * 1.8, lerp(a[1], 0.15, Math.pow(t, 0.55)), a[2] - t * 4)); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire)); }  // one's down
{ const g = new THREE.Group(); g.position.set(-14, groundY(-14, -27) - 0.12, -27); g.rotation.set(0.05, 0.62, -0.07); scene.add(g); const side = lit(TEX.bus()), end = M.rust;                         // the bus
  const body = new THREE.Mesh(blockGeo(2.5, 2.35, 9.2, 4, { fit: true, y0: 0.6 }), [side, side, end, end, side, side]); body.position.y = 1.75; g.add(body); block(0, 2.9, 0, 2.2, 0.22, 8.8, M.rust, { ao: 0, into: g }); block(0, 0.35, 0, 2.2, 0.3, 8.4, M.dark, { into: g });
  for (const [x, z] of [[-1.12, 3], [1.12, 3], [-1.12, -2.8], [1.12, -2.8]]) rod(x, 0.42, z, 0.46, 0.3, M.dark, [0, 0, Math.PI / 2], g); for (const s of [-1, 1]) for (const e of [-1, 1]) rod(s * 0.85, 1.05, e * 4.62, 0.13, 0.06, M.concrete, [Math.PI / 2, 0, 0], g); shadow(-14, -27, 7, 10).rotation.z = 0.62; }
{ const g = new THREE.Group(); g.position.set(3.9, 0.0, -21); g.rotation.set(0, -0.35, 0.05); scene.add(g); const paintM = lit(TEX.rust(21), { color: 0xb8c0b8 });                                  // a small square saloon, doors gone
  const b = new THREE.Mesh(loft([[-2, 0.7, 0.16, 0, 0], [-1.9, 0.78, 0.27], [1.85, 0.78, 0.27], [2, 0.7, 0.18]], { sides: 8, box: 0.4, shade: 0 }), paintM); b.rotation.x = Math.PI / 2; b.position.y = 0.5; g.add(b); const cab = new THREE.Mesh(loft([[0, 0.72, 1.12], [0.52, 0.58, 0.72], [0.56, 0.5, 0.65]], { sides: 8, box: 0.35 }), lit(paint(64, 32, (u, v) => v > 0.12 && v < 0.85 && (u * 8 % 1) > 0.12 ? [16, 18, 18] : [96, 84, 70]))); cab.position.set(0, 0.73, 0.15); g.add(cab);
  for (const [x, z] of [[-0.7, 1.25], [0.7, 1.25], [-0.7, -1.2]]) rod(x, 0.29, z, 0.29, 0.18, M.dark, [0, 0, Math.PI / 2], g); shadow(3.9, -21, 2.6, 5).rotation.z = -0.35; }
flats(-40, -92, 44, 25, 10, F0, 0.35, { dead: 1, y: -1 }); flats(6, -128, 38, 21, 10, F0, -0.1, { dead: 1, y: -1 });

// ---------- the works: a pipe-lined passage into a machine hall ----------
const lamps = [];
{ const X = FACT.x, inn = lit(TEX.concrete(23), { color: 0xc4c8bc });
  block(X, 0, -34, 0.3, 3.2, 0.3, M.dark).visible = false;
  for (const s of [-1, 1]) block(X + s * 1.35, 0, -36.5, 0.3, 3.2, 13, inn); block(X, 3.2, -36.5, 3.0, 0.3, 13, M.dark, { ao: 0 }); block(X, -0.03, -36.5, 2.4, 0.09, 13, M.slabs, { ao: 0 });       // the passage
  for (const s of [-1, 1]) block(X + s * 1.35, 0, -29.95, 0.5, 3.3, 0.35, M.hazard, { tile: 1.6 }); block(X, 3.1, -29.95, 3.2, 0.5, 0.4, M.rust, { ao: 0 });
  for (const [dx, y, q] of [[-1.08, 2.75, 0.13], [-1.1, 2.42, 0.07], [1.08, 2.85, 0.09], [1.02, 0.3, 0.11]]) rod(X + dx, y, -36.5, q, 13, M.rust, [Math.PI / 2, 0, 0]); for (let z = -31.5; z > -43; z -= 2.6) { block(X - 1.1, 2.3, z, 0.34, 0.62, 0.08, M.dark, { ao: 0 }); block(X, 3.02, z, 2.4, 0.18, 0.16, M.dark, { ao: 0 }); }
  { const w = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 4, 8), M.rust.clone()); w.material.vertexColors = false; ps1(w.material); w.position.set(X - 0.9, 1.75, -34.4); w.rotation.y = Math.PI / 2; scene.add(w); rod(X - 1.08, 2.0, -34.4, 0.05, 0.9, M.rust); }
  // the hall: 15 wide, 21 long, 7.5 high, brick to head height and sheet above, light falling through the broken roof
  const cx = X + 3.5, cz = -53.5, W = 15, D = 21, H = 7.5;
  for (const [w, x] of [[2.85, cx - W / 2 + 1.42], [9.15, cx + W / 2 - 4.57]]) { block(x, 0, cz + D / 2, w, 3.2, 0.35, M.brick, { tile: 3 }); } block(cx, 3.2, cz + D / 2, W, H - 3.2, 0.35, M.shed, { ao: 0 });
  block(cx, 0, cz - D / 2, W, 3.2, 0.35, M.brick, { tile: 3 }); block(cx, 3.2, cz - D / 2, W, H - 3.2, 0.35, M.shed, { ao: 0 });
  for (const s of [-1, 1]) { block(cx + s * W / 2, 0, cz, 0.35, 3.2, D, M.brick, { tile: 3 }); block(cx + s * W / 2, 3.2, cz, 0.35, H - 3.2, D, M.shed, { ao: 0 }); }
  block(cx, -0.02, cz, W, 0.08, D, M.slabs, { ao: 0 }); for (let i = 0; i < 5; i++) { const z = cz - D / 2 + 2.1 + i * 4.2; block(cx, H + 0.55, z, W + 0.5, 0.16, 3.1, M.shed, { ao: 0, rot: [0.42, 0, 0] }); block(cx, H - 0.4, z + 1.9, W, 0.35, 0.2, M.rust, { ao: 0 }); for (const s of [-1, 1]) block(cx + s * (W / 2 - 0.35), 0, z + 1.9, 0.3, H, 0.3, M.rust); }
  const mc = lit(paint(64, 64, (u, v, x, y) => { const n = N.fbm(u, v, 4), k = 0.85 + n * 0.4; return n > 0.58 ? [122 * k, 76 * k, 48 * k] : [104 * k, 122 * k, 106 * k]; }, (g) => { g.fillStyle = 'rgba(20,22,18,0.6)'; g.strokeStyle = 'rgba(20,22,18,0.7)'; g.strokeRect(6.5, 8.5, 22, 30); g.fillRect(10, 14, 6, 6); g.fillRect(19, 14, 6, 6); g.fillStyle = '#7a2a20'; g.fillRect(11, 27, 4, 4); g.fillRect(0, 60, 64, 4); }), {}); for (const [x, z, a] of [[cx - 4.6, cz + 4, 0], [cx - 4.6, cz - 1.2, 0], [cx - 4.6, cz - 6.4, 0], [cx + 3.6, cz + 1.4, 1], [cx + 3.6, cz - 4.4, 1]]) { block(x, 0, z, 1.7, 1.05, 2.9, mc); block(x, 1.05, z - 0.7, 1.2, 1.5, 0.9, mc, { ao: 0 }); block(x, 1.05, z + 0.9, 0.7, 0.45, 0.7, M.dark, { ao: 0 }); rod(x + (a ? -0.95 : 0.95), 1.0, z + 0.5, 0.34, 0.12, M.rust, [0, 0, Math.PI / 2]); shadow(x, z, 3.2, 4.4, 0.03); }
  block(cx + W / 2 - 1.1, 4.0, cz, 1.7, 0.08, D - 0.6, M.rust, { ao: 0 }); for (let z = cz - 9; z <= cz + 9; z += 3) rod(cx + W / 2 - 1.95, 4.55, z, 0.03, 1.1, M.rust); for (const y of [4.6, 5.1]) block(cx + W / 2 - 1.95, y, cz, 0.05, 0.05, D - 0.6, M.rust, { ao: 0 });   // the walkway
  rod(cx - 0.6, 5.5, cz - 1, 0.02, 4, M.dark); { const h = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 4, 8, 4.6), mat({ color: 0x3a2a20 })); h.position.set(cx - 0.6, 3.35, cz - 1); scene.add(h); }                                              // a hook on its chain
  for (const [x, z] of [[cx + 0.6, cz + 7], [cx - 1.4, cz + 1], [cx + 1.6, cz - 8]]) drum(x, z);
  rod(X + 13.5, 14, -60, 1.1, 30, M.brick); rod(X + 13.5, 27.5, -60, 1.18, 0.7, M.concrete);
  lamps.push({ b: bulb(X, 2.95, -40.4, 0.13), x: X, y: 2.8, z: -40.4 }); }
const shaftM = new THREE.MeshBasicMaterial({ map: paint(16, 64, (u, v) => [255, 255, 255, Math.sin(u * Math.PI) * (1 - v) * 120], null, { card: true }), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
for (const [x, z, w] of [[-1.6, 3.2, 1.6], [1.5, -1.6, 2.2], [-0.4, -6, 1.4]]) for (const a of [0, 1.1]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 8.4), shaftM); s.position.set(FACT.x + 3.5 + x, 3.9, -53.5 + z); s.rotation.set(0, a, 0.2); scene.add(s); }

// ---------- the people ----------
const hooded = createSurvivor(scene, 'hood'), capped = createSurvivor(scene, 'cap');
const workers = ['helmet', 'vest', 'mask', 'helmet', 'vest'].map((k, i) => dressWorker(createShamblerModel(scene, i + 2), k, i + 1));
// The Lullaby, and everything she does: her states are the game's own (js/lullaby.js), acted out on the open road.
const lull = createLullaby(scene), GATE = [-6.6, -5.5], ROAD = [0, -19.6], her = { x: GATE[0], z: GATE[1], home: GATE, mood: 'rock', t: 0, step: 0, lifted: false }, herShadow = shadow(her.x, her.z, 3);
const MOODS = {
  rock: ['Rocking', 'Left alone, she rocks it and sings.'], wander: ['Wandering', 'How you usually meet her: drifting through the fog, singing.'], listen: ['Listening', 'She heard something. The song stops and her head comes up. Stand still.'],
  search: ['Searching', 'She lost you. She circles the spot, feeling about for you.'], hunt: ['Hunting', 'She is coming to where the noise was.'], lock: ['Chasing', 'She has you. In lurches, as fast as you can run.'],
  catch: ['Catches you', 'Two seconds in the air for somebody to save you. Nobody does.'], save: ['A friend saves you', 'A noise somewhere else: she drops you and goes after it.'],
};
function setMood(m) { lull.drop(); if (her.lifted) { me.low = 0; me.pitch = 0.08; her.lifted = false; } if (['hunt', 'lock', 'catch', 'save'].includes(m)) { her.x = 0; her.z = me.z - (m === 'lock' ? 19 : 11); } her.mood = m; her.t = 0; her.step = 0; for (const k in MOODS) $('m-' + k).classList.toggle('on', k === m); if (VIEWS[vi].name === 'The Lullaby') $('look').textContent = MOODS[m][1]; }
for (const k in MOODS) { const b = document.createElement('button'); b.id = 'm-' + k; b.textContent = MOODS[k][0]; b.addEventListener('click', () => setMood(k)); $('moods').append(b); }
// one frame of whatever she's doing: where she goes, which way she faces, the state her body shows
function act(dt) {
  her.t += dt; const dx = me.x - her.x, dz = me.z - her.z, d = Math.hypot(dx, dz) || 1; let speed = 0, mode = 'drift', to = her.home === ROAD ? 0 : PI + 0.12, look = me;
  const walk = (x, z, v) => { const a = x - her.x, b = z - her.z, l = Math.hypot(a, b); if (l < 0.08) return true; speed = Math.min(v, l * 3); her.x += a / l * speed * dt; her.z += b / l * speed * dt; to = Math.atan2(a, b); return false; };
  const next = () => { her.step++; her.t = 0; }, lurch = 5.8 * (0.55 + 0.45 * Math.max(0, Math.sin(clock.elapsedTime * 3)));
  if (her.mood === 'rock') walk(...her.home, 0.8);
  else if (her.mood === 'listen') { mode = her.t % 9 < 1.2 ? 'drift' : 'listen'; }
  else if (her.mood === 'wander' || her.mood === 'search') { const q = her.t * (her.mood === 'wander' ? 0.4 : 0.38), R = her.mood === 'wander' ? [2.0, 3.4] : [1.7, 1.7]; if (her.mood === 'search') mode = 'search'; walk(her.home[0] + Math.sin(q) * R[0], her.home[1] - 1.5 + Math.cos(q) * R[1], 0.95); }
  else if (her.mood === 'hunt' || her.mood === 'lock') {        // comes at you, stops just short, goes back to do it again
    if (her.step === 0) { mode = her.mood; if (d > 2.5) { walk(me.x, me.z, her.mood === 'lock' ? lurch : 2.5); } else next(); } else if (her.step === 1) { mode = her.mood; to = Math.atan2(dx, dz); if (her.t > 2) next(); }
    else if (walk(0, me.z - (her.mood === 'lock' ? 19 : 11), 3.4)) { to = 0; next(); her.step = 0; } }
  else {                                                         // the grab, and how it can end
    if (her.step === 0) { mode = 'lock'; if (d > 1.5) walk(me.x, me.z, lurch); else { lull.grab('me'); her.lifted = true; next(); } }
    else if (her.step === 1) { mode = 'grab'; if (her.mood === 'save' && her.t > 1.5) { lull.drop(); next(); } else if (her.mood === 'catch' && lull.attack && !lull.attack.ate && her.t > 2.2) lull.eat(); else if (!lull.attack) return setMood('rock'); }
    else { mode = 'hunt'; look = { x: -14, z: me.z - 12 }; me.low *= Math.max(0, 1 - dt * 9); if (her.t < 0.3) me.low = Math.min(me.low + dt * 4, 0.8); her.lifted = false; if (walk(-9, me.z - 11, 2.5) || her.t > 5) return setMood('rock'); } }
  if (her.home === GATE) look = null;
  lull.update(dt, clock.elapsedTime, { x: her.x, y: groundY(her.x, her.z), z: her.z, face: to, mode, speed, dist: d, look }); herShadow.position.set(her.x, groundY(her.x, her.z) + 0.045, her.z);
  if (lull.attack) { lull.group.updateMatrixWorld(true); lull.faceWorld(v3); const l = lull.attack.lift || 0, y = groundY(me.x, me.z) + 1.6 + l * 0.72, k = Math.min(1, dt * 7); me.low = -l * 0.72; let a = Math.atan2(-(v3.x - me.x), -(v3.z - me.z)) - me.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); me.yaw += a * k; me.pitch += (Math.atan2(v3.y - y, Math.hypot(v3.x - me.x, v3.z - me.z)) - me.pitch) * k; }
}
// The Forester: the game's own (js/forester.js), standing off the road
const forester = createForester(scene, groundY), WOOD = [-3.3, -31.8], him = { mood: 'stand', t: 0 }, WOODS = {
  stand: ['Standing', 'Off the road, among the trees. It was there all along.'], follow: ['Following', 'It only moves when you aren\'t looking. Turn away for a moment, then look back.'],
  face: ['His face', 'Old birch bark, split and hollow.'], take: ['Takes you', 'You didn\'t go back to the road.'],
};
const atWoods = () => VIEWS[vi].name === 'The Forester', lineUp = () => { const { name, ...v } = VIEWS[vi]; Object.assign(me, { low: 0 }, v); };
function setWoods(m) { him.mood = m; him.t = 0; forester.done(); for (const k in WOODS) $('w-' + k).classList.toggle('on', k === m); if (!atWoods()) return; lineUp(); $('look').textContent = WOODS[m][1]; if (m === 'follow') { me.yaw = 1.5; me.pitch = 0.12; } if (m === 'face' || m === 'take') forester.take(me.x, me.z, -1); }
for (const k in WOODS) { const b = document.createElement('button'); b.id = 'w-' + k; b.textContent = WOODS[k][0]; b.addEventListener('click', () => setWoods(k)); $('woods').append(b); }
function actWoods(dt, t) {
  if (!atWoods()) { forester.root.visible = false; return; } him.t += dt;
  if (forester.taking >= 0) {                                    // up you go, and it looks at you
    forester.update(dt, t, null); const k = forester.taking; me.low = -Math.min(1.7, Math.max(0, k - 0.35) * 2.6); forester.face(v3); const y = groundY(me.x, me.z) + 1.6 - me.low, q = Math.min(1, dt * 9); let a = Math.atan2(-(v3.x - me.x), -(v3.z - me.z)) - me.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); me.yaw += a * q; me.pitch += (Math.atan2(v3.y - y, Math.hypot(v3.x - me.x, v3.z - me.z)) - me.pitch) * q;
    $('dark').style.opacity = him.mood === 'take' ? clamp((k - 1.6) / 0.35) : 0; if (him.mood === 'take' && k > 2.9) { $('dark').style.opacity = 0; setWoods('stand'); } return;
  }
  $('dark').style.opacity = 0; forester.update(dt, t, him.mood === 'follow' ? { x: me.x, z: me.z, yaw: me.yaw, out: -1, m: Math.min(0.84, 0.36 + him.t * 0.03) } : { x: me.x, z: me.z, yaw: me.yaw, m: 0.4, at: WOOD });
}
// who is where: a place, a facing, and for some a stretch they walk up and down
const cast = [
  { p: hooded, x: 1.15, z: -7.6, face: Math.PI + 0.12 }, { p: capped, x: 2.35, z: -7.9, face: Math.PI + 0.38 },
  { p: workers[0], x: -1.0, z: -7.7, face: Math.PI - 0.12, sh: 1 }, { p: workers[1], x: -2.15, z: -8.0, face: Math.PI - 0.3, sh: 1, pose: 'chase' },
  { p: workers[2], x: FACT.x + 1.7, z: -49.5, face: 0.3, sh: 1, walk: 3.2 }, { p: workers[3], x: -1.3, z: -52, face: 0, sh: 1, walk: 5 }, { p: workers[4], x: 0.9, z: -56, face: 0, sh: 1, walk: 6 },
];
cast.forEach((c) => { c.s = shadow(c.x, c.z, 1.25); c.at = c.walk ? r() * c.walk : 0; c.dir = 1; });

// ---------- light, sky, and the looks ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); scene.add(hemi); const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.set(-26, 34, -30); scene.add(sun);
const pt = (c, d, x, y, z) => { const l = new THREE.PointLight(c, 0, d, 1.6); l.position.set(x, y, z); scene.add(l); return l; };
const gateL = pt(0xffb060, 17, 0, 4.6, -3.2), lanternL = pt(0xffa04a, 9, 0, 1, -8), hallL = pt(0xc8d8b0, 11, FACT.x, 2.6, -40.4), roofL = pt(0xb8c4c0, 17, FACT.x + 3.5, 6.2, -53.5);
const torch = new THREE.SpotLight(0xfff0d4, 0, 38, 0.46, 0.8, 1); torch.position.set(0.22, -0.18, 0); torch.target.position.set(0, -0.35, -6); camera.add(torch, torch.target);
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uAmt: { value: 0 }, uT: { value: 0 }, uN: { value: paint(128, 128, (u, v) => { const n = N.fbm(u, v, 4) * 255; return [n, n, n]; }) } };
skyU.uN.value.magFilter = THREE.LinearFilter;
const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 d; uniform vec3 uTop, uHor, uCloud; uniform float uAmt, uT; uniform sampler2D uN;
  void main(){ vec3 v = normalize(d); float h = max(v.y, 0.0); vec2 p = v.xz / (h + 0.18) * 0.16; float n = texture2D(uN, p + vec2(uT, 0.0)).r * 0.6 + texture2D(uN, p * 2.3 - vec2(uT * 1.6, 0.3)).r * 0.4;
    vec3 c = mix(uHor, uTop, smoothstep(0.0, 0.55, h)); c = mix(c, uCloud, smoothstep(0.38, 0.72, n) * uAmt * smoothstep(0.02, 0.22, h)); gl_FragColor = vec4(c, 1.0); }` })); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
const mistM = new THREE.MeshBasicMaterial({ map: TEX.mist(), transparent: true, depthWrite: false }), mists = [];
for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.2), mistM); m.position.set((r() - 0.5) * 50, 0.9 + r() * 0.8, -12 - r() * 55); m.renderOrder = 3; scene.add(m); mists.push(m); }
// colours as hex, numbers as they are: everything here can be blended, so one look can turn into another
const LOOKS = {
  1: { name: 'Day: overcast', fog: 0x989075, near: 9, far: 105, top: 0x6d6756, cloud: 0xb9b092, amt: 0.75, ha: 0xc8c0a4, hg: 0x625843, hi: 1.06, sc: 0xe8dcc0, sun: 0.55, gate: 0, lantern: 0, torch: 0, hall: 0.8, roof: 0.8, win: 0.1, mist: 0.1, sat: 0.86, con: 1.14, lift: 0x04060a, vig: 0.75, shade: 0.8 },
  2: { name: 'Night: black fog, warm light only where people live', fog: 0x0b0f16, near: 3, far: 58, top: 0x05070b, cloud: 0x161c26, amt: 0.6, ha: 0x54647e, hg: 0x15161a, hi: 0.4, sc: 0x7d93b8, sun: 0.16, gate: 1.25, lantern: 1.3, torch: 1.9, hall: 1.2, roof: 0.35, win: 1, mist: 0.05, sat: 0.95, con: 1.08, lift: 0x03050b, vig: 0.9, shade: 0.6 },
  3: { name: 'Fog: certain places, bad weather', fog: 0x73766f, near: 1.5, far: 27, top: 0x676a64, cloud: 0x7d8079, amt: 0.4, ha: 0xa3a69c, hg: 0x4a4a42, hi: 0.86, sc: 0xc8c8bc, sun: 0.12, gate: 0.6, lantern: 0.7, torch: 0, hall: 0.8, roof: 0.6, win: 0.5, mist: 0.42, sat: 0.55, con: 1.1, lift: 0x04060a, vig: 0.85, shade: 0.7 },
};
const HEX = ['fog', 'top', 'cloud', 'ha', 'hg', 'sc', 'lift'], pack = (L) => { const o = {}; for (const k in L) if (k !== 'name') o[k] = HEX.includes(k) ? new THREE.Color(L[k]) : L[k]; return o; };
const PACK = { 1: pack(LOOKS[1]), 2: pack(LOOKS[2]), 3: pack(LOOKS[3]) }, cur = pack(LOOKS[1]);
const ease = (to, k) => { for (const q in cur) if (HEX.includes(q)) cur[q].lerp(to[q], k); else cur[q] = lerp(cur[q], to[q], k); };
let look = 1, passing = null;
const target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);      // (fine depth: the default is so coarse that glass and wall, slab and dirt fight for the same place)
const post = new THREE.ShaderMaterial({ uniforms: { t: { value: target.texture }, sat: { value: 1 }, con: { value: 1 }, vig: { value: 1 }, lift: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D t; uniform float sat, con, vig; uniform vec3 lift; varying vec2 u;
  float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  void main(){ vec3 c = texture2D(t, u).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, sat); c = c * c * (con - 1.0) * 1.6 + c * (2.0 - con) + lift * (1.0 - l);
    c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.8, 0.0));                       // lamps glow, they don't burn out
    vec2 q = u - 0.5; c *= 1.0 - dot(q, q) * vig; c += (b2(gl_FragCoord.xy * 0.5) * 0.25 + b2(gl_FragCoord.xy) - 0.5) / 36.0; c = floor(c * 32.0 + 0.5) / 32.0; gl_FragColor = vec4(c, 1.0); }` });
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
const fog = scene.fog = new THREE.Fog(0, 1, 10);
function applyLook() {
  const c = cur; fog.color.copy(c.fog); fog.near = c.near; fog.far = c.far; skyU.uHor.value.copy(c.fog); skyU.uTop.value.copy(c.top); skyU.uCloud.value.copy(c.cloud); skyU.uAmt.value = c.amt;
  hemi.color.copy(c.ha); hemi.groundColor.copy(c.hg); hemi.intensity = c.hi; sun.color.copy(c.sc); sun.intensity = c.sun; torch.intensity = c.torch; blobM.opacity = c.shade; mistM.opacity = c.mist; mistM.color.copy(c.fog).multiplyScalar(1.15); water.color.copy(c.fog).lerp(c.top, 0.55).multiplyScalar(0.9); shaftM.color.copy(c.fog).multiplyScalar(0.45);
  for (const m of glows) m.emissive.setScalar(c.win); hutM.color.setRGB(0.09 + 0.84 * c.win, 0.09 + 0.5 * c.win, 0.09 + 0.17 * c.win); const g = Math.min(1, c.gate); gateBulb.material.color.setRGB(0.25 + 0.75 * g, 0.24 + 0.56 * g, 0.2 + 0.25 * g);
  const f = Math.min(1, c.lantern); hooded.glass.color.setRGB(0.24 + 0.76 * f, 0.21 + 0.49 * f, 0.16 + 0.14 * f); const u = post.uniforms; u.sat.value = c.sat; u.con.value = c.con; u.vig.value = c.vig; u.lift.value.copy(c.lift);
}
const chip = (id, on) => $(id).classList.toggle('on', on);
function setLook(k, now) { look = k; passing = null; if (now) ease(PACK[k], 1); $('look').textContent = LOOKS[k].name; for (const i of [1, 2, 3]) chip('l' + i, i === k); chip('lt', false); }
const dayPass = () => { passing = 0; $('look').textContent = 'A day passing, sped up'; for (const i of [1, 2, 3]) chip('l' + i, false); chip('lt', true); };
function resize() { const h = 288, w = Math.round(h * innerWidth / innerHeight); renderer.setSize(w, h, false); target.setSize(w, h); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 78 : 60; camera.updateProjectionMatrix(); snap.value.set(w * 0.42, h * 0.42); }
addEventListener('resize', resize);

// ---------- looking and walking ----------
const PI = Math.PI, VIEWS = [
  { name: 'The gate', x: 0.3, z: -13.6, yaw: PI, pitch: 0.12 }, { name: 'The survivors', x: 1.75, z: -9.8, yaw: PI, pitch: -0.08, low: 0.25 }, { name: 'The workers', x: -1.55, z: -10.1, yaw: PI, pitch: 0.06, low: 0.45 },
  { name: 'The Lullaby', x: 0.35, z: -14.9, yaw: 0.06, pitch: 0.08 }, { name: 'The Forester', x: 0.2, z: -26.4, yaw: 0.6, pitch: 0.2 }, { name: 'The road out', x: 0.4, z: -13, yaw: 0.04, pitch: 0.02 }, { name: 'The bus in the birches', x: -6.8, z: -33.5, yaw: 2.35, pitch: 0.03 }, { name: 'Into the works', x: FACT.x - 0.1, z: -26.6, yaw: 0, pitch: 0.02 }, { name: 'The machine hall', x: FACT.x - 0.2, z: -44.6, yaw: -0.3, pitch: 0.05 }, { name: 'Inside the wall', x: 4, z: 3.2, yaw: 2.75, pitch: 0.3 },
];
let vi = 0; const me = { x: 0, z: 0, yaw: 0, pitch: 0 };
const go = (i) => { vi = (i + VIEWS.length) % VIEWS.length; const { name, ...v } = VIEWS[vi]; Object.assign(me, { low: 0 }, v); const on = name === 'The Lullaby'; her.home = on ? ROAD : GATE; her.x = her.home[0]; her.z = her.home[1]; $('moods').classList.toggle('gone', !on); $('woods').classList.toggle('gone', name !== 'The Forester'); $('look').textContent = LOOKS[look].name; setMood('rock'); setWoods('stand'); $('view').textContent = name; $('dark').style.opacity = 0; };
const keys = new Set();
addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); keys.add(k); if (LOOKS[k]) setLook(+k); if (k === 't') dayPass(); if (k === 'v') go(vi + 1); if (k === 'g' && VIEWS[vi].name !== 'The Lullaby') go(VIEWS.findIndex((q) => q.name === 'The Lullaby')); else if (k === 'g') { const q = Object.keys(MOODS); setMood(q[(q.indexOf(her.mood) + 1) % q.length]); } if (k === 'h') $('hud').classList.toggle('gone'); });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
for (const i of [1, 2, 3]) $('l' + i).addEventListener('click', () => setLook(i)); $('lt').addEventListener('click', dayPass); $('next').addEventListener('click', () => go(vi + 1)); $('prev').addEventListener('click', () => go(vi - 1));
const turn = (dx, dy) => { me.yaw -= dx; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - dy)); };
let drag = null; canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') canvas.requestPointerLock?.(); else drag = [e.clientX, e.clientY]; });
addEventListener('pointermove', (e) => { if (document.pointerLockElement === canvas) turn(e.movementX * 0.0024, e.movementY * 0.0024); else if (drag && e.pointerType !== 'mouse') { turn(-(e.clientX - drag[0]) * 0.005, -(e.clientY - drag[1]) * 0.005); drag = [e.clientX, e.clientY]; } });
addEventListener('pointerup', (e) => { if (e.target === canvas) drag = null; }); addEventListener('pointercancel', () => { drag = null; });
const W = $('walk'); for (const n of ['pointerdown']) W.addEventListener(n, (e) => { e.preventDefault(); keys.add('w'); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) W.addEventListener(n, () => keys.delete('w'));

const clock = new THREE.Clock(), v3 = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  if (f || s) { me.low *= 1 - dt * 3; const sp = (keys.has('shift') ? 6 : 2.4) * dt / Math.hypot(f, s); me.x += (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) * sp; me.z += (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) * sp; }
  if (passing !== null) { passing = (passing + dt / 40) % 1; const n = clamp((0.5 - 0.5 * Math.cos(passing * 2 * PI)) * 1.8 - 0.4); ease(PACK[1], 1); ease(PACK[2], n); } else ease(PACK[look], 1 - Math.exp(-dt * 2.6));
  applyLook();
  camera.position.set(me.x, groundY(me.x, me.z) + 1.6 - me.low + (f || s ? Math.sin(t * 7.5) * 0.02 : 0), me.z); camera.rotation.set(0, 0, 0); camera.rotateY(me.yaw); camera.rotateX(me.pitch); sky.position.copy(camera.position); skyU.uT.value = t * 0.0016;
  for (const c of cast) {
    let z = c.z, face = c.face, speed = 0;
    if (c.walk) { speed = 0.55; c.at += c.dir * speed * dt; if (c.at > c.walk) c.dir = -1; if (c.at < 0) c.dir = 1; z += c.at; face = c.dir > 0 ? 0 : PI; }
    const y = c.x > 10 ? 0.05 : groundY(c.x, z); c.p.update(dt, t, { x: c.x, y, z, face, speed, mode: c.pose || (c.walk ? 'chase' : 'idle'), t: 0, hitT: 0, hp: 55 }); c.s.position.z = z;
  }
  act(dt); actWoods(dt, t);
  const fl = Math.sin(t * 23) > 0.72 || Math.sin(t * 3.1) > 0.93 ? 0.2 : 1, fire = 0.93 + Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.03;
  hallL.intensity = cur.hall * fl; for (const l of lamps) l.b.material.color.setScalar(0.25 + 0.65 * fl); roofL.intensity = cur.roof; gateL.intensity = cur.gate; lanternL.intensity = cur.lantern * fire;
  hooded.hand.updateWorldMatrix(true, false); v3.set(0, -0.2, 0.08).applyMatrix4(hooded.hand.matrixWorld); lanternL.position.set(v3.x, v3.y, v3.z - 0.18);
  mists.forEach((m, i) => { m.position.x += dt * (0.18 + i % 3 * 0.1); if (m.position.x > 28) m.position.x = -28; m.rotation.y = me.yaw; });
  renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(postScene, postCam); requestAnimationFrame(frame);
}
resize(); setLook(1, true); go(VIEWS.findIndex((q) => q.name === 'The Forester'));      // (the newest arrival first)
 frame();
if (new URLSearchParams(location.search).has('debug')) window.__st = { setWoods, forester, info: renderer.info, setMood, lull, her, setLook: (k) => setLook(k, true), go, me, cast, dayPass };
