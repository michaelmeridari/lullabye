// The air: sky, fog, the light of the day and the night, lamps, torches, and the picture itself (small, grainy,
// a little drained). Everyone in a town shares one clock, so it gets dark for everybody at once.
//   const air = createAir({ scene, camera, renderer });
//   air.lamp({ x, y, z, c, i, d, when, flick, below })   a light in the world: only the nearest few burn at a time
//   air.glow(material, colour, when)                      something that shines by itself (a bulb, a window)
//   air.update(dt, t, at, inside)   air.render()   air.setServerTime(ms)   air.override: null | 'day' | 'night' | 'fog'
import * as THREE from 'three';
import { noiseTile, paint, snap, TEX } from './art.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const LINES = 288;                          // the picture is this many lines high
export const DAY = 24 * 60;                        // seconds: a whole day and night
const LOOKS = {
  day:   { fog: 0x989075, near: 9, far: 105, top: 0x6d6756, cloud: 0xb9b092, amt: 0.75, ha: 0xc8c0a4, hg: 0x625843, hi: 1.06, sc: 0xe8dcc0, sun: 0.55, mist: 0.1, sat: 0.86, con: 1.14, lift: 0x04060a, vig: 0.75, shade: 0.8 },
  night: { fog: 0x0b0f16, near: 3, far: 58, top: 0x05070b, cloud: 0x161c26, amt: 0.6, ha: 0x54647e, hg: 0x15161a, hi: 0.4, sc: 0x7d93b8, sun: 0.16, mist: 0.05, sat: 0.95, con: 1.08, lift: 0x03050b, vig: 0.9, shade: 0.6 },
  fog:   { fog: 0x73766f, near: 1.5, far: 27, top: 0x676a64, cloud: 0x7d8079, amt: 0.4, ha: 0xa3a69c, hg: 0x4a4a42, hi: 0.86, sc: 0xc8c8bc, sun: 0.12, mist: 0.42, sat: 0.55, con: 1.1, lift: 0x04060a, vig: 0.85, shade: 0.7 },
  murk:  { fog: 0x11151a, near: 1.5, far: 24, top: 0x0b0e13, cloud: 0x161b22, amt: 0.4, ha: 0x54606e, hg: 0x15161a, hi: 0.42, sc: 0x7d8ca0, sun: 0.08, mist: 0.22, sat: 0.7, con: 1.08, lift: 0x03050b, vig: 0.95, shade: 0.55 },   // fog at night
};
const HEX = new Set(['fog', 'top', 'cloud', 'ha', 'hg', 'sc', 'lift']);
const pack = (L) => { const o = {}; for (const k in L) o[k] = HEX.has(k) ? new THREE.Color(L[k]) : L[k]; return o; };
const PACK = Object.fromEntries(Object.entries(LOOKS).map(([k, L]) => [k, pack(L)]));
const ease = (cur, to, k) => { for (const q in cur) if (HEX.has(q)) cur[q].lerp(to[q], k); else cur[q] = lerp(cur[q], to[q], k); };

// how dark it is (0 day .. 1 night) and how foggy, s seconds into the town's life
export function skyAt(s) {
  const n = Math.floor(s / DAY), p = (s / DAY) - n;
  const night = ramp(p, 0.56, 0.66) - ramp(p, 0.92, 1);
  const h = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, at = 0.12 + h * 0.5;            // about every third day a fog comes in for a while
  const fog = (n * 7 + 3) % 3 === 0 ? ramp(p, at, at + 0.05) - ramp(p, at + 0.17, at + 0.24) : 0;
  return { night, fog, p };
}

