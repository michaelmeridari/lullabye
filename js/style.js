// Lullabye: style test. One stretch of the new setting (a walled town in a fictional post-Soviet-inspired region,
// the 1990s, after the grid failed) in three looks to walk round and pick from. Nothing here is the game: it's a
// sketch of how the game could look. Keys: 1 2 3 the looks, V next viewpoint, WASD + mouse walk, Shift faster.
import * as THREE from 'three';
import { createShamblerModel } from './shambler-model.js';
import { createLullabyModel } from './lullaby-model.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 400);

// ---------- textures: drawn small, shown blocky ----------
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const tex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return t;
};
const noise = (g, w, h, base, spread, n = w * h / 2) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = (rnd() - 0.5) * spread; g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`; g.fillRect(rnd() * w | 0, rnd() * h | 0, 1 + (rnd() * 2 | 0), 1); }
};
const stains = (g, w, h, colour, n) => { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h * 0.5; g.fillStyle = colour; g.fillRect(x | 0, y | 0, 1 + rnd() * 2 | 0, (h - y) * rnd() | 0); } };
const T = {
  concrete: (rx, ry) => tex(64, 64, (g, w, h) => {
    noise(g, w, h, '#8a877e', 0.18);
    stains(g, w, h, 'rgba(40,38,30,0.18)', 10); stains(g, w, h, 'rgba(110,70,40,0.12)', 4);
    g.fillStyle = 'rgba(30,30,28,0.55)'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);   // panel seams
  }, rx, ry),
  // a block of flats: 4 windows a tile, the tile repeated. Returns the wall and a glow map of its lit windows.
  flats: (cols, rows, lit) => {
    const W = 32 * cols, H = 32 * rows, on = [];
    const map = tex(W, H, (g) => {
      noise(g, W, H, '#7e7b72', 0.15); stains(g, W, H, 'rgba(30,30,25,0.2)', 6 * cols);
      g.fillStyle = 'rgba(30,30,28,0.5)'; for (let x = 0; x < W; x += 32) g.fillRect(x, 0, 1, H); for (let y = 0; y < H; y += 32) g.fillRect(0, y, W, 1);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const o = lit && rnd() < lit; if (o) on.push([x, y]);
        g.fillStyle = o ? '#c89050' : rnd() < 0.3 ? '#0c0c0c' : '#23272a'; g.fillRect(8 + x * 32, 8 + y * 32, 16, 14);
        g.fillStyle = 'rgba(200,200,190,0.25)'; g.fillRect(8 + x * 32, 22 + y * 32, 16, 2);
      }
    });
    const emis = tex(W, H, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8a050'; for (const [x, y] of on) g.fillRect(9 + x * 32, 9 + y * 32, 14, 12); });
    return { map, emis };
  },
  rust: (rx, ry) => tex(32, 32, (g, w, h) => { noise(g, w, h, '#6a4a34', 0.3); for (let i = 0; i < 40; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(140,80,40,0.5)' : 'rgba(60,55,50,0.5)'; g.fillRect(rnd() * w | 0, rnd() * h | 0, 2 + rnd() * 5 | 0, 1 + rnd() * 3 | 0); } }, rx, ry),
  corrugated: (rx, ry) => tex(32, 32, (g, w, h) => { noise(g, w, h, '#5e5a52', 0.2); for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 1, h); } for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(130,70,35,0.5)'; g.fillRect(rnd() * w | 0, rnd() * h | 0, 2, 2 + rnd() * 8 | 0); } }, rx, ry),
  asphalt: (rx, ry) => tex(64, 64, (g, w, h) => { noise(g, w, h, '#3c3b38', 0.25, w * h); g.strokeStyle = 'rgba(15,15,12,0.7)'; for (let i = 0; i < 5; i++) { g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 14; y += (rnd() - 0.5) * 14; g.lineTo(x, y); } g.stroke(); } }, rx, ry),
  ground: (rx, ry) => tex(64, 64, (g, w, h) => { noise(g, w, h, '#4c4a38', 0.25, w * h); for (let i = 0; i < 90; i++) { g.fillStyle = rnd() < 0.6 ? 'rgba(90,88,55,0.6)' : 'rgba(60,45,35,0.5)'; g.fillRect(rnd() * w | 0, rnd() * h | 0, 1, 2 + rnd() * 3 | 0); } }, rx, ry),
  birch: () => tex(16, 64, (g, w, h) => { noise(g, w, h, '#c8c4b6', 0.15); for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(20,20,18,0.85)'; g.fillRect(rnd() * w | 0, rnd() * h | 0, 2 + rnd() * 5 | 0, 1); } }, 1, 2),
  pine: () => tex(32, 32, (g, w, h) => { noise(g, w, h, '#1f2a20', 0.3, w * h); }),
  leaves: () => tex(32, 32, (g, w, h) => { noise(g, w, h, '#4a5030', 0.4, w * h); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(140,120,50,0.5)'; g.fillRect(rnd() * w | 0, rnd() * h | 0, 2, 2); } }),
  planks: (rx, ry) => tex(32, 32, (g, w, h) => { noise(g, w, h, '#4e4030', 0.25); for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, y, w, 1); } }, rx, ry),
  bus: () => tex(64, 32, (g, w, h) => {
    noise(g, w, h, '#b8a060', 0.15); g.fillStyle = '#7a3a28'; g.fillRect(0, 22, w, 4);              // faded paint, a stripe
    for (let x = 4; x < w - 4; x += 10) { g.fillStyle = '#1a1c1c'; g.fillRect(x, 5, 8, 10); }       // windows
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(110,60,30,0.6)'; g.fillRect(rnd() * w | 0, 14 + rnd() * 18 | 0, 2 + rnd() * 4 | 0, 1 + rnd() * 3 | 0); }
  }),
  hazard: () => tex(32, 8, (g, w, h) => { for (let x = -8; x < w; x += 8) { g.fillStyle = '#b89030'; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 4, 0); g.lineTo(x + 8, 0); g.lineTo(x + 4, h); g.fill(); } g.fillStyle = 'rgba(20,20,20,0.5)'; g.fillRect(0, 0, w, h); noise(g, 0, 0, '#000', 0); }, 2, 1),
  // the sign over the gatehouse: a number and a pictogram, nothing to read
  sign: () => tex(64, 32, (g, w, h) => {
    noise(g, w, h, '#6e7a72', 0.2); g.fillStyle = '#d8d4c4'; g.font = 'bold 20px monospace'; g.textAlign = 'center'; g.fillText('17', 20, 24);
    g.fillRect(40, 8, 2, 18); g.fillRect(36, 8, 18, 2); g.fillRect(52, 8, 2, 8);                       // a shelter pictogram: a roof and a wall
    g.fillStyle = 'rgba(120,60,30,0.5)'; for (let i = 0; i < 25; i++) g.fillRect(rnd() * w | 0, rnd() * h | 0, 2, 1 + rnd() * 4 | 0);
  }),
  // clothes
  quilted: (base) => tex(16, 16, (g, w, h) => { noise(g, w, h, base, 0.15); g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); }),
  cloth: (base, n = 0.2) => tex(16, 16, (g, w, h) => noise(g, w, h, base, n)),
  knit: (base) => tex(8, 8, (g, w, h) => { noise(g, w, h, base, 0.2); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < w; x += 2) g.fillRect(x, 0, 1, h); }),
};

// ---------- the PS1 look: vertices snap to a coarse grid, the picture is small and its colours banded ----------
const snap = { value: new THREE.Vector2(160, 90) };
const ps1 = (m) => {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snap;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sp = gl_Position; sp.xyz /= sp.w; sp.xy = floor(sp.xy * uSnap + 0.5) / uSnap; sp.xyz *= sp.w; gl_Position = sp;`);
  };
  return m;
};
const mat = (opts) => ps1(new THREE.MeshLambertMaterial(opts));
const solid = [];
const box = (x, y, z, w, h, d, material, ry = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y + h / 2, z); m.rotation.y = ry; scene.add(m); return m;
};
const glow = (colour) => new THREE.MeshBasicMaterial({ color: colour });

