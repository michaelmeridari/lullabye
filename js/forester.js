// The Forester. The road is dangerous, but it's the road. Leave it for the deep trees and something that was standing
// there all along starts to follow: it only moves when you aren't looking. Go back and it lets you. Don't, and it
// takes you, and that's all. Nothing distracts it, nothing hurts it.
//   straying(m, over, dt) → m        how far along it is with you, 0..1. over: metres past the line (W.stray)
//   const F = createForester(scene, groundY)
//   F.update(dt, t, { x, z, m, out: ±1, yaw }) → 'step' when it has moved     (null: nobody's straying)
//   F.take(x, z, out)  F.taking (seconds, or -1)  F.face(v)  where its face is     F.pos
import * as THREE from 'three';
import { TEX, mat, loft, cross, card, paint, mottled, rng } from './art.js';

export const FOREST = { slow: 10, fast: 2.2, deep: 14, back: 6, stages: [0.12, 0.42, 0.7] };
export function straying(m, over, dt) {
  if (over <= 0) return Math.max(0, m - dt / FOREST.back);
  const k = Math.min(1, over / FOREST.deep); return Math.min(1, m + dt / (FOREST.slow + (FOREST.fast - FOREST.slow) * k));
}

export function createForester(scene, groundY, clear = () => true) {
  const PI = Math.PI, root = new THREE.Group(), r = rng(91); root.visible = false; scene.add(root);
  const bark = mat({ map: TEX.bark(), color: 0xd0c4b4, vertexColors: true }), moss = mat({ map: TEX.bark(), color: 0x94986e, vertexColors: true });
  // a mask: a slice of pale birch with the eyes burnt through, and no mouth
  const mask = mat({ emissive: 0x3a362e, map: paint(32, 48, mottled(0xb8b0a0, { seed: 5, amt: 0.3, grain: 0.1 }), (g) => { g.fillStyle = '#0c0907'; g.beginPath(); g.ellipse(11, 20, 3.4, 5.5, 0.12, 0, 7); g.ellipse(21, 20, 3.4, 5.5, -0.12, 0, 7); g.fill(); g.fillStyle = 'rgba(20,14,10,0.7)'; for (const [x, y, h] of [[10, 25, 13], [21, 25, 17], [15, 5, 6]]) g.fillRect(x, y, 1, h); g.fillStyle = 'rgba(40,34,28,0.7)'; for (let i = 0; i < 9; i++) g.fillRect(r() * 28, r() * 46, 2 + r() * 5, 1); }) });
  const put = (p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
  const limb = (l, a, b) => loft([[0, a, a], [l * 0.3, a * 0.72, a * 0.8], [l * 0.55, a * 0.9, a * 0.85], [l, b, b]], { sides: 6, box: 1, shade: 0.3 });
  // legs like two young trees, a body like a third
  for (const s of [-1, 1]) { put(root, limb(2.3, 0.17, 0.12), bark, s * 0.24, -0.1, 0, 0, s, s * 0.05); for (let i = 0; i < 3; i++) put(root, limb(0.6, 0.07, 0.02), bark, s * 0.24, 0.05, 0, PI / 2 - 0.25, i * 2.1 + s, 0); }
  put(root, loft([[-0.25, 0.2, 0.14], [0, 0.4, 0.2], [0.25, 0.26, 0.19]], { sides: 7, box: 0.9, shade: 0.3 }), bark, 0, 2.1, 0);
  const top = new THREE.Group(); top.position.y = 2.1; root.add(top);
  put(top, loft([[0, 0.2, 0.17], [0.4, 0.17, 0.15], [1.1, 0.34, 0.22], [1.6, 0.38, 0.22], [1.85, 0.16, 0.14], [2.2, 0.1, 0.1]], { sides: 8, box: 0.9, shade: 0.35 }), bark);
  put(top, loft([[0.9, 0.36, 0.25], [1.5, 0.43, 0.28], [1.75, 0.3, 0.2]], { sides: 7, box: 1, shade: 0.4 }), moss);
  const head = new THREE.Group(); head.position.set(0, 2.2, 0.06); top.add(head);
  put(head, loft([[-0.1, 0.1, 0.1], [0.12, 0.19, 0.17], [0.45, 0.17, 0.16], [0.6, 0.07, 0.07]], { sides: 7, box: 0.9, shade: 0.4 }), bark); put(head, new THREE.PlaneGeometry(0.36, 0.56), mask, 0, 0.22, 0.19, 0.06);
  for (const s of [-1, 1]) for (const [a, l, y] of [[0.55, 0.95, 0.5], [1.05, 0.7, 0.42], [0.2, 0.7, 0.55]]) put(head, limb(l, 0.045, 0.012), bark, s * 0.07, y, -0.02, -0.15, 0, -s * a); put(head, cross(1.7, 1.2), card(TEX.twigs(1), { color: 0x6a6258 }), 0, 0.55, -0.05);
  // arms that reach the ground, three joints, too many fingers
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(); a.position.set(s * 0.36, 1.58, 0); top.add(a); put(a, limb(1.5, 0.095, 0.065), bark, 0, 0, 0, PI); const b = new THREE.Group(); b.position.y = -1.45; a.add(b); put(b, limb(1.5, 0.075, 0.05), bark, 0, 0, 0, PI); const h = new THREE.Group(); h.position.y = -1.45; b.add(h); for (let i = 0; i < 5; i++) put(h, limb(0.62 + (i % 2) * 0.16, 0.028, 0.008), bark, (i - 2) * 0.035, 0, 0, PI + (i % 2 ? 0.2 : -0.1), 0, (i - 2) * 0.2); return { a, b, h, s }; });

  let wait = 0, taking = -1, reach = 0, seed = 0; const from = new THREE.Vector3();
  const F = {
    root, get taking() { return taking; }, pos: root.position,
    face(v) { return v.set(0, 0.22, 0.2).applyMatrix4(head.matrixWorld); },
    take(x, z, out) { taking = 0; root.visible = true; root.position.set(x + out * 2.1, groundY(x + out * 2.1, z) - 0.7, z); from.set(x, 0, z); },      // (it stoops to you)
    done() { taking = -1; root.visible = false; wait = 0; },
    update(dt, t, s) {
      let moved = null;
      if (taking >= 0) { taking += dt; reach += (1 - reach) * Math.min(1, dt * 9); root.rotation.y = Math.atan2(from.x - root.position.x, from.z - root.position.z); }
      else {
        reach += ((s ? Math.max(0, s.m - 0.7) : 0) - reach) * Math.min(1, dt * 3);
        if (!s || s.m < 0.3) { root.visible = false; wait = 0; return null; }
        // it never moves while you're looking, not until the end. You look back and it's nearer
        const dx = root.position.x - s.x, dz = root.position.z - s.z, d = Math.hypot(dx, dz) || 1, seen = root.visible && (-Math.sin(s.yaw) * dx - Math.cos(s.yaw) * dz) / d > 0.6, want = 21 - 17 * Math.min(1, (s.m - 0.3) / 0.65);
        wait -= dt; if (wait <= 0 && (!root.visible || (!seen || s.m > 0.85) && Math.abs(d - want) > 1.6)) { wait = 1.1; seed++; let x, z; for (let i = 0; i < 9; i++) { const a = Math.sin(seed * 12.9 + i * 2.3) * (0.4 + i * 0.07); x = s.x + s.out * Math.cos(a) * want; z = s.z + Math.sin(a) * want; if (clear(s.x, s.z, x, z)) break; } root.position.set(x, groundY(x, z), z); root.visible = true; moved = 'step'; }
        root.rotation.y = Math.atan2(s.x - root.position.x, s.z - root.position.z);
      }
      top.rotation.set(0.08 + reach * 0.42, 0, Math.sin(t * 0.7) * 0.02); head.rotation.set(-reach * 0.1, 0, 0.16 + Math.sin(t * 0.43) * 0.05);
      for (const { a, b, h, s: q } of arms) { a.rotation.set(-0.05 - reach * 1.0, 0, q * (0.1 + reach * 0.75)); b.rotation.set(-0.1 - reach * 0.55, 0, -q * reach * 1.15); h.rotation.set(-reach * 0.3, 0, -q * reach * 0.5); }
      root.updateMatrixWorld(); return moved;
    },
  };
  return F;
}
