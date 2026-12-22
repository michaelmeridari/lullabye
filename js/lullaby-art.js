// The Lullaby, redrawn for the new look. Same rig, same calls and same attack clock as lullaby-model.js, so the
// game can swap one for the other:
//   const M = createLullaby(scene);  M.update(dt, t, { x, z, face, speed, mode, look, dist });
//   M.grab(id)  M.drop()  M.eat()  M.attack  M.faceWorld(v)  M.group
// Calm, she stands bowed over a bundle of cloth and rocks it, a pale face asleep inside the hood. Hunting, the arms
// come out, the eyes burn through the lids. When she has you, the face opens down the middle: it was never a face.
import * as THREE from 'three';
import { mat, loft, paint, mottled, noiseTile, rng } from './art.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), L = (a, b, f) => a + (b - a) * f, ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

export function createLullaby(scene) {
  const r = rng(7), N = noiseTile(83), monster = new THREE.Group(), body = new THREE.Group(); scene.add(monster); monster.add(body);
  const put = (to, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
  // ---------- cloth: near black, heavy, the folds just catching light; the lower edge rotted into rags ----------
  const cloth = (folds, rag, seed) => paint(128, 128, (u, v) => {
    const n = N.fbm(u + seed * 0.13, v * 0.4, 6), f = Math.pow(0.5 + 0.5 * Math.sin(u * 6.283 * folds + N.at(4, u, v * 0.5) * 5), 3), k = 11 + n * 13 + f * 17 * (0.35 + v * 0.65);
    const cut = rag ? 1 - rag * (0.15 + Math.pow(N.at(32, u, seed * 0.31), 1.4) * 0.6 + N.at(8, u, seed * 0.17) * 0.45) : 2, hole = rag && v > 0.55 && N.at(16, u, v) * N.at(32, u + 0.3, v) > 0.52;
    return [k * 1.02, k * 0.97, k * 1.04, v > cut || hole ? 0 : 255];
  });
  const fabric = (folds, rag, seed) => mat({ map: cloth(folds, rag, seed), vertexColors: true, alphaTest: rag ? 0.5 : 0, side: rag ? THREE.DoubleSide : THREE.FrontSide });
  // the gown: narrow, stooped at the shoulder, spreading into the floor. Its folds deepen on the way down.
  const PROF = [[-0.16, 0.76, 0.72, -0.06], [0.0, 0.66, 0.62, -0.06], [0.2, 0.57, 0.54, -0.05], [0.45, 0.45, 0.42, -0.04], [0.75, 0.35, 0.32, -0.04], [1.05, 0.27, 0.235, -0.04], [1.35, 0.215, 0.18, -0.03], [1.6, 0.21, 0.165, 0.0], [1.85, 0.235, 0.165, 0.02], [2.05, 0.245, 0.15, 0.02], [2.17, 0.17, 0.12, 0.03], [2.27, 0.07, 0.07, 0.05]];
  const gown = loft(PROF.map(([y, a, b, z]) => [y, a, b, 0, z]), { sides: 20, box: 1, shade: 0.45 }), base = gown.attributes.position;
  for (let i = 0; i < base.count; i++) { const x = base.getX(i), y = base.getY(i), z = base.getZ(i), k = clamp(1.5 - y, 0, 1.5), q = 1 + Math.sin(Math.atan2(z, x) * 7 + y) * 0.1 * k; base.setX(i, x * q); base.setZ(i, z * q); }
  gown.computeVertexNormals(); const rest = Float32Array.from(base.array); const gownM = fabric(9, 0, 1); put(body, gown, gownM).frustumCulled = false;
  // a shawl over the shoulders in two layers, open at the front, in tatters
  put(body, loft([[1.02, 0.4, 0.33, 0, -0.03], [1.4, 0.345, 0.27, 0, -0.02], [1.8, 0.33, 0.225, 0, 0], [2.03, 0.315, 0.19, 0, 0.0], [2.2, 0.19, 0.15, 0, 0.0], [2.33, 0.1, 0.12, 0, 0.0]], { arc: [0.6, 1.4], sides: 14, box: 1, shade: 0.3 }), fabric(7, 0.75, 2));
  put(body, loft([[1.55, 0.375, 0.27, 0, -0.01], [1.88, 0.36, 0.235, 0, 0], [2.07, 0.325, 0.2, 0, 0], [2.23, 0.2, 0.165, 0, 0.0], [2.36, 0.115, 0.13, 0, 0]], { arc: [0.57, 1.43], sides: 14, box: 1, shade: 0.2 }), fabric(6, 0.8, 3));

  // ---------- the head ----------
  const neck = new THREE.Group(); neck.position.set(0, 2.3, 0.07); neck.rotation.order = 'YXZ'; body.add(neck);
  const ash = mat({ map: paint(32, 64, (u, v) => { const n = 0.8 + N.fbm(u, v, 5) * 0.4, k = Math.pow(clamp(v * 1.15, 0, 1), 1.6); return [L(16, 132, k) * n, L(15, 126, k) * n, L(16, 114, k) * n]; }), vertexColors: true });   // skin: black at the top of the arm, bone at the fingertips
  put(neck, loft([[-0.22, 0.05, 0.055, 0, -0.04], [-0.05, 0.04, 0.045, 0, -0.01], [0.08, 0.05, 0.06, 0, 0]], { sides: 6 }), mat({ color: 0x2a2826, vertexColors: true }));
  // the hood: long, coming to a drooping point behind, and hanging forward past the face
  const hoodM = fabric(5, 0, 4); hoodM.side = THREE.DoubleSide;
  put(neck, loft([[-0.16, 0.19, 0.19, 0, -0.03], [0.02, 0.165, 0.185, 0, -0.01], [0.2, 0.168, 0.2, 0, 0.0], [0.36, 0.165, 0.2, 0, 0.0], [0.5, 0.125, 0.16, 0, -0.025], [0.6, 0.065, 0.09, 0, -0.09], [0.67, 0.015, 0.03, 0, -0.17]], { arc: [0.63, 1.37], sides: 12, box: 1, shade: 0.2 }), hoodM);
  const face = new THREE.Group(); face.position.set(0, 0.2, 0); neck.add(face);
  // the mask: two halves, hinged at the temples. Eyes shut, black tears, a small contented mouth.
  const HEAD = [[-0.235, 0.028, 0.045, 0, 0.055], [-0.2, 0.052, 0.085, 0, 0.035], [-0.12, 0.083, 0.115, 0, 0.018], [-0.02, 0.104, 0.128, 0, 0.01], [0.09, 0.112, 0.133, 0, 0.005], [0.19, 0.095, 0.115, 0, 0], [0.25, 0.05, 0.06, 0, 0]];
  const mask = mat({ map: paint(128, 128, mottled(0xaaa391, { seed: 31, amt: 0.22, grain: 0.03, cells: 6 }), (g) => {
    const px = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    for (let i = 0; i < 34; i++) px('rgba(20,18,20,0.10)', i, 0, 1, 128), px('rgba(20,18,20,0.10)', 127 - i, 0, 1, 128);
    const soft = (x, y, rx, ry, c, a) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
    for (const s of [-1, 1]) {
      const x = 64 + s * 10.5; soft(x, 56, 9, 9, '34,24,28', 0.95); soft(64 + s * 15, 78, 6, 16, '30,24,26', 0.5);
      g.strokeStyle = '#0c090a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 5.5, 56); g.quadraticCurveTo(x, 60.5, x + 5.5, 56); g.stroke();       // the lid, closed
      for (let k = -2; k <= 2; k++) px('#0c090a', x + k * 2.3 | 0, 59, 1, 3);
      for (const [d, w, l] of [[-2, 2, 40], [2, 1, 26], [4, 1, 14]]) { const q = g.createLinearGradient(0, 59, 0, 59 + l); q.addColorStop(0, 'rgba(8,6,8,0.95)'); q.addColorStop(1, 'rgba(8,6,8,0)'); g.fillStyle = q; g.fillRect(x + d * s | 0, 59, w, l); }
      g.strokeStyle = 'rgba(40,32,32,0.5)'; g.beginPath(); g.moveTo(x - 6 * s, 45); g.quadraticCurveTo(x, 41, x + 7 * s, 46); g.stroke();
    }
    px('rgba(30,22,22,0.4)', 62, 60, 1, 14); px('rgba(30,22,22,0.55)', 61, 74, 6, 2); soft(64, 88, 8, 5, '60,30,32', 0.55);
    g.strokeStyle = '#1a0c0e'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(57, 86); g.quadraticCurveTo(64, 90, 71, 86); g.stroke();
    g.strokeStyle = 'rgba(16,10,12,0.85)'; g.lineWidth = 1; g.beginPath(); g.moveTo(64, 0); for (let y = 6; y < 128; y += 7) g.lineTo(64 + (r() - 0.5) * 1.6, y); g.stroke();                       // the seam it opens along
    for (let i = 0; i < 5; i++) { let x = 64, y = 10 + r() * 90; g.beginPath(); g.moveTo(x, y); const s = r() < 0.5 ? -1 : 1; for (let k = 0; k < 4; k++) { x += s * (2 + r() * 4); y += (r() - 0.5) * 8; g.lineTo(x, y); } g.stroke(); }
  }), vertexColors: true, side: THREE.FrontSide }), flesh = mat({ map: paint(64, 64, (u, v) => { const n = N.fbm(u * 2, v * 2, 6), q = 0.45 + n * 0.75 - Math.pow(Math.sin(v * 60 + n * 9) * 0.5 + 0.5, 6) * 0.3; return [96 * q, 20 * q, 18 * q]; }), emissive: 0x0c0101, side: THREE.BackSide }), bone = mat({ color: 0xcfc6ac, emissive: 0x18150f });
  const halves = [-1, 1].map((s) => {
    const h = new THREE.Group(); h.position.set(s * 0.1, 0, -0.02); face.add(h); const arc = s < 0 ? [0.2, 0.5] : [0.5, 0.8], g = loft(HEAD, { arc, sides: 5, box: 0.95, shade: 0.12 });
    put(h, g, mask, -s * 0.1, 0, 0.02); put(h, g, flesh, -s * 0.1, 0, 0.02).scale.set(0.96, 0.97, 0.96);
    for (let i = 0; i < 11; i++) {                                                                                     // teeth all down the inside of the seam
      const y = -0.2 + i * 0.041, len = 0.055 + Math.sin(i * 2.7) * 0.014 + (i > 3 && i < 8 ? 0.022 : 0), t = put(h, new THREE.ConeGeometry(0.0105, len, 4), bone, -s * 0.088, y, 0.118 - Math.pow((y - 0.02) * 2.3, 2) * 0.16);
      t.rotation.set(-0.95, 0, s * 1.15);
    }
    return h;
  });
  const throat = put(face, loft([[-0.2, 0.03, 0.03, 0, 0.01], [-0.08, 0.075, 0.06], [0.08, 0.08, 0.065], [0.2, 0.05, 0.04]], { sides: 7 }), mat({ map: paint(32, 32, (u, v) => { const q = 0.6 + 0.4 * Math.sin(v * 40); return [52 * q * v, 6 * q * v, 6 * q * v]; }), emissive: 0x080000, vertexColors: true }));
  put(face, loft([[-0.2, 0.05, 0.06, 0, -0.03], [0, 0.098, 0.1, 0, -0.03], [0.22, 0.08, 0.09, 0, -0.03]], { arc: [0.7, 1.3], sides: 6 }), hoodM);
  // hair: wet black cords falling out of the hood either side of the face
  const cords = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const c = put(neck, loft([[-0.5 - r() * 0.45, 0.003, 0.003], [-0.2, 0.011, 0.009], [0.05, 0.013, 0.012]], { sides: 4, shade: 0 }), mat({ color: 0x100e10, specular: 0x0e1012, shininess: 14 }), s * (0.075 + i * 0.022), 0.34 - i * 0.05, 0.155 - i * 0.022); c.userData.p = r() * 6; cords.push(c); }
  // the eyes: shut and dark from far off; close to, red comes through the lids, and there are more of them than there should be
  const eyes = []; { const tex = paint(32, 32, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2, k = Math.pow(clamp(1 - d, 0, 1), 1.6); return [255, L(20, 225, Math.pow(k, 4)), L(14, 205, Math.pow(k, 4)), k * 255]; }, null, { card: true });
    for (const [x, y, s, h] of [[-0.05, 0.028, 0.115, 0], [0.05, 0.028, 0.115, 1], [-0.028, 0.105, 0.055, 0], [0.036, 0.118, 0.048, 1], [-0.058, 0.142, 0.04, 0]]) { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); e.position.set(x - (h ? 0.1 : -0.1), y, 0.165); e.scale.setScalar(s); e.userData.s = s; halves[h].add(e); eyes.push(e); } }

  // ---------- the arms: too long, and the hands longer still ----------
  const armRig = new THREE.Group(); body.add(armRig); const sleeveM = fabric(4, 0.8, 5), black = mat({ color: 0x171518, vertexColors: true });
  const makeArm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.255, 2.04, 0.02); armRig.add(sh); put(sh, loft([[-0.6, 0.034, 0.036], [-0.3, 0.042, 0.045], [0.02, 0.06, 0.062]], { sides: 6 }), black);
    put(sh, loft([[-0.62, 0.105, 0.12], [-0.3, 0.085, 0.095], [0.02, 0.085, 0.09], [0.07, 0.04, 0.05]], { sides: 8, box: 1 }), sleeveM);
    const el = new THREE.Group(); el.position.y = -0.6; sh.add(el); put(el, loft([[-0.55, 0.02, 0.024], [-0.4, 0.024, 0.027], [-0.12, 0.034, 0.036], [0, 0.036, 0.038], [0.03, 0.026, 0.028]], { sides: 6, shade: 0 }), ash);
    const wr = new THREE.Group(); wr.position.y = -0.55; el.add(wr); const pale = mat({ map: ash.map, vertexColors: true }); put(wr, loft([[-0.115, 0.043, 0.014], [-0.07, 0.046, 0.018], [0.01, 0.022, 0.022]], { sides: 6, shade: 0 }), mat({ color: 0x6f6a60, vertexColors: true }));
    const fingers = []; for (let i = 0; i < 5; i++) {
      const thumb = i === 4, f = new THREE.Group(), l1 = thumb ? 0.09 : 0.125 + (i === 1 || i === 2 ? 0.02 : 0), l2 = thumb ? 0.09 : 0.15; f.position.set(thumb ? -s * 0.04 : -0.034 + i * 0.0226, thumb ? -0.035 : -0.112, 0); wr.add(f);
      const m = mat({ color: 0x827c6e }), q = mat({ color: 0x9a9382 }); put(f, loft([[-l1, 0.0085, 0.0085], [0, 0.0115, 0.0115]], { sides: 4, shade: 0 }), m); const k = new THREE.Group(); k.position.y = -l1; f.add(k); put(k, loft([[-l2, 0.0015, 0.0015, 0, 0.012], [-l2 * 0.7, 0.007, 0.007], [0, 0.0098, 0.0098]], { sides: 4, shade: 0 }), q); fingers.push({ f, k, thumb, i });
    }
    return { sh, el, wr, fingers, s };
  };
  const arms = [makeArm(-1), makeArm(1)];
  // the bundle: old white swaddling, knotted, with nothing in it
  const bundle = new THREE.Group(); body.add(bundle); { const m = mat({ map: paint(64, 64, mottled(0x9a917c, { seed: 51, amt: 0.35 }), (g) => { g.lineWidth = 1; for (let i = -5; i < 9; i++) for (const d of [30, -30]) { const y = i * 17 + (d < 0 ? 38 : 0); g.strokeStyle = 'rgba(40,32,26,0.42)'; g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + d); g.stroke(); g.strokeStyle = 'rgba(255,250,230,0.1)'; g.beginPath(); g.moveTo(0, y + 1.5); g.lineTo(64, y + d + 1.5); g.stroke(); } g.fillStyle = '#5c5244'; g.fillRect(0, 22, 64, 3); for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(46,30,20,0.3)'; g.fillRect(r() * 64 | 0, r() * 64 | 0, 2 + r() * 5 | 0, 1 + r() * 4 | 0); } }), vertexColors: true });
    put(bundle, loft([[-0.27, 0.03, 0.03], [-0.2, 0.065, 0.06], [0, 0.092, 0.085], [0.12, 0.086, 0.082], [0.19, 0.07, 0.07], [0.215, 0.03, 0.03]], { sides: 9, box: 1, shade: 0 }), m);
    // the end by her face: the cloth folded up into a little hood, open towards her. Inside, folds going back into the dark, and nobody.
    const hd = new THREE.Group(); hd.position.y = 0.2; hd.rotation.y = 0.85; bundle.add(hd); const outer = mat({ map: m.map, vertexColors: true, side: THREE.DoubleSide }), pocket = mat({ map: paint(32, 32, (u, v) => { const front = clamp(1 - Math.abs(u - 0.5) * 2.6, 0, 1), q = (0.16 + front * 0.6) * (0.75 + 0.35 * Math.sin(v * 26 + N.at(4, u, v) * 5)); return [112 * q, 100 * q, 82 * q]; }), vertexColors: true, side: THREE.DoubleSide });
    put(hd, loft([[-0.05, 0.088, 0.086], [0.03, 0.098, 0.096, 0, -0.002], [0.1, 0.092, 0.092, 0, -0.004], [0.155, 0.066, 0.07, 0, -0.008], [0.185, 0.026, 0.03, 0, -0.012], [0.19, 0.002, 0.002, 0, -0.012]], { sides: 10, arc: [0.66, 1.34], box: 1, shade: 0 }), outer);
    put(hd, loft([[-0.045, 0.07, 0.055, 0, 0.012], [0.0, 0.08, 0.07, 0, -0.012], [0.09, 0.076, 0.07, 0, -0.012], [0.145, 0.04, 0.045, 0, -0.012]], { sides: 9, arc: [0.64, 1.36], box: 1, shade: 0 }), pocket);
    put(hd, loft([[-0.075, 0.087, 0.085], [-0.04, 0.09, 0.09], [-0.012, 0.074, 0.08, 0, 0.004], [-0.03, 0.045, 0.04, 0, 0.0]], { sides: 10, box: 1, shade: 0 }), outer);                 // the lower edge, tucked in
    const rim = new THREE.TorusGeometry(0.078, 0.0135, 5, 14); { const q = rim.attributes.position; for (let i = 0; i < q.count; i++) { const h = Math.atan2(q.getY(i), q.getX(i)); q.setZ(i, q.getZ(i) + Math.sin(h * 3 + 1) * 0.005 - Math.max(0, Math.sin(h)) * 0.035); } rim.scale(1.04, 1.18, 1); rim.setAttribute('color', new THREE.Float32BufferAttribute(new Array(q.count * 3).fill(1), 3)); rim.computeVertexNormals(); }
    put(hd, rim, outer, 0, 0.055, 0.05); }

  // ---------- what she stands on: the gown, gone to roots ----------
  // each one starts well inside the gown and goes wherever the gown goes, so none ever comes away from her
  const gownR = (y) => { let i = 1; while (i < PROF.length - 1 && PROF[i][0] < y) i++; const [a, b] = [PROF[i - 1], PROF[i]]; return L(a[2], b[2], clamp((y - a[0]) / (b[0] - a[0]), 0, 1)); };
  const TN = 11, TR = 5, COUNT = 34, tendrils = [], tGeo = new THREE.BufferGeometry(); {
    for (let k = 0; k < COUNT; k++) { const a = k / COUNT * 6.283 + (r() - 0.5) * 0.3, big = k % 4 === 0, h0 = big ? 0.5 + r() * 0.35 : 0.1 + r() * 0.4, r0 = gownR(h0) * 0.45, reach = gownR(h0) * 0.55 + (big ? 1.0 + r() * 0.75 : 0.4 + r() * 0.8), curl = (r() - 0.5) * 1.5, b = []; for (let s = 0; s <= TN; s++) { const u = s / TN, q = a + curl * u * u, d = r0 + u * reach; b.push([Math.cos(q) * d, h0 * Math.pow(1 - u, 1.7) + 0.03 + (big ? Math.sin(u * 7 + k) * 0.05 * u * (1 - u) * 4 : 0), Math.sin(q) * d]); } tendrils.push({ b, a, ph: r() * 6, w: big ? 0.085 + r() * 0.035 : 0.03 + r() * 0.03 }); }
    const idx = []; for (let k = 0; k < COUNT; k++) for (let s = 0; s < TN; s++) for (let q = 0; q < TR; q++) { const o = k * (TN + 1) * TR, a = o + s * TR + q, b = o + s * TR + (q + 1) % TR; idx.push(a, a + TR, b, b, a + TR, b + TR); }
    tGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * (TN + 1) * TR * 3), 3)); tGeo.setIndex(idx);
    // the same cloth as the gown, folds running along them: it's the dress that's reaching
    const uv = []; for (let k = 0; k < COUNT; k++) for (let s = 0; s <= TN; s++) for (let q = 0; q < TR; q++) uv.push(k * 0.137 + Math.abs(q / TR * 2 - 1) * (tendrils[k].w > 0.08 ? 0.24 : 0.1), 0.04 + s / TN * 0.45); tGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(tGeo, mat({ map: gownM.map, color: 0x929292, side: THREE.DoubleSide })); m.frustumCulled = false; monster.add(m);
  }
  const _p = Array.from({ length: TN + 1 }, () => new THREE.Vector3()), _t = new THREE.Vector3(), _r = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const crawlStep = (t, trail, crawl, stir) => {
    const pos = tGeo.attributes.position; let v = 0;
    body.updateMatrix();
    for (const d of tendrils) {
      const o = d.b[0]; _r.set(o[0], o[1], o[2] - 0.04 - trail * Math.pow(Math.max(0, 1.3 - o[1]), 2) * 0.3).applyMatrix4(body.matrix); _r.x -= o[0]; _r.y -= o[1]; _r.z -= o[2]; d.root = [o[0] + _r.x, o[1] + _r.y, o[2] + _r.z];
      for (let s = 0; s <= TN; s++) { const u = s / TN, b = d.b[s], sp = 1 + crawl * 2.5 + stir, w = Math.sin(t * 0.9 * sp + d.ph + u * 4.5) * 0.16 * u, lift = Math.max(0, Math.sin(t * 1.2 * sp + d.ph + u * 3)) * (0.05 + stir * 0.22) * u, pull = Math.sin(t * 3.2 + d.ph) * 0.22 * u * crawl; const f = (1 - u) * (1 - u); _p[s].set(b[0] - Math.sin(d.a) * w + _r.x * f, b[1] + lift + trail * u * 0.2 + _r.y * f, b[2] + Math.cos(d.a) * w - trail * u * u * 1.1 + pull + _r.z * f); }
      for (let s = 0; s <= TN; s++) { _t.subVectors(_p[Math.min(TN, s + 1)], _p[Math.max(0, s - 1)]).normalize(); _a.crossVectors(_t, UP); if (_a.lengthSq() < 1e-4) _a.set(1, 0, 0); _a.normalize(); _b.crossVectors(_t, _a); const w = d.w * Math.pow(1 - s / TN, 1.15) + 0.004; for (let q = 0; q < TR; q++) { const h = q / TR * 6.283, c = Math.cos(h) * w, e = Math.sin(h) * w; pos.setXYZ(v++, _p[s].x + _a.x * c + _b.x * e, _p[s].y + _a.y * c + _b.y * e, _p[s].z + _a.z * c + _b.z * e); } }
    }
    pos.needsUpdate = true; tGeo.computeVertexNormals();
  };
  // black flakes coming off her, and the cold light behind her head that keeps the shape readable
  const SM = 120, sGeo = new THREE.BufferGeometry(), sPos = new Float32Array(SM * 3), sVel = [], fresh = (i) => { const a = r() * 6.283, q = 0.2 + r() * 0.35; sPos[i * 3] = Math.cos(a) * q; sPos[i * 3 + 1] = 0.2 + r() * 1.9; sPos[i * 3 + 2] = Math.sin(a) * q; return [Math.cos(a) * 0.1 * (0.4 + r()), 0.05 + r() * 0.16, Math.sin(a) * 0.1 * (0.4 + r()), 1 + r() * 3]; };
  for (let i = 0; i < SM; i++) sVel.push(fresh(i)); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); const flakes = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0x0c0b0c, size: 0.045, transparent: true, opacity: 0.8 })); flakes.frustumCulled = false; monster.add(flakes);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: paint(64, 64, (u, v) => { const d = clamp(1 - Math.hypot(u - 0.5, v - 0.5) * 2, 0, 1); return [255, 255, 255, d * d * 235]; }, null, { card: true }), color: 0xd4ddd6, transparent: true, opacity: 0.26, depthWrite: false })); halo.position.set(0, 2.45, 0);
  halo.onBeforeRender = (_, __, cam) => { const e = halo.matrixWorld.elements, c = cam.matrixWorld.elements, x = e[12] - c[12], y = e[13] - c[13], z = e[14] - c[14], q = 0.75 / (Math.hypot(x, y, z) || 1); e[12] += x * q; e[13] += y * q; e[14] += z * q; };   // always behind her, whoever's looking and from wherever
  halo.scale.set(2.9, 2.9, 1); monster.add(halo);
  const maw = new THREE.PointLight(0xff2a18, 0, 2.6); maw.position.set(0, 2.5, 0.45); monster.add(maw);

  // ---------- poses: [shoulder x, z, elbow x, z, wrist x, z], written for her left; the right mirrors z ----------
  const CRADLE = [[-0.52, -0.4, -1.12, 1.2, -0.35, 0.5], [-0.42, -0.4, -1.3, 1.12, -0.35, 0.5]], REACH = [-1.42, -0.2, -0.14, -0.1, 0.25, 0], LIFT = [-1.5, -0.5, 0, 0.65, 0.1, 0];
  let look = 0; const M = { group: monster, attack: null, parts: { gown: base, body, tendrils } }; let facing = 0, hunt = 0, open = 0, lunge = 0, lift = 0, bite = 0, headYaw = 0, wt = -1, spin = null, armYaw = 0, go = 0; const STRETCH = (2.5 - 0.7) / 2.2;
  M.grab = (victim) => { M.attack = { t: 0.7, victim, ate: false, screeched: false }; }; M.drop = () => { M.attack = null; }; M.eat = () => { if (M.attack) { M.attack.ate = true; M.attack.t = Math.max(M.attack.t, 2.5); } }; M.faceWorld = (v) => face.getWorldPosition(v);
  M.update = (dt, t, s) => {
    const A = M.attack; if (A) { A.t += dt * (A.ate ? 1 : STRETCH); if (!A.ate) A.t = Math.min(A.t, 2.49); if (A.ate && A.t > 3.6) M.attack = null; } const at = A ? A.t : 0, k = (q) => Math.min(1, dt * q);
    if (s.mode === 'wail' && !A) { wt = wt < 0 ? 0 : wt + dt; } else { wt = -1; spin = null; } const crying = wt > 1.25;
    monster.position.set(s.x, s.y || 0, s.z); go += ((A ? 0 : s.speed || 0) - go) * k(4); if (!A) { let d = (s.face || 0) - facing; d = Math.atan2(Math.sin(d), Math.cos(d)); facing += d * k(s.mode === 'lock' ? 4 : 1.5); } monster.rotation.y = facing;
    const hunting = A || s.mode === 'hunt' || s.mode === 'lock' || s.mode === 'grab' || s.mode === 'wail', listen = s.mode === 'listen' ? 1 : 0, seek = s.mode === 'search' && !A ? 1 : 0; hunt += ((s.mode === 'hunt' ? 0.85 : hunting ? 1 : seek * 0.5) - hunt) * k(2.5); look += (seek - look) * k(2);
    open += ((A ? (at < 2.3 ? 0.1 : Math.min(1, (at - 2.3) / 0.35)) : crying ? 1 : 0) - open) * k(crying ? 14 : 7); lunge += ((A && at > 0.7 && at < 1.4 ? 1 : 0) - lunge) * k(8); lift = A ? ease((at - 1.2) / 1.0) : Math.max(0, lift - dt * 2); bite = A ? ease((at - 2.4) / 0.6) : 0; if (A) Object.assign(A, { lift, bite, lunge, open });
    const mov = clamp(go / 1.5, 0, 1), calm = 1 - hunt, rock = Math.sin(t * 1.15), step = Math.sin(t * 3.2);
    body.position.y = 0.04 + Math.sin(t * 0.6) * 0.03 + mov * Math.abs(step) * 0.1; body.rotation.x = A ? (lunge * 0.12 + bite * 0.06) * Math.cos(armYaw) : 0.05 * calm + mov * 0.2 + hunt * 0.08; body.rotation.z = rock * 0.045 * calm + mov * step * 0.07; body.rotation.y = Math.sin(t * 0.2) * 0.1 * calm + Math.sin(t * 0.8) * 0.22 * look;
    if (crying) { body.rotation.x = -0.2 + Math.sin(t * 31) * 0.015; body.position.y += 0.12; } else if (wt >= 0) { body.rotation.x *= 0.3; }          // held quite still, then thrown back
    // calm, her head is bowed over what she's holding; when something makes a noise it comes up, slowly, and tilts
    const twitch = (wt >= 0 ? 0 : hunt) * (1 - look) * Math.sin(t * 7) * Math.sin(t * 2.3) * 0.28 + look * Math.sin(t * 0.8 + 0.6) * 0.3; neck.rotation.z = (0.24 + rock * 0.05) * calm * (1 - listen) + listen * 0.5 + twitch; neck.rotation.x = L(0.3 * calm * (1 - listen) + Math.sin(t * 0.3) * 0.03 - open * 0.2, -0.04, lift);
    arms.forEach((a, i) => { const c = CRADLE[i], q = hunt, jit = Math.sin(t * 6 + i * 2) * 0.05 * hunt, P = c.map((x, j) => L(L(x, REACH[j], q), LIFT[j], lift)), m = -a.s; const feel = look * Math.sin(t * 1.7 + i * 2.6); a.sh.rotation.set(P[0] + jit * (1 - look) + rock * 0.03 * calm - feel * 0.3, 0, P[1] * m + feel * 0.12); a.el.rotation.set(P[2] + feel * 0.28 - look * 0.1, 0, P[3] * m * (1 - look * 0.75)); a.wr.rotation.set(P[4], 0, P[5] * m);
      for (const f of a.fingers) { const sp = f.thumb ? -a.s * 0.75 : (f.i - 1.5) * 0.13, curl = L(0.5 + Math.max(0, Math.sin(t * 1.15 * 2 + f.i * 0.7)) * 0.16, 0.22 + Math.sin(t * 5 + f.i * 1.3 + i) * 0.14, hunt); f.f.rotation.set(-curl * (f.thumb ? 0.5 : 0.8), 0, sp * (0.35 + hunt)); f.k.rotation.x = -curl * 1.25 - bite * 0.5; } });
    const hold = 1 - ease(hunt * 2.4); bundle.visible = hold > 0.02; bundle.scale.setScalar(Math.max(0.01, hold)); bundle.rotation.set(-0.15, 0.08, 1.2 + rock * 0.07, 'YXZ');       // taken back into the dark when she hunts
    if (bundle.visible) {                                              // it lies on her forearms, wherever the rocking takes them
      armRig.updateMatrix(); _b.set(0, 0, 0); for (const a of arms) { a.sh.updateMatrix(); a.el.updateMatrix(); a.wr.updateMatrix(); _b.add(_a.set(0, 0.02, 0).applyMatrix4(a.wr.matrix).applyMatrix4(a.el.matrix).applyMatrix4(a.sh.matrix).applyMatrix4(armRig.matrix)); }
      _b.multiplyScalar(0.5); bundle.position.set(L(_b.x - 0.02, 0, hunt), L(_b.y + 0.105, 1.6, hunt), L(_b.z - 0.035, 0.05, hunt)); }
    // the face comes apart
    halves[0].rotation.y = -open * 1.15; halves[1].rotation.y = open * 1.15; halves.forEach((h, i) => { h.position.x = (i ? 1 : -1) * (0.1 + open * 0.035); h.rotation.z = (i ? -1 : 1) * open * 0.16; }); throat.scale.set(1 + open * 0.5, 1 + open * 0.15, 0.5 + open * 0.7); maw.intensity = open * 0.45;
    const near = A ? 1 : Math.max(clamp((3.9 - s.dist) / 2.2, 0, 1), hunt * 0.85); eyes.forEach((e, i) => { const late = i < 2 ? 1 : clamp(near * 1.8 - 0.8, 0, 1); e.material.opacity = near * late * (1 - open) * (0.74 + 0.26 * Math.sin(t * 13 + i * 2)); e.scale.setScalar(e.userData.s * (0.8 + near * 0.3 + open * 0.4)); });
    cords.forEach((c) => { c.rotation.set(-neck.rotation.x * 0.8 - mov * 0.3 + Math.sin(t * 1.1 + c.userData.p) * 0.05, 0, -neck.rotation.z * 0.8 + Math.sin(t * 0.9 + c.userData.p) * 0.05); });
    let rel = 0; if (s.look) { rel = Math.atan2(s.look.x - s.x, s.look.z - s.z) - facing - body.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); } if (A) { if (at > 0.75) headYaw += (rel - headYaw) * k(16); } else headYaw += (((hunting || listen) && s.look ? clamp(rel, -1.3, 1.3) : 0) - headYaw) * k(3); if (wt >= 0 && s.look) {                              // her head goes round to you, the long way, in jerks, with nothing else of her moving
      if (!spin) { const way = rel >= headYaw ? -1 : 1; spin = { from: headYaw, way }; }
      const q = clamp((wt - 0.35) / 0.8, 0, 1), j = (Math.floor(q * 5) + ease(Math.min(1, (q * 5 % 1) * 2.2))) / 5; headYaw = q >= 1 ? rel : L(spin.from, rel + spin.way * 6.283, Math.min(1, j));
      neck.rotation.z = crying ? Math.sin(t * 37) * 0.05 : 0.35 * Math.sin(q * 3.14); if (crying) neck.rotation.x = -0.32 + Math.sin(t * 43) * 0.03;
    } neck.rotation.y = headYaw + look * Math.sin(t * 0.8) * 0.85; armYaw += ((A ? rel : 0) - armYaw) * k(A ? 10 : 3); armRig.rotation.y = armYaw;
    crawlStep(t, A ? 0 : go * 0.6, mov, hunt * 0.8);
    for (let i = 0; i < base.count; i++) { const y = rest[i * 3 + 1]; if (y > 1.3) continue; const q = 1.3 - y, x = rest[i * 3], z = rest[i * 3 + 2], ph = Math.atan2(z, x) * 3 + y * 6, c = 1 + Math.sin(t * 1.4 + ph) * 0.05 * q; base.setXYZ(i, x * c, y, z * c - (A ? 0 : go * 0.6) * q * q * 0.3); } base.needsUpdate = true;
    for (let i = 0; i < SM; i++) { const v = sVel[i]; v[3] -= dt; for (let j = 0; j < 3; j++) sPos[i * 3 + j] += v[j] * dt; if (v[3] < 0) sVel[i] = fresh(i); } sGeo.attributes.position.needsUpdate = true;
  };
  return M;
}