export function createAir({ scene, camera, renderer, seed = 41 }) {
  const N = noiseTile(seed), cur = pack(LOOKS.day), want = pack(LOOKS.day), v3 = new THREE.Vector3();
  const all = (l) => { l.layers.enableAll(); return l; };                  // the weapon is drawn on its own layer, and lit the same
  const hemi = all(new THREE.HemisphereLight(0xffffff, 0x404040, 1)), sun = all(new THREE.DirectionalLight(0xffffff, 1)); sun.position.set(-26, 34, -30); scene.add(hemi, sun);
  const fog = scene.fog = new THREE.Fog(0, 1, 10);

  const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uAmt: { value: 0 }, uT: { value: 0 }, uN: { value: paint(128, 128, (u, v) => { const n = N.fbm(u, v, 4) * 255; return [n, n, n]; }) } };
  skyU.uN.value.magFilter = THREE.LinearFilter;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 uTop, uHor, uCloud; uniform float uAmt, uT; uniform sampler2D uN;
    void main(){ vec3 v = normalize(d); float h = max(v.y, 0.0); vec2 p = v.xz / (h + 0.18) * 0.16; float n = texture2D(uN, p + vec2(uT, 0.0)).r * 0.6 + texture2D(uN, p * 2.3 - vec2(uT * 1.6, 0.3)).r * 0.4;
      vec3 c = mix(uHor, uTop, smoothstep(0.0, 0.55, h)); c = mix(c, uCloud, smoothstep(0.38, 0.72, n) * uAmt * smoothstep(0.02, 0.22, h)); gl_FragColor = vec4(c, 1.0); }` }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

  // banks of mist that drift along the ground near you
  const mistM = new THREE.MeshBasicMaterial({ map: TEX.mist(), transparent: true, depthWrite: false }), mists = [];
  for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.2), mistM); m.renderOrder = 3; m.userData = { a: (i * 7.31) % 1 * 60 - 30, b: (i * 3.77) % 1 * 60 - 30, y: 0.9 + (i % 5) * 0.18 }; scene.add(m); mists.push(m); }

  // ---------- lamps: many in the world, eight burning ----------
  const lamps = [], glows = [], pool = [];
  for (let i = 0; i < 8; i++) { const l = all(new THREE.PointLight(0xffffff, 0, 8, 1.6)); l.userData.src = null; l.userData.k = 0; scene.add(l); pool.push(l); }
  const lamp = (s) => { const o = { c: 0xffc98a, i: 1, d: 8, when: 'always', flick: 0, below: false, on: true, ...s }; lamps.push(o); return o; };
  const glow = (m, c, when = 'always', src = null) => { glows.push({ m, c: new THREE.Color(c), when, src, em: !!m.emissiveMap }); return m; };
  const flick = (s, t) => (s.flick === 'bad' ? (Math.sin(t * 23 + s.x) > 0.72 || Math.sin(t * 3.1 + s.z) > 0.93 ? 0.15 : 1) : s.flick ? 0.88 + Math.sin(t * 9 + s.x) * 0.07 + Math.sin(t * 23 + s.z) * 0.05 : 1);
  // a torch: a beam from where you hold it; one spare for a friend's
  const beam = () => { const l = all(new THREE.SpotLight(0xfff0d4, 0, 38, 0.46, 0.8, 1)); scene.add(l, l.target); return l; };
  const torch = beam(), torch2 = beam();

  // ---------- the picture ----------
  const target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);      // (fine depth: the default is so coarse that glass and wall, slab and dirt fight for the same place)
  const post = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: target.texture }, sat: { value: 1 }, con: { value: 1 }, vig: { value: 1 }, lift: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform float sat, con, vig; uniform vec3 lift; varying vec2 u;
    float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    void main(){ vec3 c = texture2D(t, u).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, sat); c = c * c * (con - 1.0) * 1.6 + c * (2.0 - con) + lift * (1.0 - l);
      c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - 0.8, 0.0));
      vec2 q = u - 0.5; c *= 1.0 - dot(q, q) * vig; c += (b2(gl_FragCoord.xy * 0.5) * 0.25 + b2(gl_FragCoord.xy) - 0.5) / 36.0; c = floor(c * 32.0 + 0.5) / 32.0; gl_FragColor = vec4(c, 1.0); }` });
  const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); q.frustumCulled = false; postScene.add(q); }

  let offset = 0, first = true;
  const blobM = new THREE.MeshBasicMaterial({ map: TEX.blob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const water = new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const air = {
    override: null, night: 0, fogged: 0, dark: 0, lamp, glow, lamps, torch, torch2, blobM, water, target, cur,
    setServerTime(ms) { if (ms) offset = ms - Date.now(); },
    seconds: () => (Date.now() + offset) / 1000,
    resize() { const w = Math.round(LINES * innerWidth / innerHeight); renderer.setSize(w, LINES, false); target.setSize(w, LINES); snap.value.set(w * 0.42, LINES * 0.42); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
    // at: where you stand; place: how foggy this place always is (0..1); inside: 0 outdoors .. 1 underground
    update(dt, t, at, { place = 0, inside = 0, cold = 0 } = {}) {
      const s = skyAt(air.seconds()); let { night, fog: f } = s;
      if (air.override) { night = air.override === 'night' ? 1 : 0; f = air.override === 'fog' ? 1 : 0; }
      air.night = first ? night : lerp(air.night, night, Math.min(1, dt * 1.6)); air.fogged = first ? f : lerp(air.fogged, f, Math.min(1, dt * 1.2));
      const F = Math.max(air.fogged, place);
      ease(want, PACK.day, 1); ease(want, PACK.night, air.night);
      if (F > 0.001) for (const q in want) { const wet = HEX.has(q) ? v3 : null; if (wet) { const a = PACK.fog[q], b = PACK.murk[q]; want[q].r = lerp(want[q].r, lerp(a.r, b.r, air.night), F); want[q].g = lerp(want[q].g, lerp(a.g, b.g, air.night), F); want[q].b = lerp(want[q].b, lerp(a.b, b.b, air.night), F); } else want[q] = lerp(want[q], lerp(PACK.fog[q], PACK.murk[q], air.night), F); }
      ease(cur, want, first ? 1 : 1 - Math.exp(-dt * 2.2)); first = false;
      const c = cur; fog.color.copy(c.fog).multiplyScalar(1 - 0.93 * clamp((inside - 0.25) / 0.6)); fog.near = c.near; fog.far = c.far; skyU.uHor.value.copy(c.fog); skyU.uTop.value.copy(c.top); skyU.uCloud.value.copy(c.cloud); skyU.uAmt.value = c.amt; skyU.uT.value = t * 0.0016; sky.position.copy(camera.position);
      hemi.color.copy(c.ha); hemi.groundColor.copy(c.hg); hemi.intensity = lerp(c.hi, 0.3, inside); sun.color.copy(c.sc); sun.intensity = c.sun * (1 - inside);
      air.dark = Math.max(air.night, inside);                    // dark enough that a light helps, and gives you away
      blobM.opacity = c.shade; mistM.opacity = c.mist * (1 - inside); mistM.color.copy(c.fog).multiplyScalar(1.15); if (air.pane) air.pane.color.copy(c.fog).multiplyScalar(0.95); water.color.copy(c.fog).lerp(c.top, 0.55).multiplyScalar(0.9);
      const u = post.uniforms; u.sat.value = c.sat * (1 - 0.45 * cold); u.con.value = c.con; u.vig.value = c.vig; u.lift.value.copy(c.lift); u.lift.value.b += 0.05 * cold; u.lift.value.g += 0.015 * cold;
      mists.forEach((m, i) => { const q = m.userData, wrap = (a) => ((a % 60) + 90) % 60 - 30; m.position.set(at.x + wrap(q.a + t * (0.18 + i % 3 * 0.1) - at.x), q.y, at.z + wrap(q.b - at.z)); m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); m.visible = m.position.z < -12; });
      // the lamps that matter most from here: by how near, and how far they reach
      const power = (l) => (l.on ? (l.when === 'night' ? air.night : 1) * l.i * 2 : 0);
      const under = at.y < -0.6;
      for (const l of lamps) l.score = power(l) < 0.01 || (l.hand ? false : l.below ? at.y > -0.1 && !(at.x > 9 && at.x < 16 && at.z > 0 && at.z < 7) : under) ? 1e9 : Math.hypot(l.x - at.x, l.z - at.z) - l.d;
      const best = lamps.filter((l) => l.score < 60).sort((a, b) => a.score - b.score).slice(0, pool.length);
      for (const p of pool) { const q = p.userData; if (q.src && !best.includes(q.src)) { q.k -= dt * 4; if (q.k <= 0) { q.src = null; q.k = 0; } } else if (q.src) q.k = Math.min(1, q.k + dt * 4); }
      for (const l of best) if (!pool.some((p) => p.userData.src === l)) { const p = pool.find((q) => !q.userData.src); if (!p) break; p.userData.src = l; p.userData.k = 0; }
      for (const p of pool) { const l = p.userData.src; if (!l) { p.intensity = 0; continue; } p.color.setHex(l.c); p.distance = l.d; p.position.set(l.x, l.y, l.z); p.intensity = power(l) * flick(l, t) * p.userData.k; }
      for (const g of glows) { const k = (g.when === 'night' ? air.night : 1) * (g.src ? (g.src.on ? flick(g.src, t) : 0) : 1), col = g.em ? g.m.emissive : g.m.color, lo = g.em ? 0 : 0.18; col.copy(g.c).multiplyScalar(lerp(lo, 1, k)); }
    },
    render() {
      renderer.setRenderTarget(target); renderer.autoClear = false; renderer.setClearColor(fog.color, 1); renderer.clear();
      camera.layers.set(0); renderer.render(scene, camera);
      renderer.clearDepth(); camera.layers.set(1); renderer.render(scene, camera); camera.layers.set(0);     // the weapon, over the world
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    },
  };
  addEventListener('resize', air.resize); air.resize();
  return air;
}