// ---------- the scene ----------
// the ground: the wild, the road out from the gate, and the town's yard behind the wall
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat({ map: T.ground(40, 40) })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
const road = new THREE.Mesh(new THREE.PlaneGeometry(6, 120), mat({ map: T.asphalt(1, 20) })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, -60); scene.add(road);
const yard = new THREE.Mesh(new THREE.PlaneGeometry(50, 30), mat({ map: T.asphalt(8, 5), color: 0x9a968c })); yard.rotation.x = -Math.PI / 2; yard.position.set(0, 0.02, 15); scene.add(yard);
// the town wall: concrete panels, and the gatehouse: two squat towers, a sliding gate of rusted sheet and planks
const concreteM = mat({ map: T.concrete(1, 1) });
for (let x = -24; x <= 24; x += 3) if (Math.abs(x) > 3) box(x, 0, 0, 3, 3.6 - (Math.abs(x * 7) % 3) * 0.08, 0.4, concreteM);
for (const s of [-1, 1]) {
  box(s * 2.6, 0, -0.5, 2.2, 5.2, 3, mat({ map: T.concrete(1, 2) }));
  box(s * 2.6, 5.2, -0.5, 2.6, 0.3, 3.4, mat({ color: 0x4a4844 }));
}
box(0, 4.2, -0.5, 3, 1.0, 3, mat({ map: T.concrete(1, 1) }));                                     // over the passage
const gate = box(0, 0, -1.9, 3, 3.8, 0.15, mat({ map: T.corrugated(2, 2) }));
box(0, 0.9, -2.0, 3, 0.25, 0.1, mat({ map: T.hazard() }));
const sign = box(0, 4.4, -2.05, 1.6, 0.8, 0.05, mat({ map: T.sign() }));
const gateLampBulb = box(2.6, 4.3, -2.1, 0.25, 0.3, 0.2, glow(0xffb060));
// barbed wire along the top of the wall (a thin dark line with tufts)
for (const s of [-1, 1]) { const w = box(s * 14, 3.65, 0, 20, 0.05, 0.05, mat({ color: 0x1a1a1a })); }
// behind the wall: the town's block of flats, a few windows lit (people still live here)
const F1 = T.flats(12, 10, 0.14), flatsLit = mat({ map: F1.map, emissiveMap: F1.emis, emissive: 0x000000 });
box(-6, 0, 18, 22, 15, 8, flatsLit);
box(-6, 15, 18, 22.4, 0.4, 8.4, mat({ color: 0x3c3a36 }));
box(12, 0, 12, 8, 6, 6, mat({ map: T.concrete(3, 2) }));                                          // the old municipal offices (the town hall)
// out in the wild: a dead block of flats in the distance, dark
box(-30, 0, -85, 26, 18, 9, mat({ map: T.flats(14, 12, 0).map }), 0.15);
box(-30, 18, -85, 26.4, 0.4, 9.4, mat({ color: 0x2e2c2a }), 0.15);
// the factory: a long shed with a sawtooth roof and a chimney, and a narrow corridor into it
const shedM = mat({ map: T.corrugated(6, 2) }), shedX = 22, shedZ = -45;
box(shedX + 6, 0, shedZ, 14, 7, 24, shedM);
for (let k = 0; k < 6; k++) { const r = box(shedX + 6, 7, shedZ - 10 + k * 4, 14, 1.4, 2, mat({ map: T.rust(4, 1) })); r.rotation.x = 0.5; }
const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 26, 8), mat({ map: T.concrete(2, 6) })); chim.position.set(shedX + 12, 13, shedZ + 9); scene.add(chim);
// the corridor: concrete either side, pipes along the walls, a lamp at the far end that flickers
for (const s of [-1, 1]) box(shedX - 2.1 + s * 1.1, 0, shedZ + 3, 0.3, 3.4, 14, concreteM);
box(shedX - 2.1, 3.4, shedZ + 3, 2.5, 0.3, 14, mat({ color: 0x2a2826 }));
for (const [dx, y] of [[-0.85, 2.6], [-0.85, 2.3], [0.85, 2.9]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 14, 6), mat({ map: T.rust(1, 6) })); p.rotation.x = Math.PI / 2; p.position.set(shedX - 2.1 + dx, y, shedZ + 3); scene.add(p); }
const flickerBulb = box(shedX - 2.1, 3.1, shedZ - 3.5, 0.2, 0.2, 0.2, glow(0xd8e0c0));
// trees: birch and pine, thicker away from the road
const birchM = mat({ map: T.birch() }), leafM = mat({ map: T.leaves() }), pineM = mat({ map: T.pine() }), twigM = mat({ color: 0x24201c });
for (let i = 0; i < 130; i++) {
  const side = rnd() < 0.5 ? -1 : 1, x = side * (5 + rnd() * 40), z = -6 - rnd() * 100;
  if (Math.abs(x - shedX - 4) < 12 && Math.abs(z - shedZ) < 16) continue;
  if (Math.abs(x + 18) < 6 && Math.abs(z + 25) < 6) continue;
  if (rnd() < 0.6) {
    // birches, bare (late autumn): a white trunk, thin dark branches reaching up, a few last leaves
    const h = 6 + rnd() * 5, g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.set((rnd() - 0.5) * 0.1, rnd() * 6, (rnd() - 0.5) * 0.1); scene.add(g);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.15, h, 5), birchM); t.position.y = h / 2; g.add(t);
    for (let k = 0; k < 7; k++) {
      const len = 0.8 + rnd() * 1.6, y = h * (0.45 + rnd() * 0.5), a = rnd() * 6.28;
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.04, len, 0.04), twigM); br.position.set(Math.sin(a) * len * 0.35, y + len * 0.35, Math.cos(a) * len * 0.35);
      br.rotation.set(Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7); g.add(br);
      if (rnd() < 0.4) { const lf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), leafM); lf.position.set(Math.sin(a) * len * 0.7, y + len * 0.7, Math.cos(a) * len * 0.7); g.add(lf); }
    }
  } else {
    const h = 7 + rnd() * 5, t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 5), mat({ color: 0x3a3028 })); t.position.set(x, h / 2, z); scene.add(t);
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.8 - k * 0.45, 2.4, 6), pineM); c.position.set(x, h * 0.45 + k * 1.6, z); scene.add(c); }
  }
}
// power lines down the road: concrete poles, wires sagging between them, nothing running through them
const poleM = mat({ map: T.concrete(1, 4) }), wireM = new THREE.LineBasicMaterial({ color: 0x141414 });
const poles = [];
for (let z = -6; z > -110; z -= 14) {
  const x = -4.2, lean = ((z * 13) % 7) * 0.012;
  const p = box(x, 0, z, 0.3, 9, 0.3, poleM); p.rotation.z = lean;
  box(x, 8.2, z, 2.4, 0.15, 0.15, mat({ color: 0x3a3632 }));
  poles.push({ x, z });
}
for (let i = 0; i < poles.length - 1; i++) for (const dx of [-1, 0, 1]) {
  const a = poles[i], b = poles[i + 1], pts = [];
  for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector3(a.x + dx, 8.3 - Math.sin(t * Math.PI) * 0.9, a.z + (b.z - a.z) * t)); }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
}
// an abandoned bus off the road, nose in the ditch
{
  const g = new THREE.Group(); g.position.set(-18, 0, -25); g.rotation.set(0.04, 0.5, -0.06); scene.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.6, 9), [mat({ map: T.bus() }), mat({ map: T.bus() }), mat({ map: T.rust(2, 4) }), mat({ map: T.rust(2, 4) }), mat({ color: 0x2a2a28 }), mat({ color: 0x2a2a28 })]);
  body.position.y = 1.6; g.add(body);
  for (const [x, z] of [[-1.2, 3], [1.2, 3], [-1.2, -3], [1.2, -3]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 8), mat({ color: 0x1a1a1a })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.4, z); g.add(w); }
}
// odds and ends by the road: a rusted car, a kilometre post, oil drums
box(6.5, 0, -40, 1.8, 1.3, 4, mat({ map: T.rust(2, 2) }), -0.3);
box(3.6, 0, -18, 0.25, 1.1, 0.25, mat({ map: T.hazard() }));
for (const [x, z] of [[4.2, -10], [4.9, -10.4], [-5, -62]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8), mat({ map: T.rust(1, 1) })); d.position.set(x, 0.45, z); scene.add(d); }

