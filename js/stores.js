// Things to search that belong where they stand: a fridge in the farmhouse, lockers at the works, a car's boot.
// Each kind has its look, how long it takes, and what's likely in it: food, supplies, or gear (bandages, stones).
//   STORES[kind]                      the table; fill(kind, rand) → ['food', 'bandage', ...]
//   buildStore(K, kind, x, z, ry, y)  → { kind, x, z, at: {x, z}, group, open(k), show(n) }   (at: where you stand)
// open(k): 0 shut .. 1 open. show(n): how many of its things are left to see.
import * as THREE from 'three';
import { blockGeo, loft, paint, mottled, mat, card } from './art.js';

export const STORES = {        // w, h, d in metres; solid: you can't walk through it
  fridge:   { name: 'the fridge',            time: [2.5, 3.5], n: [2, 4], in: { food: 9, supplies: 1 },                w: 0.64, h: 1.35, d: 0.6 },
  pantry:   { name: 'the pantry shelves',    time: [2.5, 4],   n: [3, 5], in: { food: 7, supplies: 3, flask: 0.6, knife: 0.4 },                w: 1.3, h: 1.75, d: 0.36 },
  rack:     { name: 'the shelving',          time: [3.5, 5],   n: [3, 5], in: { supplies: 9, stones: 1, crowbar: 0.8, sledge: 0.5 },              w: 1.6, h: 1.95, d: 0.46 },
  locker:   { name: 'the lockers',           time: [2.5, 4],   n: [2, 4], in: { supplies: 5, bandage: 3, food: 2, quilt: 0.9, felt: 0.6, knife: 0.4 },    w: 0.84, h: 1.8, d: 0.46 },
  drawers:  { name: 'the drawers',           time: [2, 3],     n: [1, 3], in: { supplies: 6, food: 2, bandage: 2, knife: 0.8, clock: 1.2 },    w: 0.55, h: 0.74, d: 0.5 },
  medbox:   { name: 'the medicine cabinet',  time: [1.5, 2.5], n: [2, 3], in: { bandage: 8, supplies: 2 },             w: 0.52, h: 0.6, d: 0.2, hung: 1.3 },
  toolbox:  { name: 'the toolbox',           time: [1.5, 2.5], n: [2, 3], in: { supplies: 8, crowbar: 1.2, knife: 0.4 },                         w: 0.6, h: 0.28, d: 0.3 },
  suitcase: { name: 'the suitcase',          time: [1.5, 2.5], n: [1, 3], in: { supplies: 4, food: 3, bandage: 3, felt: 0.8, flask: 0.7, clock: 0.9 },    w: 0.72, h: 0.22, d: 0.48 },
  crate:    { name: 'the army crate',        time: [3, 4.5],   n: [3, 5], in: { supplies: 6, food: 2, bandage: 2, vest: 1, ruck: 0.5 },    w: 1.0, h: 0.46, d: 0.52 },
  rucksack: { name: 'the rucksack',          time: [2, 3],     n: [2, 4], in: { food: 4, supplies: 2, bandage: 3, stones: 1, ruck: 1, flask: 1 }, w: 0.42, h: 0.55, d: 0.34 },
  boot:     { name: 'the car boot',          time: [2, 3.5],   n: [1, 4], in: { supplies: 5, food: 3, bandage: 2, crowbar: 0.8, sledge: 0.4, frame: 0.3 },    w: 1.24, h: 0.3, d: 0.72, free: true },
};
export function fill(kind, rand) {
  const S = STORES[kind], n = S.n[0] + Math.floor(rand() * (S.n[1] - S.n[0] + 1)), all = Object.entries(S.in), sum = all.reduce((a, [, v]) => a + v, 0);
  return Array.from({ length: n }, () => { let x = rand() * sum; for (const [k, v] of all) if ((x -= v) <= 0) return k; return all[0][0]; });
}

