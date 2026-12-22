// Lullabye's look: small painted textures, vertices that snap to a coarse grid, shapes lofted from a few rings.
// Shared by the style test now and meant for the game next. Nothing here knows about the scene.
import * as THREE from 'three';

export const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const lerp = (a, b, k) => a + (b - a) * k, sm = (x) => x * x * (3 - 2 * x), clamp = (x) => Math.max(0, Math.min(1, x));

// noise that tiles: n cells across, u and v 0 .. 1
export const noiseTile = (seed) => {
  const r = rng(seed * 7919 + 13), g = Array.from({ length: 64 * 64 }, () => r());
  const at = (n, u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j);
    const c = (a, b) => g[(((b % n) + n) % n) * 64 + (((a % n) + n) % n)];
    return lerp(lerp(c(i, j), c(i + 1, j), fx), lerp(c(i, j + 1), c(i + 1, j + 1), fx), fy);
  };
  return { at, fbm: (u, v, n = 4) => at(n, u, v) * 0.5 + at(n * 2, u, v) * 0.3 + at(n * 4, u, v) * 0.2 };
};

const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
// px(u, v, x, y) gives [r, g, b, a?] per pixel (v runs down); draw(g, w, h) goes over the top
export function paint(w, h, px, draw, { card = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (px) {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = px(x / w, y / h, x, y), k = (y * w + x) * 4; im.data[k] = p[0]; im.data[k + 1] = p[1]; im.data[k + 2] = p[2]; im.data[k + 3] = p[3] ?? 255; }
    g.putImageData(im, 0, 0);
  }
  if (draw) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = card ? THREE.NearestFilter : THREE.NearestMipmapLinearFilter; t.generateMipmaps = !card;
  t.wrapS = t.wrapT = card ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  return t;
}
// a base colour made uneven: mottled by noise, with a little grain
export const mottled = (base, { seed = 1, amt = 0.35, grain = 0.06, cells = 4, to = null } = {}) => {
  const N = noiseTile(seed), r = rng(seed + 99), a = hex(base), b = to === null ? null : hex(to);
  return (u, v) => { const n = N.fbm(u, v, cells), k = 1 + (n - 0.5) * amt * 2 + (r() - 0.5) * grain * 2; return a.map((c, i) => (b ? lerp(c, b[i], clamp((n - 0.35) * 2.2)) : c) * k); };
};
const drip = (g, r, w, h, colour, n, y0 = 0) => { for (let i = 0; i < n; i++) { const x = r() * w | 0, y = y0 + r() * h * 0.3, l = h * (0.15 + r() * 0.5); const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, colour); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 3 | 0, l); } };
const crack = (g, r, w, h, colour, n, step = 5) => { g.strokeStyle = colour; g.lineWidth = 1; for (let i = 0; i < n; i++) { let x = r() * w, y = r() * h, a = r() * 6.28; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * step; y += Math.sin(a) * step; g.lineTo(x, y); } g.stroke(); } };