// ---------- the characters, lined up outside the gate ----------
// players: people in the 1990s after things stopped. A quilted work jacket, a knit hat, a scarf up over the face,
// a pack with a bedroll. Two looks, so the two of you can tell each other apart in the fog.
function survivor(look) {
  const g = new THREE.Group(), L = look;
  const jacket = mat({ map: L.jacket }), trousers = mat({ map: T.cloth(L.trousers) }), boots = mat({ color: 0x1c1a18 });
  const skin = mat({ color: 0xa8907a }), hat = mat({ map: T.knit(L.hat) }), scarf = mat({ map: T.knit(L.scarf) }), pack = mat({ map: T.cloth(L.pack, 0.3) });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.16, 0.5, 0.18), trousers, s * 0.11, 0.62, 0);
    add(new THREE.BoxGeometry(0.15, 0.42, 0.17), trousers, s * 0.11, 0.25, 0.01);
    add(new THREE.BoxGeometry(0.17, 0.14, 0.28), boots, s * 0.11, 0.07, 0.05);
  }
  add(new THREE.BoxGeometry(0.5, 0.62, 0.3), jacket, 0, 1.17, 0);                       // the jacket, long, padded
  add(new THREE.BoxGeometry(0.52, 0.12, 0.32), mat({ map: T.cloth(L.belt) }), 0, 0.88, 0);
  for (const s of [-1, 1]) {
    const arm = add(new THREE.BoxGeometry(0.14, 0.56, 0.16), jacket, s * 0.33, 1.15, 0.02); arm.rotation.z = s * 0.08;
    add(new THREE.BoxGeometry(0.11, 0.12, 0.12), mat({ color: L.mitten }), s * 0.36, 0.83, 0.03);
  }
  add(new THREE.BoxGeometry(0.26, 0.12, 0.26), scarf, 0, 1.53, 0.01);                   // the scarf, wound up
  const head = add(new THREE.BoxGeometry(0.22, 0.26, 0.24), skin, 0, 1.68, 0);
  add(new THREE.BoxGeometry(0.23, 0.1, 0.12), scarf, 0, 1.62, 0.07);                    // up over the mouth
  add(new THREE.BoxGeometry(0.25, 0.13, 0.27), hat, 0, 1.84, -0.005);                   // the hat
  if (L.flaps) for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.12, 0.14), hat, s * 0.125, 1.72, 0);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.035, 0.025, 0.01), mat({ color: 0x15130f }), s * 0.05, 1.71, 0.121);   // eyes, in shadow
  add(new THREE.BoxGeometry(0.4, 0.46, 0.2), pack, 0, 1.2, -0.25);                      // the pack
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.46, 8), mat({ map: T.cloth(L.roll) })); roll.rotation.z = Math.PI / 2; roll.position.set(0, 1.48, -0.25); g.add(roll);
  scene.add(g);
  return g;
}
const people = [
  survivor({ jacket: T.quilted('#3c4434'), trousers: '#2c2c30', hat: '#5a2a26', scarf: '#6a6458', pack: '#4a4636', roll: '#5a5040', belt: '#2a2018', mitten: 0x2c2620, flaps: false }),
  survivor({ jacket: T.quilted('#2c3440'), trousers: '#36342e', hat: '#8a8476', scarf: '#5a3a3a', pack: '#3c3a30', roll: '#4a5048', belt: '#2a2018', mitten: 0x3a3028, flaps: true }),
];
people[0].position.set(-2.6, 0, -6); people[0].rotation.y = Math.PI - 0.25;
people[1].position.set(-1.4, 0, -6.4); people[1].rotation.y = Math.PI + 0.1;
// the shamblers, restyled as the workers they were: faded overalls, one in a hi-vis vest gone brown
const shamblers = [createShamblerModel(scene, 2), createShamblerModel(scene, 5)];
const recolour = (group, palette) => group.traverse((o) => { if (o.isMesh && o.material && o.material.color) { const h = o.material.color.getHex(); for (const [from, to] of palette) if (Math.abs(((h >> 16) & 255) - ((from >> 16) & 255)) < 30 && Math.abs(((h >> 8) & 255) - ((from >> 8) & 255)) < 30 && Math.abs((h & 255) - (from & 255)) < 30) { o.material = o.material.clone(); o.material.color.setHex(to); ps1(o.material); } } });
recolour(shamblers[0].group, [[0x4a4038, 0x2e3a4a], [0x3c4248, 0x2e3a4a], [0x50483a, 0x2e3a4a], [0x2c2a28, 0x2e3a4a]]);   // blue overalls
recolour(shamblers[1].group, [[0x4a4038, 0x7a5a28], [0x3c4248, 0x7a5a28], [0x50483a, 0x7a5a28]]);                         // a hi-vis vest, browned
shamblers[0].group.traverse((o) => { if (o.isMesh) ps1(o.material); }); shamblers[1].group.traverse((o) => { if (o.isMesh) ps1(o.material); });
const lull = createLullabyModel(scene);