let P = null;                                                                   // shared shapes and paints, made once
const parts = (M) => P || (P = {
  long: loft([[-0.2, 0.014, 0.014], [0.2, 0.014, 0.014]], { sides: 6, box: 1, shade: 0 }), folded: blockGeo(0.24, 0.07, 0.18, 0.5, { ao: 0 }), tin: loft([[-0.055, 0.045, 0.045], [0.055, 0.045, 0.045]], { sides: 8, box: 1, shade: 0.1 }), jar: loft([[-0.07, 0.045, 0.045], [0.04, 0.045, 0.045], [0.06, 0.03, 0.03], [0.075, 0.034, 0.034]], { sides: 8, box: 1, shade: 0.1 }), loaf: loft([[-0.11, 0.04, 0.035], [-0.08, 0.06, 0.05], [0.08, 0.06, 0.05], [0.11, 0.04, 0.035]], { sides: 7 }),
  roll: loft([[-0.04, 0.05, 0.05], [0.04, 0.05, 0.05]], { sides: 8, box: 1, shade: 0 }), box: blockGeo(0.17, 0.11, 0.12, 0.5, { ao: 0 }), coil: (() => { const t = new THREE.TorusGeometry(0.07, 0.022, 5, 10); t.setAttribute('color', new THREE.Float32BufferAttribute(new Array(t.attributes.position.count * 3).fill(1), 3)); return t; })(), cell: blockGeo(0.09, 0.13, 0.07, 0.5, { ao: 0 }), stone: loft([[-0.05, 0.03, 0.03], [-0.02, 0.07, 0.06], [0.03, 0.06, 0.065], [0.05, 0.02, 0.02]], { sides: 6, box: 1 }),
  bread: mat({ color: 0xa87a44, vertexColors: true }), pickle: mat({ color: 0x6a7a3c, vertexColors: true }), beet: mat({ color: 0x6a2434, vertexColors: true }), copper: mat({ color: 0x9a5a34, vertexColors: true }),
  enamel: mat({ map: paint(64, 64, mottled(0xc4c4b4, { seed: 101, amt: 0.12 }), (g) => { for (const [x, y, s] of [[4, 50, 9], [52, 56, 7], [58, 6, 5]]) { g.fillStyle = 'rgba(110,62,34,0.7)'; g.fillRect(x, y, s, s * 0.7); } }), vertexColors: true }),
  hide: mat({ map: paint(64, 64, mottled(0x5a3c28, { seed: 102, amt: 0.35 }), (g) => { g.fillStyle = 'rgba(20,14,10,0.7)'; g.fillRect(0, 0, 64, 2); g.fillRect(14, 0, 4, 64); g.fillRect(46, 0, 4, 64); g.fillStyle = '#a89a68'; g.fillRect(14, 30, 4, 4); g.fillRect(46, 30, 4, 4); }), vertexColors: true }),
  canvas: mat({ map: paint(64, 64, mottled(0x54563c, { seed: 103, amt: 0.35 }), (g) => { g.fillStyle = 'rgba(16,14,8,0.6)'; g.fillRect(12, 0, 4, 64); g.fillRect(48, 0, 4, 64); g.fillRect(0, 40, 64, 1); }), vertexColors: true }),
  cross: paint(32, 32, null, (g) => { g.fillStyle = '#4f8a5c'; g.fillRect(12, 5, 8, 22); g.fillRect(5, 12, 22, 8); }, { card: true }), M,
});