export const TEX = {
  concrete: (seed = 3) => paint(128, 128, mottled(0x86837a, { seed, amt: 0.22 }), (g, w, h) => {
    const r = rng(seed + 5);
    drip(g, r, w, h, 'rgba(38,36,28,0.4)', 16); drip(g, r, w, h, 'rgba(112,68,38,0.35)', 4); crack(g, r, w, h, 'rgba(30,28,24,0.5)', 3);
    g.fillStyle = 'rgba(25,24,20,0.6)'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); g.fillStyle = 'rgba(200,196,180,0.18)'; g.fillRect(0, 1, w, 1); g.fillRect(1, 0, 1, h);
  }),
  // the cast fence panels found round every works yard: rows of shallow pyramids inside a plain frame
  fence: (seed = 8) => { const m = mottled(0x8a877c, { seed, amt: 0.2 }); return paint(128, 128, (u, v) => {
    const c = m(u, v); let k = 1;
    if (u > 0.05 && u < 0.95 && v > 0.1 && v < 0.92) {
      const cu = (((u - 0.05) / 0.9) * 5) % 1 - 0.5, cv = (((v - 0.1) / 0.82) * 5) % 1 - 0.5;
      if (Math.abs(cu) + Math.abs(cv) < 0.46) k = (cv < 0 ? 1.12 : 0.74) * (cu < 0 ? 1.06 : 0.92); else k = 0.9;
    }
    return c.map((x) => x * k);
  }, (g, w, h) => { const r = rng(seed); drip(g, r, w, h, 'rgba(34,32,24,0.5)', 20); drip(g, r, w, h, 'rgba(110,66,36,0.3)', 3); g.fillStyle = 'rgba(15,15,12,0.8)'; g.fillRect(0, 0, 2, h); }); },
  sheet: (seed = 4, base = 0x5a5a52) => { const N = noiseTile(seed), m = mottled(base, { seed, amt: 0.2 }); return paint(128, 128, (u, v) => {   // corrugated steel, rusting from the edges
    const c = m(u, v), rust = clamp((N.fbm(u, v, 3) + v * 0.35 - 0.62) * 5), k = 0.78 + 0.3 * Math.sin(u * 6.283 * 16);
    return [lerp(c[0], 118, rust) * k, lerp(c[1], 66, rust) * k, lerp(c[2], 38, rust) * k];
  }, (g, w, h) => { const r = rng(seed + 3); drip(g, r, w, h, 'rgba(96,50,26,0.6)', 14); }); },
  rust: (seed = 6) => paint(64, 64, mottled(0x5e4030, { seed, amt: 0.5, to: 0x8a5230 })),
  brick: (seed = 9) => { const m = mottled(0x6e4a3c, { seed, amt: 0.4 }); return paint(128, 128, (u, v, x, y) => { const row = y >> 3, off = (row & 1) * 8, c = m(u, v); if ((y & 7) === 0 || ((x + off) & 15) === 0) return [70, 64, 56]; const k = 0.85 + ((((x + off) >> 4) * 37 + row * 17) % 9) * 0.035; return c.map((q) => q * k); }, (g, w, h) => { const r = rng(seed); drip(g, r, w, h, 'rgba(20,18,14,0.5)', 14); }); },
  ground: () => { const N = noiseTile(21), r = rng(5); return paint(128, 128, (u, v) => {        // mud, dead grass, leaf litter: soft patches, not static
    const n = N.fbm(u, v, 4), f = N.at(32, u, v), k = 0.88 + f * 0.24 + (r() - 0.5) * 0.08, g = clamp((n - 0.4) * 5);
    return [lerp(70, 98, g) * k, lerp(60, 92, g) * k, lerp(46, 60, g) * k];
  }, (g, w, h) => { const q = rng(6); for (let i = 0; i < 260; i++) { g.fillStyle = q() < 0.5 ? 'rgba(134,124,78,0.45)' : 'rgba(40,34,26,0.45)'; g.fillRect(q() * w | 0, q() * h | 0, 1, 2 + q() * 4 | 0); } }); },
  // the road: 7 m across, its edges broken up and grown over, two worn wheel tracks, patches and cracks
  road: () => { const N = noiseTile(31), r = rng(8); return paint(128, 256, (u, v) => {
    const e = Math.min(u, 1 - u), edge = e * 7 - (N.fbm(u, v, 4) * 1.5 - 0.35), track = Math.exp(-Math.pow((Math.abs(u - 0.5) - 0.2) * 14, 2));
    const k = 0.8 + N.fbm(u, v, 6) * 0.4 + (r() - 0.5) * 0.1 - track * 0.22, mud = clamp((0.5 - edge) * 1.6);
    return [lerp(80, 74, mud) * k, lerp(78, 64, mud) * k, lerp(72, 48, mud) * k, edge > 0 ? 255 : 0];
  }, (g, w, h) => { const q = rng(9); g.globalCompositeOperation = 'source-atop'; crack(g, q, w, h, 'rgba(18,17,14,0.8)', 9, 8); g.fillStyle = 'rgba(28,27,24,0.45)'; g.fillRect(36, 40, 26, 34); g.fillRect(74, 170, 20, 44);
    g.fillStyle = 'rgba(190,186,170,0.3)'; for (let y = 0; y < h; y += 64) for (let k = 0; k < 28; k++) if (q() < 0.5) g.fillRect(62 + (q() * 4 | 0), y + k, 2, 1); }); },
  slabs: () => { const m = mottled(0x6c6a62, { seed: 14, amt: 0.3 }); return paint(128, 128, (u, v, x, y) => (x & 63) < 2 || (y & 63) < 2 ? [52, 52, 38] : m(u, v), (g, w, h) => crack(g, rng(3), w, h, 'rgba(20,20,16,0.6)', 5)); },
  birch: () => { const m = mottled(0xb9b5a8, { seed: 12, amt: 0.2 }); return paint(32, 128, m, (g, w, h) => { const r = rng(4); for (let i = 0; i < 34; i++) { g.fillStyle = 'rgba(22,20,18,0.88)'; g.fillRect(r() * w | 0, r() * h | 0, 3 + r() * 9 | 0, 1 + (r() * 1.6 | 0)); } }); },
  bark: () => paint(32, 64, mottled(0x3c332a, { seed: 13, amt: 0.6 })),
  planks: () => { const m = mottled(0x55473a, { seed: 15, amt: 0.4 }); return paint(64, 64, (u, v, x, y) => (y & 15) === 0 ? [22, 18, 14] : m(u * 0.25, v), null); },
  hazard: () => { const m = mottled(0xa08434, { seed: 16, amt: 0.4 }); return paint(64, 16, (u, v, x, y) => ((x + y) >> 3) & 1 ? [26, 25, 22] : m(u, v)); },
  // the gate's mark: a stencilled 17, and a roof over a person (shelter). Digits and pictures only, nothing in a language.
  mark: () => { const m = mottled(0x58625a, { seed: 17, amt: 0.3 }); return paint(128, 64, m, (g, w, h) => {
    g.fillStyle = '#c9c4b0'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.fillText('17', 36, 48);
    g.beginPath(); g.moveTo(68, 27); g.lineTo(96, 7); g.lineTo(124, 27); g.lineTo(119, 27); g.lineTo(119, 57); g.lineTo(73, 57); g.lineTo(73, 27); g.fill();   // a house, and two people cut out of it
    g.fillStyle = '#39423b'; for (const x of [86, 105]) { g.beginPath(); g.arc(x, 29, 4.5, 0, 7); g.fill(); g.fillRect(x - 5, 35, 10, 11); g.fillRect(x - 4, 46, 3, 9); g.fillRect(x + 1, 46, 3, 9); }
    const r = rng(7); drip(g, r, w, h, 'rgba(98,54,30,0.75)', 12); g.strokeStyle = 'rgba(200,196,176,0.5)'; g.strokeRect(2.5, 2.5, w - 5, h - 5);
  }, { card: true }); },
  // a block of flats, one storey-high window bay per 32 px, and the same again showing only the lit windows
  flats: (cols, rows, lit, seed = 5) => {
    const r = rng(seed * 31 + 7), W = cols * 32, H = rows * 32, bays = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) bays.push({ x, y, on: r() < lit, q: r(), balcony: x % 4 === 1 || x % 4 === 2, tone: r() });
    const m = mottled(0x7d7a70, { seed, amt: 0.2, cells: 8 });
    const map = paint(W, H, (u, v) => m(u * cols / 4, v * rows / 4), (g) => {
      for (const b of bays) {
        const X = b.x * 32, Y = b.y * 32;
        g.fillStyle = `rgba(${b.tone < 0.5 ? '0,0,0' : '255,250,230'},${0.03 + b.tone * 0.05})`; g.fillRect(X, Y, 32, 32);
        g.fillStyle = 'rgba(28,27,24,0.7)'; g.fillRect(X, Y, 32, 1); g.fillRect(X, Y, 1, 32);
        g.fillStyle = b.on ? '#b98144' : b.q < 0.12 ? '#6a5a46' : b.q < 0.4 ? '#0d0e0e' : '#20262a'; g.fillRect(X + 9, Y + 7, 14, 14);
        g.fillStyle = 'rgba(170,166,150,0.55)'; g.fillRect(X + 15, Y + 7, 1, 14); if (b.q >= 0.12) g.fillRect(X + 9, Y + 11, 14, 1);
        if (b.q < 0.12) { g.fillStyle = 'rgba(20,16,12,0.7)'; for (let k = 0; k < 4; k++) g.fillRect(X + 9, Y + 10 + k * 3, 14, 1); }          // boarded up
        if (b.balcony) { g.fillStyle = ['#6d7068', '#7a6a50', '#5f6a6a'][b.tone * 3 | 0]; g.fillRect(X + 3, Y + 20, 27, 9); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(X + 3, Y + 29, 27, 2); for (let k = 5; k < 30; k += 4) g.fillRect(X + k, Y + 21, 1, 8); }
        else { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(X + 9, Y + 21, 14, 2); }
      }
      drip(g, r, W, H, 'rgba(26,25,20,0.45)', cols * 4); drip(g, r, W, H, 'rgba(26,25,20,0.4)', cols * 3, H * 0.4);
    });
    const glow = paint(W, H, () => [0, 0, 0], (g) => { for (const b of bays) if (b.on) { g.fillStyle = b.tone < 0.7 ? '#e09a4c' : '#b8b48a'; g.fillRect(b.x * 32 + 9, b.y * 32 + 7, 6, 14); g.fillRect(b.x * 32 + 16, b.y * 32 + 7, 7, 14); } });
    return { map, glow };
  },
  bus: () => { const m = mottled(0xa8935c, { seed: 18, amt: 0.25 }), N = noiseTile(19); return paint(256, 80, (u, v) => { const c = m(u, v), k = clamp((N.fbm(u, v, 5) + v * 0.5 - 0.72) * 6); return [lerp(c[0], 98, k), lerp(c[1], 56, k), lerp(c[2], 34, k)]; }, (g, w, h) => {
    g.fillStyle = 'rgba(120,52,38,0.85)'; g.fillRect(0, 44, w, 7);
    for (let x = 10; x < w - 24; x += 30) { g.fillStyle = '#121616'; g.fillRect(x, 12, 25, 22); g.fillStyle = 'rgba(150,160,150,0.18)'; g.beginPath(); g.moveTo(x + 4, 34); g.lineTo(x + 14, 12); g.lineTo(x + 18, 12); g.lineTo(x + 8, 34); g.fill(); }
    g.fillStyle = 'rgba(20,18,14,0.7)'; g.fillRect(160, 12, 1, 60); g.fillRect(186, 12, 1, 60); drip(g, rng(5), w, h, 'rgba(80,42,24,0.6)', 24);
  }); },
  // ---- cut-out cards ----
  twigs: (seed) => paint(128, 128, null, (g, w, h) => {                                      // a bare crown
    const r = rng(seed * 101 + 3); g.lineCap = 'square';
    const branch = (x, y, a, l, t) => { if (l < 5) { if (r() < 0.22) { g.fillStyle = r() < 0.5 ? '#6e5c30' : '#54502e'; g.fillRect(x | 0, y | 0, 3, 2); } return; } const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.strokeStyle = t > 1.6 ? '#7d786c' : '#2c2723'; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); const n = r() < 0.45 ? 3 : 2; for (let i = 0; i < n; i++) branch(x2, y2, a + (r() - 0.5) * 1.35, l * (0.62 + r() * 0.2), Math.max(1, t * 0.66)); };
    for (let k = 0; k < 7; k++) branch(64, 126 - k * 15, -Math.PI / 2 + (k % 2 ? 1 : -1) * (0.25 + r() * 0.65), 21 - k, 2.4);
    branch(64, 127, -Math.PI / 2, 34, 3);
  }, { card: true }),
  fir: (seed) => paint(96, 192, null, (g, w, h) => {
    const r = rng(seed * 77 + 5); g.fillStyle = '#2e261f'; g.fillRect(46, 20, 4, h - 20);
    for (let y = 6; y < h * 0.86; y += 3) { const s = (y / (h * 0.86)) * 40 * (0.7 + ((y % 21) / 21) * 0.5); for (const d of [-1, 1]) { const l = s * (0.7 + r() * 0.45); g.strokeStyle = ['#1d2a1f', '#263324', '#2b3827', '#19231b'][r() * 4 | 0]; g.lineWidth = 2; g.beginPath(); g.moveTo(48, y); g.quadraticCurveTo(48 + d * l * 0.6, y + 2, 48 + d * l, y + 5 + l * 0.22); g.stroke(); } }
  }, { card: true }),
  grass: () => paint(64, 32, null, (g, w, h) => { const r = rng(44); for (let i = 0; i < 60; i++) { const x = r() * w, l = 9 + r() * 22; g.strokeStyle = ['#8a7d50', '#6e6842', '#a09262', '#4e4a30'][r() * 4 | 0]; g.beginPath(); g.moveTo(x, h); g.lineTo(x + (r() - 0.5) * 12, h - l); g.stroke(); } }, { card: true }),
  wire: () => paint(128, 32, null, (g, w, h) => { g.strokeStyle = '#1d1a18'; for (let i = -1; i < 9; i++) { g.beginPath(); g.ellipse(i * 16 + 8, 16, 11, 13, 0.25, 0, 7); g.stroke(); } g.fillStyle = '#2a2420'; const r = rng(3); for (let i = 0; i < 60; i++) g.fillRect(r() * w | 0, 3 + r() * 26 | 0, 2, 1); }),
  blob: () => paint(32, 32, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return [0, 0, 0, clamp(1 - d) * 190]; }, null, { card: true }),
  mist: () => { const N = noiseTile(61); return paint(64, 32, (u, v) => { const e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI); return [255, 255, 255, clamp(N.fbm(u, v, 3) * 1.5 - 0.35) * e * 255]; }, null, { card: true }); },
};

