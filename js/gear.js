// What the gear looks like: weapons (the same model in your own hands and in a friend's), and little pictures of
// every item for the pack. Weapons stand up +y from the grip, their edge towards -z.
import * as THREE from 'three';
import { TEX, mat, blockGeo, loft, paint, mottled } from './art.js';
import { shapeOf, ITEMS } from './items.js';

let G = null;
const kit = () => G || (G = {
  rust: mat({ map: TEX.rust(12), color: 0xb4b8b8, vertexColors: true }), haft: mat({ map: TEX.planks(), color: 0xd8c0a0, vertexColors: true }), steel: mat({ color: 0xa8aaa4, vertexColors: true }), dull: mat({ color: 0x5c5e5a, vertexColors: true }), red: mat({ map: paint(32, 32, mottled(0x8a2018, { seed: 46, amt: 0.35 })), vertexColors: true }), blue: mat({ map: paint(32, 32, mottled(0x3a5468, { seed: 47, amt: 0.4 })), vertexColors: true }),
  wrap: mat({ map: paint(32, 32, (u, v, x, y) => ((x + y * 2) & 7) < 1 ? [24, 20, 16] : [66, 56, 44]), vertexColors: true }), dark: mat({ color: 0x24201c, vertexColors: true }),
});
export function weaponModel(kind) {
  const M = kit(), g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; }, rod = (y0, y1, r, m, s = 7) => add(loft([[y0, r, r], [y1, r, r]], { sides: s, box: 1, shade: 0 }), m);
  if (kind === 'knife') { rod(-0.07, 0.06, 0.02, M.haft, 6); add(loft([[0.06, 0.004, 0.026, 0, -0.006], [0.2, 0.004, 0.026, 0, -0.006], [0.29, 0.003, 0.014, 0, 0.004], [0.32, 0.001, 0.002, 0, 0.012]], { sides: 6, shade: 0 }), M.steel); add(blockGeo(0.02, 0.02, 0.06, 1, { ao: 0 }), M.dull, 0, 0.065, 0); return g; }
  if (kind === 'crowbar') { rod(-0.09, 0.62, 0.019, M.blue, 6); add(loft([[0, 0.019, 0.019], [0.07, 0.019, 0.019], [0.13, 0.026, 0.008]], { sides: 6, box: 1, shade: 0 }), M.blue, 0, 0.6, 0, -0.75); add(loft([[0, 0.019, 0.019], [0.08, 0.019, 0.019], [0.15, 0.028, 0.006]], { sides: 6, box: 1, shade: 0 }), M.dull, 0, 0.66, -0.055, -1.9); }
  else if (kind === 'sledge') { rod(-0.12, 0.86, 0.022, M.haft); add(blockGeo(0.11, 0.13, 0.28, 1, { ao: 0 }), M.dull, 0, 0.8, 0); for (const s of [-1, 1]) add(blockGeo(0.095, 0.115, 0.03, 1, { ao: 0 }), M.steel, 0, 0.8, s * 0.15); }
  else if (kind === 'axe') { rod(-0.09, 0.69, 0.02, M.haft); add(loft([[-0.075, 0.012, 0.13, 0, -0.07], [0.075, 0.012, 0.11, 0, -0.06]], { sides: 6, box: 0.4, shade: 0 }), M.red, 0, 0.61, 0); add(loft([[-0.09, 0.006, 0.012], [0.09, 0.006, 0.012]], { sides: 4, shade: 0 }), M.steel, 0, 0.61, -0.2); add(blockGeo(0.03, 0.05, 0.09, 1, { ao: 0 }), M.red, 0, 0.61, 0.06); }
  else { add(loft([[-0.075, 0.026, 0.026], [0.61, 0.026, 0.026], [0.615, 0.036, 0.036], [0.675, 0.036, 0.036]], { sides: 7, box: 1, shade: 0 }), M.rust); }
  rod(-0.11, 0.07, kind === 'pipe' ? 0.034 : 0.028, M.wrap); return g;
}