export function buildStore(K, kind, x, z, ry = 0, y = 0, tint = null) {
  const S = STORES[kind], { w, h, d } = S, { M, scene } = K, Q = parts(M), g = new THREE.Group(), base = y + (S.hung || 0); g.position.set(x, base, z); g.rotation.y = ry; scene.add(g);
  const b = (into, X, Y, Z, a, c, e, m, tile = 1) => { const o = new THREE.Mesh(blockGeo(a, c, e, tile, { ao: 0 }), m); o.position.set(X, Y, Z); into.add(o); return o; };
  const hinge = (X, Y, Z) => { const q = new THREE.Group(); q.position.set(X, Y, Z); g.add(q); return q; };
  // an open box: everything but its front (or its top), with a dark inside
  const shell = (m, t, top) => { b(g, 0, t / 2, 0, w, t, d, m); if (!top) { b(g, 0, h - t / 2, 0, w, t, d, m); b(g, 0, h / 2, -d / 2 + t / 2, w, h, t, m); } else for (const s of [-1, 1]) b(g, 0, h / 2, s * (d / 2 - t / 2), w, h, t, m); for (const s of [-1, 1]) b(g, s * (w / 2 - t / 2), h / 2, 0, t, h, d, m); };
  let slots = [], move = () => {};
  if (kind === 'fridge') {
    shell(Q.enamel, 0.05); for (const q of [0.45, 0.85]) b(g, 0, q, 0, w - 0.1, 0.02, d - 0.12, M.steel); const D = hinge(-w / 2, 0, d / 2 + 0.03); b(D, w / 2, h / 2, 0, w, h - 0.02, 0.06, Q.enamel); b(D, w - 0.07, h * 0.62, 0.05, 0.03, 0.22, 0.04, M.steel); move = (k) => { D.rotation.y = -k * 1.75; };
    slots = [[-0.16, 0.53, 0.05], [0.1, 0.53, 0.1], [-0.08, 0.93, 0.08], [0.16, 0.12, 0.05]];
  } else if (kind === 'pantry' || kind === 'rack') {
    const steel = kind === 'rack', m = steel ? M.steel : M.planks, levels = steel ? [0.15, 0.7, 1.25, 1.8] : [0.12, 0.62, 1.12, 1.62]; for (const q of levels) b(g, 0, q, 0, w, 0.035, d, m, 1.5); for (const s of [-1, 1]) if (steel) for (const e of [-1, 1]) b(g, s * (w / 2 - 0.02), h / 2, e * (d / 2 - 0.02), 0.04, h, 0.04, M.rust); else b(g, s * (w / 2), h / 2, 0, 0.04, h, d, m, 1.5); if (!steel) b(g, 0, h / 2, -d / 2, w, h, 0.02, m, 1.5);
    // what nobody wants: it stays when the rest is gone
    for (let i = 0; i < 5; i++) { const o = new THREE.Mesh([Q.jar, Q.tin, Q.box][i % 3], [M.dark, M.rust, M.cloth][i % 3]); o.position.set(-w / 2 + 0.16 + i * w * 0.18, levels[(i * 2 + 1) % 3] + (i % 3 === 1 ? 0.065 : 0.08), -d * 0.22); o.rotation.set(0, i, i === 1 ? 1.5 : 0); g.add(o); }
    slots = [[-w * 0.3, levels[2] + 0.09, 0.06], [w * 0.12, levels[2] + 0.09, 0.08], [w * 0.32, levels[1] + 0.09, 0.06], [-w * 0.1, levels[1] + 0.09, 0.08], [-w * 0.32, levels[1] + 0.09, 0.02]];
  } else if (kind === 'locker') {
    shell(M.green, 0.03); b(g, 0, h / 2, 0, 0.03, h, d, M.green); for (const s of [-1, 1]) b(g, s * w / 4, 1.35, 0, w / 2 - 0.05, 0.02, d - 0.05, M.steel); const Ds = [-1, 1].map((s) => { const D = hinge(s * w / 2, 0, d / 2 + 0.01); b(D, -s * w / 4, h / 2, 0, w / 2 - 0.01, h - 0.02, 0.025, M.green); for (const q of [1.5, 1.56, 1.62]) b(D, -s * w / 4, q, 0.014, 0.2, 0.02, 0.005, M.dark); b(D, -s * (w / 2 - 0.06), 0.95, 0.03, 0.02, 0.12, 0.03, M.steel); return [D, s]; });
    b(g, w / 4, 0.95, -0.05, 0.3, 0.7, 0.08, M.cloth); move = (k) => { for (const [D, s] of Ds) D.rotation.y = s * k * (s > 0 ? 1.9 : 1.5); }; slots = [[-0.2, 1.43, 0.05], [0.2, 1.43, 0.06], [-0.22, 0.12, 0.06], [0.16, 0.12, 0.08]];
  } else if (kind === 'drawers') {
    shell(M.planks, 0.03); const Ds = [0.13, 0.37, 0.6].map((q, i) => { const D = hinge(0, q, 0); b(D, 0, 0, d / 2, w - 0.05, 0.2, 0.03, M.planks); b(D, 0, 0, d / 2 + 0.03, 0.12, 0.025, 0.03, M.steel); b(D, 0, -0.08, 0, w - 0.1, 0.015, d - 0.06, M.planks); return [D, i]; }); move = (k) => { for (const [D, i] of Ds) D.position.z = Math.max(0, Math.min(1, k * 1.6 - i * 0.25)) * (0.18 + i * 0.07); }; slots = [[-0.12, 0.6, 0.3, 2], [0.12, 0.6, 0.32, 2], [0, 0.36, 0.26, 1]];
    slots.forEach((q) => { q.in = Ds[q[3]][0]; q[1] -= q.in.position.y; q[2] -= 0.2; q[1] -= 0.01; });
  } else if (kind === 'medbox') {
    shell(Q.enamel, 0.025); b(g, 0, h * 0.5, 0, w - 0.05, 0.015, d - 0.03, M.steel); const D = hinge(-w / 2, 0, d / 2 + 0.012); b(D, w / 2, h / 2, 0, w, h, 0.022, Q.enamel); const c = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), card(Q.cross)); c.position.set(w / 2, h * 0.55, 0.014); D.add(c); move = (k) => { D.rotation.y = -k * 2.1; }; slots = [[-0.13, 0.36, 0.01], [0.1, 0.36, 0.01], [0, 0.08, 0.01]];
  } else if (kind === 'boot') {
    b(g, 0, 0.02, 0, w, 0.03, d, M.dark); for (const s of [-1, 1]) b(g, s * w / 2, 0.02, 0, 0.03, 0.09, d, M.rust); const D = hinge(0, 0.08, -d / 2), lid = b(D, 0, 0, d / 2, w + 0.04, 0.035, d + 0.04, tint || M.rust); lid.geometry.attributes.color.needsUpdate = true; move = (k) => { D.rotation.x = -0.05 - k * 1.25; }; slots = [[-0.35, 0.1, 0.05], [0.05, 0.1, 0.12], [0.35, 0.1, -0.05], [-0.1, 0.1, -0.18]];
  } else if (kind === 'rucksack') {
    const bag = new THREE.Mesh(loft([[0, 0.18, 0.13], [0.08, 0.21, 0.16], [0.34, 0.2, 0.15], [0.45, 0.17, 0.12]], { sides: 9, box: 0.6 }), Q.canvas); bag.rotation.x = -0.12; g.add(bag); for (const s of [-1, 1]) b(g, s * 0.12, 0.17, 0.17, 0.13, 0.16, 0.06, Q.canvas); const top = new THREE.Mesh(loft([[-0.02, 0.165, 0.115], [0, 0.16, 0.11]], { sides: 9, box: 0.6 }), M.dark); top.position.set(0, 0.455, -0.055); g.add(top); const D = hinge(0, 0.47, -0.17); b(D, 0, 0, 0.14, 0.36, 0.035, 0.3, Q.canvas); const r = new THREE.Mesh(Q.roll, M.cloth); r.scale.set(1.5, 4.4, 1.5); r.rotation.z = Math.PI / 2; r.position.set(0, 0.05, 0.1); D.add(r); move = (k) => { D.rotation.x = 0.12 - k * 2.0; }; slots = [[-0.07, 0.49, -0.02], [0.08, 0.49, -0.04], [0.26, 0.07, 0.16], [-0.28, 0.07, 0.12]];
  } else {                                                                      // toolbox, suitcase, crate: a box with a lid
    const m = kind === 'toolbox' ? M.red : kind === 'suitcase' ? Q.hide : M.green, t = kind === 'crate' ? 0.04 : 0.02; shell(m, t, true); const D = hinge(0, h, -d / 2); b(D, 0, 0.02, d / 2, w + 0.02, kind === 'suitcase' ? 0.07 : 0.045, d + 0.02, m); if (kind === 'crate') { for (const s of [-1, 1]) { b(g, s * w * 0.32, h / 2, 0, 0.06, h + 0.01, d + 0.03, M.rust); b(g, s * (w / 2 + 0.03), h * 0.6, 0, 0.05, 0.05, 0.24, M.planks); b(D, s * w * 0.32, 0.03, d / 2, 0.06, 0.05, d + 0.04, M.rust); } } else b(kind === 'toolbox' ? D : g, 0, kind === 'toolbox' ? 0.08 : h * 0.55, kind === 'toolbox' ? d / 2 : d / 2 + 0.03, 0.2, 0.025, 0.04, M.steel);
    move = (k) => { D.rotation.x = -k * 1.9; }; slots = [[-w * 0.28, h * 0.72, 0.02], [w * 0.05, h * 0.72, 0.05], [w * 0.3, h * 0.72, -0.02], [-w * 0.1, h * 0.72, -0.08], [w * 0.16, h * 0.72, -0.1]];
  }
  if (!S.hung && !S.free) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), K.air.blobM); sh.scale.set(w + 0.6, 1, d + 0.6); sh.position.y = 0.04; sh.renderOrder = 1; g.add(sh); }
  if (!S.free && h > 0.4 && kind !== 'rucksack' && !S.hung) { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), a = (w * c + d * s) / 2, e = (w * s + d * c) / 2; K.solid(x - a, x + a, z - e, z + e, y + h, y); }
  move(0); const things = [], bare = kind === 'rack' || kind === 'pantry' || kind === 'rucksack'; let k0 = 0, left = 99;
  const see = () => things.forEach((o, i) => { o.visible = i >= things.all - left && (bare || k0 > 0.15); });            // (nothing shows through a shut lid)
  return { kind, x, z, at: { x: x + Math.sin(ry) * (d / 2 + 0.35), z: z + Math.cos(ry) * (d / 2 + 0.35) }, group: g, open(k) { k0 = k; move(k); see(); },
    stock(items) { items.slice(0, slots.length).forEach((it, i) => { const [m, q] = it === 'food' ? [[Q.tin, M.red], [Q.jar, Q.pickle], [Q.loaf, Q.bread], [Q.jar, Q.beet]][(i * 3 + Math.abs(x | 0)) % 4] : it === 'bandage' ? [Q.roll, M.white] : it === 'stones' ? [Q.stone, M.concrete] : ['pipe', 'knife', 'crowbar', 'axe', 'sledge'].includes(it) ? [Q.long, M.rust] : it === 'clock' || it === 'flask' ? [Q.cell, it === 'clock' ? M.red : M.green] : it !== 'supplies' ? [Q.folded, it === 'vest' || it === 'ruck' ? Q.canvas : M.cloth] : [[Q.box, M.planks], [Q.coil, Q.copper], [Q.cell, M.hazard], [Q.box, M.blue]][(i * 5 + Math.abs(z | 0)) % 4]; const o = new THREE.Mesh(m, q), s = slots[i]; o.position.set(s[0], s[1], s[2]); if (m === Q.coil) o.rotation.x = Math.PI / 2; else if (m === Q.loaf || m === Q.roll || m === Q.long) o.rotation.z = Math.PI / 2; else o.rotation.y = i * 1.3; (s.in || g).add(o); things.push(o); }); things.all = items.length; see(); },
    show(n) { left = n; see(); } };
}
