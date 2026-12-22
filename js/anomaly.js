// Places where something's wrong. Two kinds, for now:
//   hush   all sound dies. Nothing hears you in there, and you hear nothing: not your feet, not her song.
//   cold   it takes the warmth out of you: you slow, you hunger, and stay too long and it hurts. It slows the dead more.
// They move with every day of the shared clock, the same for everyone. You can't see them from far: dust that hangs
// still, a little frost. A stone thrown in shows you one.
//   placesFor(day) → [{ kind, x, z, r }]
//   const An = createAnomalies(scene, groundY)   An.at(x, z) → { hush, cold } (0..1)   An.hushed(x, z)   An.reveal(x, z)
//   An.update(dt, t, day, me)
import * as THREE from 'three';
import { roadX } from './world.js';
import { paint, noiseTile, rng } from './art.js';

export const HUSH_R = 5, COLD_R = 4;
// where they can be: [how far down, how far off the road's middle]. Never in the town, the checkpoints or a doorway.
const HUSH = [[-31, -9], [-57, 6], [-79, -5], [-131, 3], [-146, -3], [-166, 1], [-194, -4], [-222, 3], [-271, 9.6], [-323, 0], [-353, 0]];
const COLD = [[-27, 2], [-48, -3], [-74, 2], [-88, 1], [-136, -2], [-152, 1], [-181, 1], [-210, -2], [-229, 0], [-269, 0], [-289, 0], [-327, 0], [-344, 0], [-378, 0]];
export function placesFor(day) {
  const r = rng(((day * 7919) % 100003 + 100003) % 100003 + 17); for (let i = 0; i < 5; i++) r();
  const out = [], take = (from, n, kind, R) => { const l = [...from]; for (let k = 0; k < n && l.length; ) { const [z, off] = l.splice(r() * l.length | 0, 1)[0], x = roadX(z) + off; if (out.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + R + 6)) continue; out.push({ kind, x, z, r: R }); k++; } };
  take(HUSH, 4, 'hush', HUSH_R); take(COLD, 5, 'cold', COLD_R); return out;
}

export function createAnomalies(scene, groundY) {
  let day = null, list = [];
  const N = noiseTile(83), clamp = (x) => Math.max(0, Math.min(1, x));
  const frostT = paint(64, 64, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2, n = N.fbm(u, v, 6); return [206, 220, 232, clamp((1 - d) * 1.7) * clamp((n - 0.36) * 4) * 255]; }, null, { card: true });
  const make = (q) => {
    const g = new THREE.Group(), r = rng(Math.round(Math.abs(q.z * 31 + q.x * 7)) + 5), y = groundY(q.x, q.z); g.position.set(q.x, y, q.z); scene.add(g);
    if (q.kind === 'cold') { const m = new THREE.MeshBasicMaterial({ map: frostT, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), o = new THREE.Mesh(new THREE.PlaneGeometry(q.r * 2.1, q.r * 2.1).rotateX(-Math.PI / 2), m); o.position.y = 0.07; o.renderOrder = 2; g.add(o); q.skin = m; }
    // dust: in the hush it hangs dead still; in the cold it sifts slowly down
    const n = q.kind === 'hush' ? 90 : 60, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * q.r * 0.96; P.set([Math.cos(a) * d, 0.15 + r() * 2.6, Math.sin(a) * d], i * 3); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.dust = new THREE.PointsMaterial({ color: q.kind === 'hush' ? 0xe0d8c0 : 0xdce8f4, size: 0.035, transparent: true, opacity: 0, depthWrite: false }); q.dust.onBeforeCompile = (h) => { h.vertexShader = h.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = min(gl_PointSize, 2.5);\n#include <fog_vertex>'); }; q.points = new THREE.Points(G, q.dust); g.add(q.points); q.g = g; q.shown = 0;
  };
  const k = (q, x, z) => clamp((q.r - Math.hypot(x - q.x, z - q.z)) / 1.2);
  // your breath, in the cold
  const puffT = paint(32, 32, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return [230, 236, 240, clamp(1 - d) ** 1.6 * 255]; }, null, { card: true }), puffs = Array.from({ length: 3 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; s.userData.t = 9; scene.add(s); return s; }), fwd = new THREE.Vector3(); let puffIn = 0, puffN = 0;
  const An = {
    breathe(dt, cam, cold) {
      puffIn -= dt; if (cold > 0.3 && puffIn <= 0) { puffIn = 2.1; const s = puffs[puffN++ % 3]; cam.getWorldDirection(fwd); s.position.copy(cam.position).addScaledVector(fwd, 0.55); s.position.y -= 0.16; s.userData = { t: 0, v: fwd.clone().multiplyScalar(0.35), k: cold }; s.visible = true; }
      for (const s of puffs) { const u = s.userData; if (!s.visible) continue; u.t += dt; s.position.addScaledVector(u.v, dt * Math.exp(-u.t * 2)); s.position.y += dt * 0.05; s.scale.setScalar(0.12 + u.t * 0.3); s.material.opacity = 0.4 * u.k * Math.sin(Math.min(1, u.t / 1.5) * Math.PI); if (u.t > 1.5) s.visible = false; }
    },
    get list() { return list; },
    at(x, z) { const o = { hush: 0, cold: 0 }; if (z < 0) for (const q of list) o[q.kind] = Math.max(o[q.kind], k(q, x, z)); return o; },
    hushed: (x, z) => z < 0 && list.some((q) => q.kind === 'hush' && Math.hypot(x - q.x, z - q.z) < q.r),
    // something fell in: for a while you can see its edges. True if there was anything there.
    reveal(x, z) { let hit = null; for (const q of list) if (Math.hypot(x - q.x, z - q.z) < q.r + 0.3) { q.shown = 14; hit = q; } return hit; },
    update(dt, t, d, me) {
      if (d !== day) { for (const q of list) scene.remove(q.g); day = d; list = placesFor(d); list.forEach(make); }
      for (const q of list) {
        q.shown = Math.max(0, q.shown - dt); const far = Math.hypot(me.x - q.x, me.z - q.z), up = clamp(q.shown / 3), near = clamp((q.r + 6 - far) / 6); q.g.visible = far < 45 && (near > 0 || up > 0); if (!q.g.visible) continue;
        if (q.skin) q.skin.opacity = Math.max(near * 0.34, up * 0.8); q.dust.opacity = Math.max(near * 0.4, up * 0.95); q.dust.size = 0.03 + up * 0.035;
        if (q.kind === 'cold') q.points.position.y = -((t * 0.12) % 0.4); }
    },
  };
  return An;
}
