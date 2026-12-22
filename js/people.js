// The people: survivors (the players) and the workers the shamblers used to be.
//   const p = createSurvivor(scene, 'hood' | 'cap');  p.group; p.update(dt, t, { x, y, z, face, speed, crouch })
//   dressWorker(createShamblerModel(scene, seed), 'helmet' | 'vest' | 'mask')   puts clothes and a face on the
//   game's own shambler: every pose, lost limb and stagger carries on working.
import * as THREE from 'three';
import { DEFAULTS, colour } from './looks.js';
import { ITEMS } from './items.js';
import { weaponModel } from './gear.js';
import { blockGeo, mat, loft, merge, paint, mottled, noiseTile, rng, TEX } from './art.js';

const cloth = (base, draw, seed = 2, amt = 0.3) => paint(64, 64, mottled(base, { seed, amt, grain: 0.08 }), draw);
const grime = (g, r, n, from = 34) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '30,24,16' : '70,54,34'},${0.15 + r() * 0.3})`; g.fillRect(r() * 64 | 0, from + r() * (64 - from) | 0, 1 + r() * 5 | 0, 1 + r() * 4 | 0); } };

// a face, painted small: the middle of the texture is the front of the head
const face = ({ skin, hair, dead = false, stubble = 0, beard = false, seed = 1 }) => paint(64, 64, mottled(skin, { seed, amt: dead ? 0.35 : 0.12, grain: 0.04 }), (g) => {
  const r = rng(seed * 13 + 1), f = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  f('rgba(0,0,0,0.28)', 0, 48, 64, 16); f('rgba(0,0,0,0.16)', 21, 32, 3, 14); f('rgba(0,0,0,0.16)', 40, 32, 3, 14);      // under the jaw, the cheeks
  const sock = dead ? 'rgba(24,14,14,0.85)' : 'rgba(44,24,18,0.5)';
  if (dead) for (const x of [25, 34]) { f('rgba(40,28,30,0.45)', x - 2, 23, 9, 11); f(sock, x + 1, 24, 3, 9); f(sock, x, 26, 5, 5); }      // sunk, ringed
  else { f(sock, 24, 25, 7, 5); f(sock, 33, 25, 7, 5); }
  if (!dead) { f('#cfc8b8', 25, 27, 5, 2); f('#cfc8b8', 34, 27, 5, 2); f('#15110e', 27, 27, 2, 2); f('#15110e', 36, 27, 2, 2); f(hair, 24, 23, 7, 1); f(hair, 33, 23, 7, 1); }
  f('rgba(255,235,210,0.14)', 31, 24, 2, 10); f('rgba(0,0,0,0.35)', 30, 35, 4, 2);                                      // the nose
  if (dead) { f('#0a0404', 27, 40, 10, 8); f('#6a6048', 28, 40, 2, 2); f('#6a6048', 33, 40, 2, 2); f('rgba(70,10,8,0.85)', 26, 47, 12, 9); f('rgba(70,10,8,0.6)', 29, 56, 5, 8); for (let i = 0; i < 26; i++) f('rgba(40,30,34,0.35)', r() * 64 | 0, r() * 60 | 0, 1, 2 + r() * 5 | 0); }
  else f('rgba(70,30,26,0.75)', 28, 41, 8, 1);
  for (let i = 0; i < stubble; i++) f('rgba(30,24,20,0.45)', 21 + r() * 22 | 0, 37 + r() * 13 | 0, 1, 1);
  if (beard) { f(hair, 17, 30, 5, 14); f(hair, 42, 30, 5, 14); f(hair, 20, 38, 24, 14); f(hair, 26, 37, 12, 2); f('rgba(70,30,26,0.9)', 28, 41, 8, 1); f('rgba(0,0,0,0.25)', 24, 46, 16, 6); for (let i = 0; i < 40; i++) f(r() < 0.5 ? 'rgba(255,240,220,0.1)' : 'rgba(0,0,0,0.22)', 19 + r() * 26 | 0, 38 + r() * 13 | 0, 1, 2); }
  if (dead) { for (let x = 0; x < 64; x += 1) if (r() < 0.62) f(hair, x, r() * 5 | 0, 1, 6 + r() * (x > 18 && x < 46 ? 8 : 24) | 0); }        // what's left of it, in strands
  else { f(hair, 0, 0, 64, 15); f(hair, 0, 15, 17, 18); f(hair, 47, 15, 17, 18); for (let x = 17; x < 47; x += 2) f(hair, x, 15, 2, r() * 5 | 0); }
});
const HEAD = [[0, 0.055, 0.06, 0, -0.012], [0.05, 0.062, 0.07, 0, 0], [0.09, 0.08, 0.098, 0, 0.012], [0.16, 0.094, 0.108, 0, 0.01], [0.235, 0.099, 0.114, 0, 0], [0.295, 0.082, 0.096, 0, -0.004], [0.325, 0.04, 0.05, 0, -0.006]];
const fur = (c, seed = 5) => { const t = paint(32, 32, mottled(c, { seed, amt: 0.5, grain: 0.3, cells: 8 })); t.repeat.set(4, 1); return t; };

// folk: { coat, trousers, scarf } makes one of the townspeople instead: their own colours, nothing in their hands.
//   v.pose: 'sit' | 'warm' (hands to the fire) | 'sweep' | 'lean'
// look: which of the choices in looks.js a player has made (their coat, scarf, headgear, face...)
export function createSurvivor(scene, kind = 'cap', folk = null, look = null) {
  const L0 = look || DEFAULTS[kind === 'hood' ? 'hood' : 'cap'], css = (c) => '#' + c.toString(16).padStart(6, '0'), dim = (c, k) => [16, 8, 0].reduce((a, s2) => a | (((c >> s2) & 255) * k) << s2, 0);
  const hooded = kind === 'hood', r = rng(hooded ? 11 : 23);
  const g = new THREE.Group(); scene.add(g);
  const M = (map, o = {}) => mat({ map, vertexColors: true, ...o });
  const put = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  // the hooded one: a long waxed parka, olive. The other: a short quilted work jacket, faded blue, belted.
  const coatT = hooded ? cloth(colour(L0, 'coat'), (c) => {
    c.fillStyle = 'rgba(12,12,8,0.7)'; c.fillRect(32, 6, 1, 58); c.fillStyle = 'rgba(255,250,220,0.1)'; c.fillRect(33, 6, 1, 58);
    for (const x of [19, 37]) { c.fillStyle = 'rgba(12,12,8,0.5)'; c.strokeStyle = 'rgba(12,12,8,0.6)'; c.strokeRect(x + 0.5, 30.5, 8, 9); c.fillRect(x, 30, 9, 3); c.strokeRect(x + 0.5, 12.5, 7, 7); }
    c.fillStyle = 'rgba(14,12,8,0.45)'; c.fillRect(0, 27, 64, 1); grime(c, r, 60, 40);
  }, 31) : cloth(colour(L0, 'coat'), (c) => {
    for (let x = 0; x < 64; x += 5) { c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(x, 0, 1, 64); c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(x + 2, 0, 1, 64); }   // quilted in channels
    c.fillStyle = 'rgba(8,8,10,0.75)'; c.fillRect(32, 4, 1, 60); c.fillStyle = '#8a7a50'; for (const y of [12, 22, 32, 50]) c.fillRect(34, y, 2, 2);
    c.fillStyle = '#2b2018'; c.fillRect(0, 40, 64, 5); c.fillStyle = '#a89a68'; c.fillRect(29, 40, 7, 5); c.fillStyle = '#2b2018'; c.fillRect(31, 41, 3, 3);
    c.fillStyle = '#6a4438'; c.fillRect(17, 24, 8, 7); c.fillStyle = 'rgba(0,0,0,0.5)'; c.strokeStyle = 'rgba(200,180,150,0.4)'; c.strokeRect(17.5, 24.5, 7, 6);                        // a patch, sewn on
    grime(c, r, 50, 36);
  }, 32);
  const tint = (c) => (folk && c ? { color: c } : {}), coat = M(coatT, tint(folk?.coat)), sleeve = M(cloth(dim(colour(L0, 'coat'), 0.94), (c) => { if (!hooded) for (let y = 0; y < 64; y += 8) { c.fillStyle = 'rgba(0,0,0,0.32)'; c.fillRect(0, y, 64, 1); } c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 56, 64, 2); grime(c, r, 20, 40); }, 33), tint(folk?.coat));
  const trousers = M(cloth(colour(L0, 'legs'), (c) => { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(31, 0, 1, 64); grime(c, r, 50, 30); }, 34), tint(folk?.trousers)), boots = M(cloth(0x25201b, null, 35)), gloves = M(cloth(hooded ? 0x3a2c20 : 0x5a5348, null, 36));
  const scarf = M(cloth(colour(L0, 'scarf'), (c) => { for (let y = 0; y < 64; y += 6) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, y, 64, 2); } }, 37), tint(folk?.scarf));
  const hips = new THREE.Group(); g.add(hips); const torso = new THREE.Group(); hips.add(torso);
  put(torso, loft(hooded
    ? [[-0.46, 0.25, 0.19], [-0.2, 0.225, 0.17], [0.05, 0.2, 0.15], [0.3, 0.235, 0.155], [0.46, 0.265, 0.14], [0.535, 0.23, 0.115], [0.6, 0.08, 0.075]]
    : [[-0.17, 0.225, 0.165], [-0.02, 0.205, 0.15], [0.03, 0.2, 0.148], [0.28, 0.25, 0.168], [0.45, 0.275, 0.145], [0.53, 0.24, 0.12], [0.6, 0.08, 0.075]]), coat);
  // arms and legs, jointed as the shambler's are
  const arm = (s) => { const sh = new THREE.Group(); sh.position.set(s * 0.228, 0.475, 0); torso.add(sh); put(sh, loft([[-0.31, 0.056, 0.062], [-0.12, 0.065, 0.074], [0.0, 0.068, 0.078], [0.05, 0.045, 0.06]], { sides: 6 }), sleeve);
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el); put(el, loft([[-0.25, 0.053, 0.056], [-0.22, 0.056, 0.06], [0.02, 0.058, 0.063]], { sides: 6 }), sleeve); put(el, merge([[loft([[-0.38, 0.026, 0.036, 0, 0.012], [-0.32, 0.037, 0.047], [-0.24, 0.035, 0.036]], { sides: 6 })], [loft([[-0.075, 0.009, 0.01], [0, 0.015, 0.016]], { sides: 5 }), -s * 0.03, -0.27, 0.026, -0.35, 0, -s * 0.45]]), gloves); return { sh, el }; };
  const leg = (s) => { const hip = new THREE.Group(); hip.position.set(s * 0.1, 0, 0); hips.add(hip); put(hip, loft([[-0.46, 0.068, 0.076], [-0.2, 0.084, 0.095], [0.04, 0.094, 0.11]], { sides: 6 }), trousers);
    const kn = new THREE.Group(); kn.position.y = -0.45; hip.add(kn); put(kn, loft([[-0.26, 0.064, 0.07], [-0.12, 0.07, 0.08], [0.02, 0.068, 0.076]], { sides: 6 }), trousers);
    put(kn, loft([[-0.4, 0.062, 0.076], [-0.2, 0.068, 0.076]], { sides: 6 }), boots); put(kn, loft([[-0.47, 0.064, 0.14, 0, 0.055], [-0.42, 0.064, 0.14, 0, 0.055], [-0.37, 0.05, 0.085, 0, 0.02]], { sides: 6 }), boots); return { hip, kn }; };
  const L = arm(1), R = arm(-1), lL = leg(-1), lR = leg(1);
  // the head
  const neck = new THREE.Group(); neck.position.set(0, 0.57, 0.005); torso.add(neck);
  put(neck, loft(HEAD), M(face({ skin: colour(L0, 'skin'), hair: css(colour(L0, 'hair')), stubble: L0.beard === 1 ? 70 : 0, beard: L0.beard === 2, seed: hooded ? 3 : 4 })));
  put(neck, loft([[-0.045, 0.135, 0.13], [0.01, 0.13, 0.135, 0, 0.012], [0.05, 0.1, 0.11, 0, 0.012]], { shade: 0.5 }), scarf);
  const up = hooded && L0.head === 0, hatM = () => M(cloth(colour(L0, 'hat'), (c) => { for (let x = 0; x < 64; x += 3) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x, 0, 1, 64); } }, 48)), back = [0.66, 1.34];
  if (hooded) {
    const hood = M(coatT, { side: THREE.DoubleSide, ...tint(folk?.coat) }), rim = M(fur(0x6a5c48));
    if (up) {
      put(neck, loft([[-0.03, 0.15, 0.14, 0, -0.02], [0.1, 0.138, 0.145, 0, -0.012], [0.24, 0.138, 0.15, 0, -0.012], [0.34, 0.1, 0.115, 0, -0.02], [0.385, 0.02, 0.03, 0, -0.03]], { arc: back, sides: 8 }), hood);
      const ring = new THREE.TorusGeometry(0.118, 0.026, 5, 12); ring.scale(1, 1.42, 1.2); ring.setAttribute('color', new THREE.Float32BufferAttribute(new Array(ring.attributes.position.count * 3).fill(1), 3));
      put(neck, ring, rim, 0, 0.18, 0.072).rotation.x = -0.1;
      put(neck, loft([[0.045, 0.092, 0.116, 0, 0.018], [0.125, 0.099, 0.123, 0, 0.018]], { shade: 0.1 }), scarf);              // pulled up over the mouth
    } else {                                                    // thrown back: it lies in a heap behind the neck, fur uppermost
      put(torso, loft([[0.4, 0.13, 0.04, 0, -0.17], [0.47, 0.17, 0.08, 0, -0.175], [0.56, 0.16, 0.085, 0, -0.16], [0.61, 0.13, 0.06, 0, -0.14]], { sides: 8 }), hood); put(torso, loft([[0.575, 0.165, 0.09, 0, -0.135], [0.615, 0.16, 0.085, 0, -0.13], [0.64, 0.12, 0.05, 0, -0.125]], { sides: 8, shade: 0 }), rim);
    }
  }
  // hair, wherever the hat leaves it showing
  if (!up && L0.head !== 4) {
    const hairM = M(cloth(colour(L0, 'hair'), (c) => { for (let x = 0; x < 64; x += 2) { c.fillStyle = `rgba(${x % 4 ? '0,0,0' : '255,240,220'},0.14)`; c.fillRect(x, 0, 1, 64); } }, 49), { side: THREE.DoubleSide }), bare = L0.head === 5, topY = bare ? 0.352 : 0.24;
    if (bare) put(neck, loft([[0.225, 0.107, 0.121, 0, -0.006], [0.3, 0.1, 0.112, 0, -0.004], [0.335, 0.066, 0.078, 0, -0.006], [0.35, 0.02, 0.025, 0, -0.008]], { shade: 0.05 }), hairM);
    if (L0.style === 1) put(neck, loft([[-0.13, 0.115, 0.07, 0, -0.075], [0.0, 0.125, 0.11, 0, -0.03], [0.14, 0.114, 0.128, 0, -0.008], ...(bare ? [[0.26, 0.112, 0.125, 0, -0.006], [0.315, 0.096, 0.108, 0, -0.008], [0.348, 0.055, 0.065, 0, -0.01], [0.358, 0.01, 0.015, 0, -0.01]] : [[topY - 0.03, 0.109, 0.122, 0, -0.006]])], { arc: [0.7, 1.3], sides: 8 }), hairM);
    else if (L0.style === 2) { put(neck, loft([[0.04, 0.085, 0.1, 0, -0.012], [0.14, 0.106, 0.12, 0, -0.008], ...(bare ? [[0.26, 0.11, 0.123, 0, -0.006], [0.315, 0.094, 0.106, 0, -0.008], [0.35, 0.04, 0.05, 0, -0.01]] : [[topY - 0.03, 0.107, 0.12, 0, -0.006]])], { arc: [0.74, 1.26], sides: 7 }), hairM); put(neck, loft([[-0.05, 0.05, 0.05], [0.0, 0.062, 0.058], [0.05, 0.045, 0.045]], { sides: 7 }), hairM, 0, bare ? 0.19 : 0.1, -0.155); }
  }
  if (L0.head === 1) {
    const hide = M(cloth(0x54483a, null, 41)), f = M(fur(0x7d6c56));
    put(neck, loft([[0.225, 0.122, 0.136], [0.31, 0.126, 0.14], [0.385, 0.1, 0.112], [0.405, 0.05, 0.06]]), hide);
    put(neck, loft([[0.225, 0.09, 0.02, 0, 0.128], [0.325, 0.088, 0.018, 0, 0.146]], { sides: 6, box: 0.5 }), f);                 // the brow flap
    for (const s of [-1, 1]) { const e = put(neck, loft([[0.035, 0.02, 0.045], [0.12, 0.026, 0.066], [0.27, 0.024, 0.075]], { sides: 6, box: 0.5 }), f, s * 0.118, 0, -0.005); e.rotation.z = s * 0.16; }
  } else if (L0.head === 2) {                                  // knitted, pulled down, with a turn-up
    const k = hatM(); put(neck, loft([[0.225, 0.111, 0.125], [0.31, 0.112, 0.126], [0.375, 0.08, 0.092, 0, -0.008], [0.41, 0.03, 0.036, 0, -0.012]]), k); put(neck, loft([[0.205, 0.117, 0.131], [0.262, 0.119, 0.133], [0.268, 0.108, 0.122]], { shade: 0.1 }), k); put(neck, loft([[-0.028, 0.01, 0.01], [0, 0.03, 0.03], [0.028, 0.01, 0.01]], { sides: 6 }), k, 0, 0.425, -0.012);
  } else if (L0.head === 3) {                                  // a flat cap
    const k = hatM(); put(neck, loft([[0.25, 0.112, 0.126], [0.285, 0.116, 0.13], [0.31, 0.142, 0.158, 0, 0.012], [0.345, 0.118, 0.134, 0, 0.012], [0.358, 0.03, 0.04, 0, 0]]), k); put(neck, loft([[0.252, 0.074, 0.05, 0, 0.142], [0.268, 0.08, 0.05, 0, 0.128]], { sides: 8, shade: 0 }), k).rotation.x = 0.1;
  } else if (L0.head === 4) {                                  // a headscarf, knotted under the chin
    const k = M(cloth(colour(L0, 'hat'), (c) => { for (let y = 4; y < 64; y += 12) for (let x = 4 + (y % 24 ? 6 : 0); x < 64; x += 12) { c.fillStyle = 'rgba(225,215,190,0.55)'; c.fillRect(x, y, 2, 2); c.fillRect(x - 1, y + 1, 4, 1); } }, 50), { side: THREE.DoubleSide });
    put(neck, loft([[-0.06, 0.125, 0.085, 0, -0.06], [0.03, 0.112, 0.118, 0, -0.012], [0.16, 0.114, 0.13, 0, -0.002], [0.28, 0.108, 0.122, 0, 0.0], [0.34, 0.07, 0.085, 0, -0.008], [0.36, 0.01, 0.02, 0, -0.01]], { arc: [0.62, 1.38], sides: 9 }), k); put(neck, loft([[-0.03, 0.02, 0.016], [0.0, 0.036, 0.026], [0.03, 0.016, 0.014]], { sides: 6 }), k, 0, 0.0, 0.135); for (const s of [-1, 1]) put(neck, loft([[-0.1, 0.022, 0.006], [0, 0.012, 0.01]], { sides: 4 }), k, s * 0.018, -0.01, 0.14).rotation.set(0.15, 0, s * 0.35);
  }
  if (!hooded) {
    for (const s of [-1, 1]) put(torso, loft([[0.06, 0.018, 0.02, s * 0.15, 0.145], [0.32, 0.02, 0.022, s * 0.145, 0.158], [0.5, 0.02, 0.05, s * 0.13, 0.1]], { sides: 4 }), boots);
  }
  // what they carry: the hooded one a storm lantern, the other the pipe
  const hand = new THREE.Group(); hand.position.set(0, -0.34, 0.02); L.el.add(hand);
  const glass = new THREE.MeshBasicMaterial({ color: 0x4a4030 }), iron = M(TEX.rust(12));
  if (hooded) { put(hand, loft([[-0.3, 0.06, 0.06], [-0.26, 0.06, 0.06]], { sides: 6, box: 1 }), iron); put(hand, new THREE.CylinderGeometry(0.036, 0.046, 0.13, 6), glass, 0, -0.195, 0); put(hand, loft([[-0.13, 0.052, 0.052], [-0.08, 0.024, 0.024]], { sides: 6, box: 1 }), iron); put(hand, new THREE.CylinderGeometry(0.004, 0.004, 0.09, 4), glass, 0, -0.04, 0); }
  else if (!folk) { put(hand, loft([[-0.09, 0.022, 0.022], [0.06, 0.022, 0.022], [0.09, 0.034, 0.034], [0.12, 0.034, 0.034]], { sides: 7, box: 1 }), iron, 0, -0.02, 0.04).rotation.x = Math.PI / 2; put(hand, new THREE.CylinderGeometry(0.028, 0.028, 0.012, 7), glass, 0, -0.02, 0.165).rotation.x = Math.PI / 2; }   // the other: a tin torch
  const grip = new THREE.Group(); grip.position.set(0, -0.32, 0.02); R.el.add(grip);
  if (folk) { hand.visible = grip.visible = false; }
  const broom = folk?.broom ? new THREE.Group() : null; if (broom) { R.el.add(broom); broom.position.set(0, -0.3, 0.02); const wood = M(TEX.planks()); put(broom, loft([[-0.95, 0.014, 0.014], [0.45, 0.014, 0.014]], { sides: 5, box: 1 }), wood); put(broom, loft([[-0.3, 0.1, 0.05], [0, 0.03, 0.03]], { sides: 6 }), M(cloth(0x8a7648, null, 47)), 0, -0.9, 0); }
  // the weapon in their hand, and what they're wearing (packs, armour, overboots): each made the first time it's seen
  const arms = {}, wears = {}; let armed = '', wearing = null;
  const wield = (k) => { if (k === armed) return; if (arms[armed]) arms[armed].visible = false; armed = k; if (!arms[k]) { const m = arms[k] = weaponModel(k); m.rotation.set(Math.PI, Math.PI, 0); grip.add(m); } arms[k].visible = true; };
  const make = {
    satchel: (w) => { const m = M(cloth(0x5a3c28, (c) => { c.fillStyle = 'rgba(20,14,10,0.8)'; c.fillRect(0, 26, 64, 2); c.fillRect(14, 18, 4, 14); c.fillRect(46, 18, 4, 14); grime(c, r, 40); }, 51)); const b = put(w, loft([[-0.1, 0.15, 0.045], [0.13, 0.15, 0.05], [0.16, 0.13, 0.035]], { sides: 8, box: 0.8 }), m, -0.24, 0.02, -0.06); b.rotation.y = 1.35; const st = put(w, loft([[-0.36, 0.022, 0.008], [0.36, 0.022, 0.008]], { sides: 4, box: 1, shade: 0 }), m, 0.0, 0.32, hooded ? 0.17 : 0.165); st.rotation.set(0.1, 0, -0.62); },
    ruck: (w) => { const m = M(cloth(0x54563c, (c) => { c.fillStyle = 'rgba(14,14,8,0.8)'; c.fillRect(0, 22, 64, 2); c.fillRect(14, 0, 3, 64); c.fillRect(46, 0, 3, 64); grime(c, r, 40); }, 52)); put(w, loft([[0.06, 0.15, 0.07], [0.12, 0.17, 0.1], [0.38, 0.16, 0.095], [0.47, 0.12, 0.06]], { sides: 8, box: 0.5 }), m, 0, 0, -0.23); for (const s of [-1, 1]) put(w, loft([[0.1, 0.05, 0.05], [0.26, 0.05, 0.05]], { sides: 6, box: 0.7 }), m, s * 0.19, 0, -0.23); },
    frame: (w) => { const m = M(cloth(0x5c5338, (c) => { c.fillStyle = 'rgba(20,16,10,0.75)'; c.fillRect(0, 18, 64, 2); c.fillRect(10, 0, 3, 64); c.fillRect(50, 0, 3, 64); c.fillRect(20, 34, 24, 1); grime(c, r, 40); }, 42)); put(w, loft([[0.02, 0.17, 0.09], [0.08, 0.19, 0.115], [0.4, 0.185, 0.11], [0.5, 0.15, 0.08]], { sides: 8, box: 0.45 }), m, 0, 0, -0.25);
      put(w, loft([[-0.25, 0.085, 0.085], [0.25, 0.085, 0.085]], { sides: 7, box: 1, shade: 0 }), M(cloth(0x6e5e58, (c) => { for (const y of [12, 50]) { c.fillStyle = '#1e1812'; c.fillRect(0, y, 64, 3); } }, 43)), 0, 0.59, -0.25).rotation.z = Math.PI / 2; put(w, loft([[-0.09, 0.05, 0.05], [0, 0.058, 0.058]], { sides: 7, box: 1 }), M(TEX.rust(9)), 0.2, 0.12, -0.31); for (const s of [-1, 1]) put(w, loft([[-0.06, 0.012, 0.012], [0.78, 0.012, 0.012]], { sides: 5, box: 1 }), M(TEX.rust(9)), s * 0.17, 0, -0.15); },
    quilt: (w) => put(w, loft([[-0.02, 0.215, 0.15], [0.2, 0.225, 0.165], [0.44, 0.225, 0.155], [0.53, 0.15, 0.11]], { sides: 9, box: 0.45 }), M(cloth(0x4e5a44, (c) => { for (let y = 4; y < 64; y += 9) { c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, y, 64, 1); c.fillStyle = 'rgba(255,255,230,0.1)'; c.fillRect(0, y + 2, 64, 2); } c.fillStyle = '#16180f'; c.fillRect(32, 0, 1, 64); }, 53))),
    vest: (w) => { const m = M(cloth(0x4c5034, (c) => { c.fillStyle = 'rgba(12,14,6,0.8)'; for (const x of [18, 36, 0, 54]) for (const y of [22, 42]) { c.fillRect(x, y, 12, 1); c.fillRect(x, y + 14, 12, 1); c.fillRect(x, y, 1, 14); c.fillRect(x + 11, y, 1, 14); } c.fillRect(32, 0, 1, 64); grime(c, r, 40); }, 54)); put(w, loft([[0.04, 0.215, 0.155], [0.2, 0.225, 0.175], [0.42, 0.21, 0.165], [0.5, 0.15, 0.13]], { sides: 9, box: 0.55 }), m); for (const s of [-1, 1]) put(w, loft([[0, 0.05, 0.03], [0.11, 0.05, 0.03]], { sides: 6, box: 0.8 }), m, s * 0.09, 0.08, 0.185); },
    plate: (w) => { const m = M(TEX.rust(14)), n = M(TEX.sheet(35, 0x6a665e)); put(w, loft([[0.02, 0.2, 0.03], [0.24, 0.215, 0.035], [0.46, 0.17, 0.03]], { sides: 8, box: 0.8 }), n, 0, 0, 0.165); put(w, loft([[0.02, 0.2, 0.03], [0.46, 0.18, 0.03]], { sides: 8, box: 0.8 }), m, 0, 0, -0.155); for (const s of [-1, 1]) { put(w, loft([[-0.07, 0.1, 0.1], [0, 0.085, 0.09], [0.04, 0.03, 0.04]], { sides: 7 }), s > 0 ? m : n, s * 0.235, 0.47, 0); put(w, loft([[0, 0.02, 0.17], [0.05, 0.02, 0.17]], { sides: 5, box: 0.8 }), boots, s * 0.12, 0.47, 0); } },
  };
  // where they've been and how long they've lasted: a patch for each place, a stitch for each day
  let marked = '', badges = null;
  const mark = (code) => { if (code === marked) return; marked = code; if (badges) torso.remove(badges); badges = new THREE.Group(); torso.add(badges); const at = { o: [-0.12, 0.36, 0x8a6a2a], w: [0.12, 0.3, 0x3e5a3a], f: [-0.1, 0.17, 0x7a3a28], m: [0.13, 0.13, 0x3a5668], g: [0.0, 0.42, 0xb0a070] };
    for (const c of code) { const q = at[c]; if (q) { const b = put(badges, blockGeo(0.085, 0.075, 0.012, 1, { ao: 0 }), mat({ color: q[2] }), q[0], q[1], 0.158); b.rotation.set(-0.05, q[0] * 1.2, (q[1] * 37 % 1 - 0.5) * 0.4); } } for (let i = 0; i < (Number(code.slice(-1)) || 0); i++) put(badges, blockGeo(0.009, 0.05, 0.01, 1, { ao: 0 }), mat({ color: 0xd8d0b8 }), -0.06 + i * 0.02, 0.235, 0.168).rotation.z = i % 5 === 4 ? 1.1 : 0.06; };
  const wear = (code) => { if (code === wearing) return; wearing = code; for (const k in wears) wears[k].visible = false; for (const k of code.split(',')) { if (k === 'felt') continue; if (!make[k]) continue; if (!wears[k]) { wears[k] = new THREE.Group(); torso.add(wears[k]); make[k](wears[k]); } wears[k].visible = true; } };
  wield('pipe'); if (!folk) wear(',satchel,');
  let walk = 0, low = 0, blk = 0, held = 0;
  return { group: g, hand, glass, kind,
    update(dt, t, v) {
      g.position.set(v.x, v.y || 0, v.z); g.rotation.y = v.face || 0;
      const sp = v.speed || 0, mv = Math.min(1, sp / 1.2), br = Math.sin(t * 1.5 + (hooded ? 0 : 2)) * 0.012; walk += dt * (sp * 4.2); low += ((v.crouch ? 1 : 0) - low) * Math.min(1, dt * 9);
      const s = Math.sin(walk), sw = s * 0.5 * mv;
      hips.position.y = 0.92 - Math.abs(Math.cos(walk)) * 0.03 * mv - low * 0.36;
      lL.hip.rotation.x = sw - low * 1.35; lR.hip.rotation.x = -sw - low * 0.75; lL.kn.rotation.x = Math.max(0, -s) * 0.8 * mv + low * 1.5; lR.kn.rotation.x = Math.max(0, s) * 0.8 * mv + low * 1.65;
      torso.rotation.x = 0.05 + mv * 0.07 + low * 0.45 + br; torso.rotation.y = s * 0.06 * mv; neck.rotation.x = -br - low * 0.35; neck.rotation.y = Math.sin(t * 0.43 + (hooded ? 0 : 1.7)) * 0.3 * (1 - mv);
      L.sh.rotation.set(hooded ? -0.5 + sw * 0.15 : -sw * 0.8, 0, 0.1); L.el.rotation.set(hooded ? -0.75 : -0.25 - low * 0.5, 0, 0); R.sh.rotation.set(sw * 0.45 - 0.1, 0, -0.1); R.el.rotation.set(-0.5, 0, 0); grip.rotation.set(-0.5, 0, 0);
      wield(ITEMS[v.weapon] && ITEMS[v.weapon].slot === 'hand' ? v.weapon : 'pipe'); if (!folk && v.wear !== undefined) wear(v.wear || ',satchel,'); if (!folk) mark(v.marks || ''); if (folk) { grip.visible = !!v.armed; if (broom) broom.visible = v.pose === 'sweep'; } const q = (a, b, k) => a + (b - a) * k, e = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
      // a swing: drawn back, through, and home. v.swing: { t, kind: 'r2l' | 'l2r' | 'over' | 'heavy' }
      if (v.swing) { const T = v.swing.t, back = e(T / 0.07), hit = e((T - 0.05) / 0.13), home = 1 - e((T - 0.26) / 0.24), side = v.swing.kind === 'l2r' ? -1 : 1, over = v.swing.kind === 'over' || v.swing.kind === 'heavy', on = back * home;
        torso.rotation.y += (over ? q(-0.35, 0.3, hit) : side * q(-0.85, 0.8, hit)) * on; torso.rotation.x += (over ? q(-0.18, 0.38, hit) : 0.12 * hit) * on;
        R.sh.rotation.x = q(R.sh.rotation.x, over ? q(-2.8, -0.75, hit) : -1.3, on); R.sh.rotation.z = q(R.sh.rotation.z, over ? 0.1 : 0.15, on); R.el.rotation.x = q(-0.5, over ? q(-1.0, -0.15, hit) : -0.25, on); grip.rotation.x = q(-0.5, over ? q(-1.0, -0.35, hit) : -0.45, on); if (!hooded) L.sh.rotation.x = q(L.sh.rotation.x, -0.7, on); }
      // guard up: the pipe across in front of the face
      blk += ((v.block ? 1 : 0) - blk) * Math.min(1, dt * 14); if (blk > 0.01) { R.sh.rotation.x = q(R.sh.rotation.x, -1.25, blk); R.sh.rotation.z = q(R.sh.rotation.z, 0.25, blk); R.el.rotation.x = q(R.el.rotation.x, -0.95, blk); grip.rotation.set(q(grip.rotation.x, 0, blk), 0, 1.45 * blk); if (!hooded) { L.sh.rotation.x = q(L.sh.rotation.x, -1.2, blk); L.el.rotation.x = q(L.el.rotation.x, -1.0, blk); } torso.rotation.x += 0.1 * blk; }
      // in her hands: off the ground, kicking
      held += ((v.held ? 1 : 0) - held) * Math.min(1, dt * 8); if (held > 0.01) { const kick = Math.sin(t * 11); lL.hip.rotation.x = q(lL.hip.rotation.x, -0.35 + kick * 0.45, held); lR.hip.rotation.x = q(lR.hip.rotation.x, -0.35 - kick * 0.45, held); lL.kn.rotation.x = q(lL.kn.rotation.x, 0.7 - kick * 0.4, held); lR.kn.rotation.x = q(lR.kn.rotation.x, 0.7 + kick * 0.4, held); for (const a of [L, R]) { a.sh.rotation.x = q(a.sh.rotation.x, -1.9 + kick * 0.2, held); a.el.rotation.x = q(a.el.rotation.x, -0.8, held); } neck.rotation.x = q(neck.rotation.x, -0.5, held); }
      if (v.torch) { L.sh.rotation.x = q(L.sh.rotation.x, -0.95, 0.9); L.el.rotation.x = q(L.el.rotation.x, -0.55, 0.9); }       // holding the torch out
      if (folk && v.pose) {
        const sway = Math.sin(t * 0.6 + (v.x || 0) * 3);
        if (v.pose === 'sit') { hips.position.y = 0.5; for (const l of [lL, lR]) { l.hip.rotation.x = -1.45; l.kn.rotation.x = 1.35; } lL.hip.rotation.x -= 0.12; torso.rotation.x = 0.26 + sway * 0.03 + br; for (const a of [L, R]) { a.sh.rotation.x = -0.75 + sway * 0.04; a.el.rotation.x = -0.75; } neck.rotation.x = 0.1; }
        if (v.pose === 'warm') { torso.rotation.x = 0.16 + br; L.sh.rotation.x = -0.95 + sway * 0.05; R.sh.rotation.x = -0.9 - sway * 0.05; L.el.rotation.x = R.el.rotation.x = -0.6; }
        if (v.pose === 'lean') { torso.rotation.x = -0.06; L.sh.rotation.set(-0.6, 0, -0.45); R.sh.rotation.set(-0.6, 0, 0.45); L.el.rotation.x = R.el.rotation.x = -1.5; }
        if (v.pose === 'sweep') { const w = Math.sin(t * 2.2); torso.rotation.x = 0.3; torso.rotation.y = w * 0.25; R.sh.rotation.set(-0.75, 0, -0.1); R.el.rotation.x = -0.55; L.sh.rotation.set(-1.15, 0, -0.35); L.el.rotation.x = -0.6; if (broom) broom.rotation.set(0.75, 0, w * 0.25); }
      }
      if (hooded) hand.rotation.set(1.25 + Math.sin(t * 1.9) * 0.05 + s * 0.12 * mv, 0, Math.sin(t * 1.3) * 0.05);    // the lantern hangs straight down, swinging
    } };
}

// ---------- the workers ----------
const blood = (g, r, n) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${50 + r() * 30 | 0},10,8,${0.4 + r() * 0.4})`; g.fillRect(24 + r() * 18 | 0, r() * 34 | 0, 1 + r() * 5 | 0, 2 + r() * 8 | 0); } };
// kind 'own': one of us, dead: own = { kind, look, weapon } (looks.js)
export function dressWorker(model, kind = 'helmet', seed = 1, own = null) {
  const r = rng(seed * 57 + 9), M = (map, o = {}) => mat({ map, vertexColors: true, ...o });
  const over = own ? colour(own.look, 'coat') : { helmet: 0x34465a, vest: 0x3a3a38, mask: 0x3c4034 }[kind];
  const chestT = cloth(over, (c) => {
    if (own) {                                                  // the coat you made them: torn, and soaked down the front
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(31, 0, 2, 64); for (const y of [10, 22, 34, 46]) { c.fillStyle = '#a89c80'; c.fillRect(34, y, 2, 2); } c.fillStyle = 'rgba(10,8,6,0.8)'; for (let i = 0; i < 7; i++) c.fillRect(r() * 58 | 0, r() * 54 | 0, 2 + r() * 6 | 0, 1 + r() * 3 | 0);
    } else if (kind === 'helmet') {                                    // blue overalls: a bib and straps over a grey vest
      c.fillStyle = '#7a756a'; c.fillRect(0, 0, 64, 24); c.fillStyle = '#33455a'; c.fillRect(21, 14, 22, 12); for (const x of [21, 38, 6, 53]) c.fillRect(x, 0, 5, 24);
      c.fillStyle = '#a89c70'; c.fillRect(22, 13, 3, 3); c.fillRect(39, 13, 3, 3); c.strokeStyle = 'rgba(10,14,20,0.7)'; c.strokeRect(27.5, 17.5, 9, 7);
    } else if (kind === 'vest') {                               // a hi-vis vest gone brown, its bands dull
      c.fillStyle = '#8a5426'; c.fillRect(0, 0, 26, 50); c.fillRect(38, 0, 26, 50); c.fillStyle = '#7d7a72'; c.fillRect(26, 0, 12, 50);
      c.fillStyle = '#a8a690'; c.fillRect(0, 24, 26, 5); c.fillRect(38, 24, 26, 5); c.fillRect(19, 0, 4, 24); c.fillRect(41, 0, 4, 24); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(25, 0, 1, 50); c.fillRect(38, 0, 1, 50);
    } else {                                                    // a rubber apron, black and split
      c.fillStyle = '#1d1c1a'; c.fillRect(17, 8, 30, 56); c.fillStyle = 'rgba(190,190,170,0.13)'; c.fillRect(21, 10, 3, 50); c.fillStyle = '#3a3226'; c.fillRect(0, 34, 64, 3); c.fillRect(22, 0, 3, 9); c.fillRect(39, 0, 3, 9);
    }
    grime(c, r, 90, 10); blood(c, r, kind === 'mask' ? 5 : 11);
  }, seed + 50, 0.35);
  const top = M(chestT), leg = M(cloth(own ? colour(own.look, 'legs') : over, (c) => { grime(c, r, 90, 8); }, seed + 51, 0.4)), sleeve = M(cloth(kind === 'helmet' ? 0x7a756a : over, (c) => grime(c, r, 50, 10), seed + 52));
  const skinT = cloth(0x55584b, (c) => { for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(48,40,50,0.4)'; c.fillRect(r() * 64 | 0, r() * 64 | 0, 1, 4 + r() * 10 | 0); } for (let i = 0; i < 40; i++) { const y = 26 + r() * 38; c.fillStyle = `rgba(58,12,9,${(y - 20) / 60})`; c.fillRect(r() * 64 | 0, y | 0, 2 + r() * 6 | 0, 3 + r() * 8 | 0); } }, seed + 53), skin = M(skinT), boot = M(cloth(0x211d19, null, 35));
  const headM = M(face({ skin: 0xb0b19c, hair: own ? '#' + colour(own.look, 'hair').toString(16).padStart(6, '0') : ['#4a4238', '#5c564a', '#3c342c'][seed % 3], dead: true, seed: seed + 6 }));
  const add = (o, geo, m) => { const x = new THREE.Mesh(geo, m); o.add(x); return x; };
  const jobs = [];
  model.group.traverse((o) => { const q = o.isMesh && o.geometry.parameters; if (q && q.width) jobs.push([o, q.width, q.height]); });
  for (const [o, w, h] of jobs) {
    const is = (a, b) => Math.abs(w - a) < 0.004 && Math.abs(h - b) < 0.004, set = (geo, m) => { o.geometry = geo; o.material = m; };
    if (is(0.46, 0.6)) set(loft([[-0.36, 0.18, 0.13], [-0.2, 0.185, 0.13], [0.06, 0.215, 0.14, 0, -0.01], [0.19, 0.275, 0.13, 0, -0.025], [0.265, 0.25, 0.105, 0, -0.03], [0.335, 0.07, 0.07, 0, -0.01]]), top), own && (add(o, loft([[0.2, 0.13, 0.12, 0, 0.0], [0.27, 0.125, 0.12, 0, 0.01], [0.34, 0.095, 0.1, 0, 0.01]], { sides: 7 }), M(cloth(colour(own.look, 'scarf'), (c) => blood(c, r, 4), seed + 71))), own.kind === 'hood' && add(o, loft([[-0.78, 0.25, 0.2], [-0.5, 0.215, 0.165], [-0.3, 0.19, 0.14]], { sides: 9, box: 0.5 }), top));
    else if (is(0.16, 0.2)) o.visible = false;                                                                                  // (the blood's in the cloth now)
    else if (is(0.22, 0.27)) {
      set(loft(HEAD.map(([y, a, b, c, d]) => [y - 0.17, a * 1.03, b * 1.02, c, d])), headM);
      if (own) { const h = own.look.head, c = M(cloth(h === 0 ? over : h === 1 ? 0x4a3a2c : colour(own.look, 'hat'), (g) => grime(g, r, 40, 6), seed + 72)); if (h === 0) add(o, loft([[-0.16, 0.13, 0.14, 0, -0.02], [0.02, 0.135, 0.15, 0, -0.025], [0.15, 0.115, 0.13, 0, -0.02], [0.21, 0.05, 0.06, 0, -0.03]], { box: 0.95 }), c).position.z = -0.018; else if (h < 5) add(o, loft(h === 3 ? [[0.07, 0.12, 0.155, 0, 0.02], [0.12, 0.135, 0.15], [0.16, 0.07, 0.08]] : [[0.05, 0.118, 0.135], [0.14, 0.114, 0.13], [0.2, 0.05, 0.06]], { box: 0.9 }), c).rotation.z = 0.1; }
      if (kind === 'helmet') { const m = M(paint(32, 32, mottled(0xa87a34, { seed: 6, amt: 0.4 }), (c) => { c.fillStyle = 'rgba(20,16,12,0.8)'; c.fillRect(18, 4, 1, 14); c.fillRect(19, 12, 4, 1); })); add(o, loft([[0.055, 0.142, 0.17, 0, 0.022], [0.07, 0.118, 0.135], [0.14, 0.108, 0.124], [0.18, 0.05, 0.06]], { box: 0.9 }), m).rotation.z = 0.12; }
      if (kind === 'mask') { const rub = M(cloth(0x23231f, null, 44)); add(o, loft([[-0.12, 0.07, 0.105, 0, 0.012], [-0.02, 0.1, 0.124, 0, 0.012], [0.08, 0.104, 0.126, 0, 0.005], [0.16, 0.05, 0.06]]), rub); const can = add(o, new THREE.CylinderGeometry(0.036, 0.036, 0.09, 7), mat({ color: 0x4a4c3e })); can.rotation.x = Math.PI / 2 - 0.3; can.position.set(0, -0.085, 0.145); for (const s of [-1, 1]) { const e = add(o, new THREE.CylinderGeometry(0.028, 0.028, 0.02, 7), new THREE.MeshBasicMaterial({ color: 0x6f745c })); e.rotation.x = Math.PI / 2; e.position.set(s * 0.045, 0.012, 0.13); } }
    } else if (is(0.18, 0.06)) o.visible = false;                                  // (the rig's jaw: the mouth's painted now, and it poked through the chest)
    else if (is(0.035, 0.025)) { if (kind === 'mask') o.visible = false; o.scale.set(0.45, 0.6, 1); o.position.set(Math.sign(o.position.x) * 0.038, 0.176, 0.144); }
    else if (is(0.1, 0.32)) set(loft([[-0.16, 0.046, 0.052], [0.05, 0.06, 0.066], [0.13, 0.062, 0.07], [0.18, 0.04, 0.05]], { sides: 6 }), sleeve);
    else if (is(0.085, 0.3)) set(loft([[-0.15, 0.03, 0.034], [0.04, 0.044, 0.048], [0.16, 0.044, 0.05]], { sides: 6 }), kind === 'mask' ? sleeve : skin);
    else if (is(0.1, 0.14)) {                                       // a palm, four fingers and a thumb (on the inside, whichever arm it is)
      const side = Math.sign(o.parent.parent.position.x) || 1, f = [[loft([[-0.075, 0.041, 0.013, 0, 0.012], [-0.03, 0.046, 0.019], [0.06, 0.03, 0.028]], { sides: 6 })]];
      for (let k = 0; k < 4; k++) { const x = -0.033 + k * 0.022, len = [0.085, 0.105, 0.1, 0.075][side < 0 ? 3 - k : k]; f.push([loft([[-len, 0.0045, 0.005, 0, 0.034], [-len * 0.5, 0.0078, 0.0085, 0, 0.014], [0.01, 0.0095, 0.0105]], { sides: 4 }), x, -0.07, 0.01, 0, 0, (k - 1.5) * 0.07]); }
      f.push([loft([[-0.085, 0.0055, 0.006, 0, 0.022], [-0.04, 0.0095, 0.01, 0, 0.008], [0.01, 0.013, 0.014]], { sides: 4 }), -side * 0.04, -0.005, 0.014, -0.25, 0, -side * 0.6]); set(merge(f), skin);
      if (own && own.weapon && side > 0) { const w = weaponModel(own.weapon); w.rotation.set(Math.PI * 0.62, 0, 0.15); w.position.set(0, -0.06, 0.03); o.add(w); } }      // still holding on to it
    else if (is(0.14, 0.46)) set(loft([[-0.23, 0.066, 0.072], [0.05, 0.08, 0.09], [0.26, 0.088, 0.1]], { sides: 6 }), leg);
    else if (is(0.12, 0.44)) { set(loft([[-0.17, 0.062, 0.07], [0.02, 0.062, 0.072], [0.23, 0.064, 0.072]], { sides: 6 }), leg); add(o, loft([[-0.24, 0.06, 0.135, 0, 0.05], [-0.19, 0.06, 0.13, 0, 0.05], [-0.13, 0.055, 0.075, 0, 0.012]], { sides: 6 }), boot); }
  }
  return model;
}