// ---------- pictures: 16 pixels to a square, drawn lying the way ITEMS has them ----------
const DRAW = {
  food: (r) => { r('#5e2a20', 3, 3, 10, 11); r('#8a3e2c', 4, 3, 3, 11); r('#c8b888', 3, 6, 10, 4); r('#b0ada0', 3, 2, 10, 2); r('#76736a', 3, 13, 10, 1); },
  supplies: (r) => { r('#5c4830', 1, 3, 30, 11); r('#7c6242', 2, 4, 28, 2); r('#7c6242', 2, 8, 28, 2); r('#3c2e1e', 6, 3, 2, 11); r('#3c2e1e', 24, 3, 2, 11); r('#b89a40', 13, 5, 6, 6); r('#1c1812', 14, 6, 2, 4); },
  bandage: (r) => { r('#d8d2be', 3, 4, 10, 9); r('#f0ead6', 4, 4, 5, 9); r('#a8a08a', 11, 6, 2, 7); r('#4f8a5c', 6, 7, 4, 2); r('#4f8a5c', 7, 6, 2, 4); },
  stones: (r, n) => { const s = [[2, 9, 6, 5], [8, 8, 6, 6], [5, 3, 6, 5]]; for (const [x, y, w, h] of s.slice(0, n)) { r('#6c6c62', x, y, w, h); r('#95958a', x + 1, y, w - 3, 2); r('#44443c', x, y + h - 1, w, 1); } },
  pipe: (r) => { r('#6a4a36', 2, 6, 44, 5); r('#93705a', 2, 6, 44, 2); r('#4a3226', 38, 5, 8, 7); r('#2c241c', 4, 6, 10, 5); },
  knife: (r) => { r('#5a4028', 2, 7, 10, 4); r('#b4b6b0', 12, 6, 14, 5); r('#d8dad4', 12, 6, 16, 2); r('#b4b6b0', 26, 7, 4, 2); },
  crowbar: (r) => { r('#3a5468', 6, 5, 40, 4); r('#5c7e98', 6, 5, 40, 1); r('#3a5468', 4, 7, 4, 16); r('#5c7e98', 4, 7, 1, 16); r('#a8aaa4', 4, 23, 5, 6); r('#a8aaa4', 44, 4, 3, 4); },
  axe: (r) => { r('#8a6844', 6, 5, 41, 4); r('#ae8a60', 6, 5, 41, 1); r('#8a2018', 5, 3, 13, 18); r('#ae3a2c', 5, 3, 13, 3); r('#c8cac4', 3, 21, 17, 5); r('#8a2018', 4, 18, 15, 4); },
  sledge: (r) => { r('#8a6844', 22, 14, 5, 33); r('#ae8a60', 22, 14, 1, 33); r('#5c5e5a', 5, 3, 38, 12); r('#86887f', 5, 3, 38, 3); r('#a8aaa4', 3, 4, 4, 10); r('#a8aaa4', 41, 4, 4, 10); },
  quilt: (r) => { r('#4e5a44', 6, 4, 20, 25); r('#4e5a44', 2, 6, 5, 17); r('#4e5a44', 25, 6, 5, 17); for (let y = 8; y < 29; y += 5) r('#343e2e', 3, y, 26, 1); r('#6c7a5e', 7, 4, 4, 24); r('#20241c', 16, 4, 1, 25); },
  vest: (r) => { r('#4c5034', 4, 4, 24, 40); r('#1a1c14', 11, 2, 10, 9); r('#666c48', 5, 6, 5, 36); for (const y of [18, 31]) for (const x of [5, 17]) { r('#5c6240', x, y, 10, 10); r('#34381f', x, y, 10, 2); } r('#20221a', 15, 11, 2, 33); },
  plate: (r) => { r('#5c5650', 3, 3, 42, 28); r('#7e776e', 5, 5, 18, 24); r('#6c4632', 25, 5, 18, 24); r('#8c5c42', 25, 5, 18, 4); r('#5c5650', 17, 30, 14, 15); r('#7e776e', 18, 31, 12, 12); for (const [x, y] of [[6, 7], [20, 7], [27, 7], [40, 7], [6, 26], [40, 26]]) r('#c0bcae', x, y, 2, 2); },
  felt: (r) => { for (const x of [2, 17]) { r('#6a6256', x, 3, 7, 9); r('#6a6256', x, 9, 13, 5); r('#8a8172', x, 3, 7, 2); r('#38322a', x, 13, 13, 1); } },
  satchel: (r) => { r('#5a3c28', 3, 9, 26, 19); r('#74503a', 3, 8, 26, 9); r('#2c1c12', 3, 17, 26, 1); r('#b89a5a', 9, 15, 3, 5); r('#b89a5a', 20, 15, 3, 5); r('#3c281a', 5, 3, 2, 6); r('#3c281a', 25, 3, 2, 6); r('#3c281a', 6, 2, 20, 2); },
  ruck: (r) => { r('#54563c', 6, 4, 36, 25); r('#6e7150', 6, 4, 36, 9); r('#34361f', 6, 13, 36, 1); r('#64663f', 4, 16, 9, 12); r('#64663f', 35, 16, 9, 12); r('#20210f', 17, 4, 2, 25); r('#20210f', 29, 4, 2, 25); r('#a89a68', 16, 13, 4, 3); r('#a89a68', 28, 13, 4, 3); },
  frame: (r) => { r('#8a8c86', 5, 3, 2, 43); r('#8a8c86', 41, 3, 2, 43); r('#5c5338', 9, 12, 30, 31); r('#776d4c', 9, 12, 30, 8); r('#7a4a34', 6, 4, 36, 8); r('#1e180c', 14, 3, 2, 40); r('#1e180c', 32, 3, 2, 40); r('#6e6444', 12, 28, 24, 12); },
  clock: (r) => { r('#8a8c86', 3, 1, 4, 3); r('#8a8c86', 9, 1, 4, 3); r('#7a3a2c', 2, 4, 12, 10); r('#d8d2be', 4, 5, 8, 8); r('#1c1812', 7, 6, 1, 4); r('#1c1812', 7, 9, 3, 1); r('#4a221a', 3, 14, 2, 2); r('#4a221a', 11, 14, 2, 2); },
  flask: (r) => { r('#b0b2ac', 5, 2, 6, 6); r('#d0d2cc', 5, 2, 2, 6); r('#3a5a4a', 3, 8, 10, 22); r('#5a8068', 4, 8, 3, 22); r('#b0b2ac', 3, 8, 10, 1); r('#22362c', 3, 29, 10, 1); },
};
const cache = new Map();
// a canvas with the item's picture on it, turned r quarters
export function icon(kind, r = 0, n = 1) {
  const key = kind + (r & 3) + (ITEMS[kind].stack ? n : ''); if (cache.has(key)) return cache.get(key);
  const S = shapeOf(kind, 0), c = document.createElement('canvas'); c.width = S.w * 16; c.height = S.h * 16; const g = c.getContext('2d'); DRAW[kind]((col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, n);
  let out = c; for (let i = 0; i < (r & 3); i++) { const q = document.createElement('canvas'); q.width = out.height; q.height = out.width; const h = q.getContext('2d'); h.translate(q.width, 0); h.rotate(Math.PI / 2); h.drawImage(out, 0, 0); out = q; }
  const url = out.toDataURL(); cache.set(key, url); return url;
}