// ---------- the looks ----------
const ambient = new THREE.HemisphereLight(0xffffff, 0x404040, 0.6); scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffffff, 0.4); sun.position.set(-20, 30, 10); scene.add(sun);
const gateLamp = new THREE.PointLight(0xffa850, 0, 14, 2); gateLamp.position.set(2.6, 4.2, -2.6); scene.add(gateLamp);
const corridorLamp = new THREE.PointLight(0xd8e0c0, 0, 9, 2); corridorLamp.position.set(shedX - 2.1, 3, shedZ - 3); scene.add(corridorLamp);
const flatsGlow = new THREE.PointLight(0xe8a050, 0, 20, 2); flatsGlow.position.set(-6, 6, 13); scene.add(flatsGlow);
const torch = new THREE.SpotLight(0xfff0d8, 0, 26, 0.45, 0.5, 1); camera.add(torch); torch.position.set(0.2, -0.2, 0); torch.target.position.set(0, -0.5, -5); camera.add(torch.target); scene.add(camera);
const LOOKS = {
  1: { name: 'Silent Hill: white fog, drained colour, heavy wobble', fog: 0xb4b6b0, near: 1, far: 26, sky: 0xb4b6b0, amb: [0xdedad0, 0x6a6a64, 1.0], sun: 0.15, gate: 0.4, corridor: 0.5, flats: 0, torch: 0, h: 224, snap: 0.45, sat: 0.45, tint: [1.0, 1.0, 0.98], levels: 24 },
  2: { name: 'Overcast: the brown-grey daylight, further, more colour', fog: 0x6e6852, near: 6, far: 85, sky: 0x7a7460, amb: [0xb8b098, 0x4a4436, 0.85], sun: 0.35, gate: 0.2, corridor: 0.7, flats: 0, torch: 0, h: 300, snap: 0.7, sat: 0.75, tint: [1.04, 1.0, 0.9], levels: 32 },
  3: { name: 'Night: black fog, a torch, warm light only where people live', fog: 0x050608, near: 1, far: 24, sky: 0x050608, amb: [0x3a4258, 0x101014, 0.42], sun: 0.05, gate: 2.4, corridor: 1.6, flats: 1.8, torch: 2.6, h: 224, snap: 0.45, sat: 0.85, tint: [1.0, 0.98, 1.02], levels: 24 },
};
let look = LOOKS[1], lookKey = 1;
const target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const post = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: target.texture }, uSat: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLevels: { value: 32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat; uniform vec3 uTint; uniform float uLevels; varying vec2 vUv;
    float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float bayer(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat) * uTint;
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.9;                 // the corners fall away
      c += (bayer(gl_FragCoord.xy) - 0.5) / uLevels;                 // dithered, then banded
      c = floor(c * uLevels + 0.5) / uLevels;
      gl_FragColor = vec4(c, 1.0);
    }`,
});
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
function setLook(k) {
  look = LOOKS[k]; lookKey = k;
  scene.fog = new THREE.Fog(look.fog, look.near, look.far); scene.background = new THREE.Color(look.sky);
  ambient.color.setHex(look.amb[0]); ambient.groundColor.setHex(look.amb[1]); ambient.intensity = look.amb[2];
  sun.intensity = look.sun; gateLamp.intensity = look.gate; flatsGlow.intensity = look.flats; torch.intensity = look.torch;
  post.uniforms.uSat.value = look.sat; post.uniforms.uTint.value.set(...look.tint); post.uniforms.uLevels.value = look.levels;
  // night: the town's windows glow, the gate lamp's bulb is on; by day they're dull
  gateLampBulb.material.color.setHex(look.gate > 1 ? 0xffb060 : 0x5a5040);
  flatsLit.emissive.setHex(look.flats > 0 ? 0xffffff : 0x000000);
  document.getElementById('look').textContent = `${k}  ${look.name}`;
  resize();
}
function resize() {
  const h = look.h, w = Math.round(h * innerWidth / innerHeight);
  renderer.setSize(w, h, false); target.setSize(w, h);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  snap.value.set(w * look.snap / 2, h * look.snap / 2);
}
addEventListener('resize', resize);

// ---------- walking round ----------
const VIEWS = [
  { name: 'outside the gate, with everyone', x: 1.2, z: -11.5, yaw: Math.PI + 0.08, pitch: 0.1 },
  { name: 'the road out', x: 0.6, z: -3.2, yaw: 0.05, pitch: 0.0 },
  { name: 'the factory corridor', x: shedX - 2.1, z: shedZ + 12, yaw: 0, pitch: 0.02 },
  { name: 'the yard and the flats', x: 6, z: 4, yaw: 2.45, pitch: 0.3 },
  { name: 'the bus in the birches', x: -10, z: -33, yaw: 2.36, pitch: -0.02 },
  { name: 'the characters, close', x: -0.3, z: -10.4, yaw: Math.PI - 0.02, pitch: 0.1 },
];
let vi = 0;
const me = { x: 0, z: 0, yaw: 0, pitch: 0 };
const go = (i) => { vi = (i + VIEWS.length) % VIEWS.length; Object.assign(me, VIEWS[vi]); document.getElementById('view').textContent = `V  ${VIEWS[vi].name}`; };
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase(); keys.add(k);
  if (LOOKS[k]) setLook(+k);
  if (k === 'v') go(vi + 1);
  if (k === 'h') document.getElementById('hud').classList.toggle('gone');
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('click', () => canvas.requestPointerLock?.());
addEventListener('mousemove', (e) => { if (document.pointerLockElement !== canvas) return; me.yaw -= e.movementX * 0.0025; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - e.movementY * 0.0025)); });

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  if (f || s) { const sp = (keys.has('shift') ? 6 : 2.4) * dt / Math.hypot(f, s); me.x += (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) * sp; me.z += (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) * sp; }
  camera.position.set(me.x, 1.6 + (f || s ? Math.sin(t * 7.5) * 0.02 : 0), me.z);
  camera.rotation.set(0, 0, 0); camera.rotateY(me.yaw); camera.rotateX(me.pitch);
  // the characters breathe and shift; the shamblers sway; she stands by the treeline and turns her head to you
  people.forEach((p, i) => { p.children.forEach((c) => {}); p.position.y = Math.sin(t * 1.6 + i) * 0.006; });
  shamblers.forEach((m, i) => m.update(dt, t, { x: 1.2 + i * 1.3, z: -6.6 - i * 0.3, face: Math.PI - 0.3 + i * 0.5, mode: 'idle', speed: 0, t: 0, hitT: 0, hp: 55 }));
  lull.update(dt, t, { x: 5.5, z: -4, face: Math.PI - 0.4, mode: 'drift', speed: 0, dist: Math.hypot(me.x - 5.5, me.z + 4), look: { x: me.x, z: me.z } });
  lull.group.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial && !o.material.userData.ps1) { o.material.userData.ps1 = 1; ps1(o.material); o.material.needsUpdate = true; } });
  // the corridor lamp flickers, the gate lamp hums
  const fl = Math.sin(t * 23) > 0.6 || Math.sin(t * 3.1) > 0.9 ? 0.15 : 1;
  corridorLamp.intensity = look.corridor * fl; flickerBulb.material.color.setScalar(0.3 + 0.6 * fl);
  renderer.setRenderTarget(target); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  requestAnimationFrame(frame);
}
setLook(1); go(0); frame();
if (new URLSearchParams(location.search).has('debug')) window.__st = { setLook, go, me };