// ---------- materials ----------
export const snap = { value: new THREE.Vector2(240, 135) };
const snapped = (sh) => {
  sh.uniforms.uSnap = snap;
  sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    if (gl_Position.w > 0.0) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;`);
};
const steady = { value: new THREE.Vector2(20000, 20000) };
export const ps1 = (m) => { m.onBeforeCompile = (sh) => { snapped(sh); if (m.userData.still) sh.uniforms.uSnap = steady; }; return m; };
// what's built stands still: snapping a wall's far corners and a window's near ones tilts them differently, and one
// pokes through the other. Call it on a scene once the world's in it, before the first frame; people still wobble
export const standStill = (scene) => scene.traverse((o) => { for (const m of [].concat(o.material || [])) m.userData.still = true; });
export const mat = (o) => ps1(new THREE.MeshPhongMaterial({ specular: 0x000000, shininess: 1, ...o }));   // lit per pixel, no shine
export const card = (map, o = {}) => mat({ map, alphaTest: 0.5, side: THREE.DoubleSide, ...o });

// ---------- shapes ----------
// a box whose texture keeps the same scale however big it is (tile: metres one texture covers), darker near the ground
export function blockGeo(w, h, d, tile = 4, { ao = 1, y0 = 0, tileY = tile, fit = false } = {}) {
  const g = new THREE.BoxGeometry(w, h, d, 1, Math.max(1, Math.min(6, Math.round(h))), 1), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    if (!fit) { const nx = Math.abs(n.getX(i)) > 0.5, ny = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, uv.getX(i) * (nx ? d : w) / tile, uv.getY(i) * (ny ? d : h) / tileY); }
    const y = p.getY(i) + h / 2 + y0, k = 1 - 0.5 * ao * Math.pow(clamp(1 - y / 1.6), 1.5); col.push(k, k, k * 0.97);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// a body lofted through rings [y, rx, rz, cx, cz]. The texture wraps round it with its middle at the front (+z).
export function loft(rings, { sides = 8, box = 0.75, arc = [0, 1], shade = 0.25 } = {}) {
  const pos = [], uv = [], col = [], idx = [], y0 = rings[0][0], y1 = rings[rings.length - 1][0], pw = (x) => Math.sign(x) * Math.pow(Math.abs(x), box);
  rings.forEach(([y, rx, rz, cx = 0, cz = 0]) => { for (let i = 0; i <= sides; i++) {
    const u = arc[0] + (arc[1] - arc[0]) * i / sides, a = u * Math.PI * 2, v = (y - y0) / (y1 - y0), k = 1 - shade * (1 - v);
    pos.push(cx - pw(Math.sin(a)) * rx, y, cz - pw(Math.cos(a)) * rz); uv.push(u, v); col.push(k, k, k);
  } });
  const n = sides + 1;
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) { const a = j * n + i, c = a + n; idx.push(a, a + 1, c + 1, a, c + 1, c); }
  for (const [j, up] of [[0, false], [rings.length - 1, true]]) {                               // close the ends
    if (arc[1] - arc[0] < 1) break;
    const r = rings[j], c = pos.length / 3; pos.push(r[3] || 0, r[0], r[4] || 0); uv.push(0, up ? 0.99 : 0.01); const k = up ? 1 : 1 - shade; col.push(k, k, k);
    for (let i = 0; i < sides; i++) up ? idx.push(c, j * n + i, j * n + i + 1) : idx.push(c, j * n + i + 1, j * n + i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// several lofts as one mesh (a hand and its fingers): parts are [geometry, x, y, z, rx, ry, rz]
export function merge(parts) {
  const pos = [], uv = [], col = [], idx = [], o = new THREE.Object3D();
  for (const [g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix(); const q = g.clone().applyMatrix4(o.matrix), n = pos.length / 3; pos.push(...q.attributes.position.array); uv.push(...q.attributes.uv.array); col.push(...q.attributes.color.array); for (const i of q.index.array) idx.push(i + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// two upright cards crossed, standing on the ground
export function cross(w, h, y = 0) {
  const g = new THREE.BufferGeometry(), a = w / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-a, y, 0, a, y, 0, a, y + h, 0, -a, y + h, 0, 0, y, -a, 0, y, a, 0, y + h, a, 0, y + h, -a], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); g.computeVertexNormals(); return g;
}
