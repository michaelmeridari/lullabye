// The shambler's grey-box body: a zombie. Human-sized, thin, hunched, head lolling, arms reaching,
// a limping lurch. Its arms drawing back is the tell; then a raking swipe.
//   const m = createShamblerModel(scene, seed);
//   m.update(dt, t, { x, z, face, mode, t: modeTime, speed, hitT, hitHeavy })
import * as T from 'three';
import { SH } from './shambler.js';

// Limbs that came off lie about for a minute, then go.
const debris = [];
export function updateDebris(scene, dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.life -= dt;
    if (!d.rest) {
      d.vy -= 9.5 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
      d.m.rotation.x += d.sx * dt; d.m.rotation.z += d.sz * dt;
      if (d.m.position.y <= d.floor) {                       // it hits the ground: a bounce, then it lies there
        d.m.position.y = d.floor; d.vy *= -0.25; d.vx *= 0.5; d.vz *= 0.5; d.sx *= 0.4; d.sz *= 0.4;
        if (Math.abs(d.vy) < 0.6) { d.rest = true; d.m.rotation.x = Math.round(d.m.rotation.x / (Math.PI / 2)) * (Math.PI / 2); d.m.rotation.z = Math.PI / 2 * (d.sz > 0 ? 1 : -1); }
      }
    }
    if (d.life <= 0) { scene.remove(d.m); debris.splice(i, 1); }
  }
}

export function createShamblerModel(scene, seed = 1) {
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const tint = (base, v) => { const c = new T.Color(base); c.offsetHSL(0, 0, (rnd() - 0.5) * v); return c; };
  const lam = (c) => new T.MeshLambertMaterial({ color: c, flatShading: true });
  const skin = lam(tint(0x6d7062, 0.08)), shirt = lam(tint([0x4a4038, 0x3c4248, 0x50483a][seed % 3], 0.06)), trousers = lam(tint(0x2c2a28, 0.04)), wound = lam(0x3a1210);

  const g = new T.Group(); scene.add(g);
  const hips = new T.Group(); hips.position.y = 0.92; g.add(hips);
  const torso = new T.Group(); hips.add(torso);
  const chest = new T.Mesh(new T.BoxGeometry(0.46, 0.6, 0.26), shirt); chest.position.y = 0.32; torso.add(chest);
  const rip = new T.Mesh(new T.BoxGeometry(0.16, 0.2, 0.02), wound); rip.position.set(0.08 - rnd() * 0.16, 0.25, 0.135); torso.add(rip);
  const neck = new T.Group(); neck.position.y = 0.66; torso.add(neck);
  const head = new T.Mesh(new T.BoxGeometry(0.22, 0.27, 0.24), skin); head.position.set(0, 0.14, 0.03); neck.add(head);
  const jaw = new T.Mesh(new T.BoxGeometry(0.18, 0.06, 0.18), lam(0x3a2a26)); jaw.position.set(0, 0.0, 0.07); neck.add(jaw);
  const eyeM = new T.MeshBasicMaterial({ color: 0x9a9a80 });
  for (const x of [-0.05, 0.05]) { const e = new T.Mesh(new T.BoxGeometry(0.035, 0.025, 0.01), eyeM); e.position.set(x, 0.17, 0.155); neck.add(e); }

  const limb = (w, h, mat) => { const m = new T.Mesh(new T.BoxGeometry(w, h, w), mat); m.position.y = -h / 2; return m; };
  const arm = (side) => {
    const sh = new T.Group(); sh.position.set(side * 0.29, 0.56, 0); torso.add(sh);
    sh.add(limb(0.1, 0.32, shirt));
    const el = new T.Group(); el.position.y = -0.32; sh.add(el);
    el.add(limb(0.085, 0.3, skin));
    const hand = new T.Mesh(new T.BoxGeometry(0.1, 0.14, 0.05), skin); hand.position.y = -0.36; el.add(hand);
    return { sh, el, side };
  };
  const L = arm(-1), R = arm(1);
  // stumps: dark, wet ends shown where something came off
  const stump = (parent, y) => { const m = new T.Mesh(new T.BoxGeometry(0.1, 0.05, 0.1), wound); m.position.y = y; m.visible = false; parent.add(m); return m; };
  const stumps = { armL: stump(L.sh, -0.32), armR: stump(R.sh, -0.32) };
  const lost = new Set();
  const parts = { foreL: L.el, foreR: R.el, armL: L.sh, armR: R.sh, head: neck };
  // the bit that flies off: a copy of the part, thrown out into the world
  const throwOff = (limb) => {
    const src = parts[limb], g2 = new T.Group();
    src.updateWorldMatrix(true, false);
    if (limb === 'head') { const h = new T.Mesh(new T.BoxGeometry(0.22, 0.27, 0.24), skin); g2.add(h); }
    else {
      const fore = new T.Group(); fore.add(new T.Mesh(new T.BoxGeometry(0.085, 0.3, 0.085), skin));
      const hand = new T.Mesh(new T.BoxGeometry(0.1, 0.14, 0.05), skin); hand.position.y = -0.2; fore.add(hand);
      if (limb.startsWith('arm')) { const up = new T.Mesh(new T.BoxGeometry(0.1, 0.32, 0.1), shirt); up.position.y = 0.3; fore.add(up); fore.position.y = -0.15; }
      g2.add(fore);
    }
    const end = new T.Mesh(new T.BoxGeometry(0.1, 0.04, 0.1), wound); end.position.y = limb === 'head' ? -0.14 : limb.startsWith('arm') ? 0.47 : 0.16; g2.add(end);
    src.getWorldPosition(g2.position); g2.quaternion.setFromRotationMatrix(src.matrixWorld);
    scene.add(g2);
    const out = new T.Vector3(limb.endsWith('L') ? -1 : limb.endsWith('R') ? 1 : 0, 0, -0.5).applyQuaternion(g.quaternion);
    debris.push({ m: g2, vx: out.x * (1 + Math.random()) + (Math.random() - 0.5), vy: 1.5 + Math.random() * 2, vz: out.z * (1 + Math.random()) + (Math.random() - 0.5),
      sx: (Math.random() - 0.5) * 12, sz: (Math.random() - 0.5) * 12, floor: 0.06, life: 60, rest: false });
  };
  const drop = (limb, throwIt = true) => {
    if (lost.has(limb)) return;
    lost.add(limb); if (limb.startsWith('arm')) lost.add('fore' + limb.slice(3));
    if (throwIt) throwOff(limb);
    parts[limb].visible = false;
    if (limb.startsWith('arm')) { L.sh.visible = !lost.has('armL'); R.sh.visible = !lost.has('armR'); }
    // a stump shows at the joint above what's gone: the elbow for a forearm, the shoulder for an arm, the neck for a head
    for (const side of ['L', 'R']) stumps['arm' + side].visible = lost.has('fore' + side) && !lost.has('arm' + side);
    stumps.armL.position.y = stumps.armR.position.y = -0.32;
    headStump.visible = lost.has('head');
    shoulderStumps.L.visible = lost.has('armL'); shoulderStumps.R.visible = lost.has('armR');
  };
  const shoulderStumps = { L: (() => { const m = new T.Mesh(new T.BoxGeometry(0.11, 0.06, 0.11), wound); m.position.set(-0.29, 0.53, 0); m.visible = false; torso.add(m); return m; })(),
                           R: (() => { const m = new T.Mesh(new T.BoxGeometry(0.11, 0.06, 0.11), wound); m.position.set(0.29, 0.53, 0); m.visible = false; torso.add(m); return m; })() };
  const headStump = new T.Mesh(new T.BoxGeometry(0.12, 0.05, 0.12), wound); headStump.position.y = 0.66; headStump.visible = false; torso.add(headStump);
  const NAMES = ['foreL', 'foreR', 'armL', 'armR', 'head'];
  // a fresh one (it came back): everything where it should be
  const whole = () => {
    lost.clear();
    for (const n of NAMES) parts[n].visible = true;
    stumps.armL.visible = stumps.armR.visible = headStump.visible = shoulderStumps.L.visible = shoulderStumps.R.visible = false;
  };
  const leg = (side) => {
    const hip = new T.Group(); hip.position.set(side * 0.12, 0, 0); hips.add(hip);
    hip.add(limb(0.14, 0.46, trousers));
    const kn = new T.Group(); kn.position.y = -0.46; hip.add(kn);
    kn.add(limb(0.12, 0.44, trousers));
    return { hip, kn };
  };
  const legL = leg(-1), legR = leg(1);
  const limp = 0.6 + rnd() * 0.5, lean0 = 0.22 + rnd() * 0.15, loll = (rnd() - 0.5) * 0.6, phase = rnd() * 6;
  const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

  let walk = 0, face = 0, deadT = 0, downT = 0;
  const L0 = (a, b, k) => a + (b - a) * k;
  return {
    group: g,
    drop,
    // keep in step with the host's record (for anyone who missed the moment it came off)
    sync(mask) { if (mask === 31 && lost.size) whole(); NAMES.forEach((n, i) => { if (!(mask & (1 << i)) && !lost.has(n)) drop(n, false); }); },
    whole,
    update(dt, t, v) {
      g.position.set(v.x, v.y || 0, v.z);
      let d = (v.face || 0) - face; d = Math.atan2(Math.sin(d), Math.cos(d)); face += d * Math.min(1, dt * 6);
      g.rotation.y = face;
      if (v.mode === 'dead') {                         // crumples: knees go, then it pitches forward
        deadT += dt; const k = ease(deadT / 0.5), k2 = ease((deadT - 0.35) / 0.5);
        hips.position.y = 0.92 - k * 0.5 - k2 * 0.3; legL.kn.rotation.x = legR.kn.rotation.x = k * 1.6; legL.hip.rotation.x = legR.hip.rotation.x = -k * 1.2;
        torso.rotation.x = 0.4 + k2 * 1.1; neck.rotation.x = 0.6; L.sh.rotation.x = R.sh.rotation.x = -0.3 + k2 * 0.5; L.el.rotation.x = R.el.rotation.x = 0;
        torso.rotation.z = 0;
        return;
      }
      deadT = 0;
      if (v.mode === 'down' || v.mode === 'getup') {
        // knocked flat: it goes over backwards and lies there, twitching and clawing; then hauls itself up
        let k;
        if (v.mode === 'down') { downT += dt; k = ease(downT / 0.35); } else k = 1 - ease(v.t / SH.getUp);
        const tw = v.mode === 'down' ? Math.sin(t * 13 + phase) * 0.12 * (Math.sin(t * 2.1 + phase) > 0.3 ? 1 : 0.15) : 0;
        hips.position.y = 0.92 - k * 0.72;
        torso.rotation.x = L0(lean0, -1.45, k) + tw * 0.3; torso.rotation.z = tw * 0.4;
        legL.hip.rotation.x = -k * 1.35 + tw; legR.hip.rotation.x = -k * 1.5 - tw * 0.5;
        legL.kn.rotation.x = k * 0.3; legR.kn.rotation.x = k * 0.5 + Math.max(0, tw);
        neck.rotation.x = -k * 0.4 + tw; neck.rotation.z = tw;
        L.sh.rotation.set(L0(-1.2, -2.6, k) + tw * 2, 0, 0.3 * k); R.sh.rotation.set(L0(-1.2, -2.2, k) - tw * 2, 0, -0.3 * k);
        L.el.rotation.x = -0.6 * k + tw; R.el.rotation.x = -0.3 * k;
        jaw.rotation.x = 0.3 + Math.max(0, tw) * 2;
        return;
      }
      downT = 0;
      const speed = v.speed || 0, moving = Math.min(1, speed / 0.4);
      walk += dt * (1.2 + speed * 3.3);
      const sw = Math.sin(walk);
      // a lurching, uneven gait: one leg drags
      legL.hip.rotation.x = sw * 0.45 * moving; legR.hip.rotation.x = -sw * 0.45 * limp * moving;
      legL.kn.rotation.x = Math.max(0, -sw) * 0.6 * moving; legR.kn.rotation.x = Math.max(0, sw) * 0.3 * moving;
      hips.position.y = 0.92 - Math.abs(Math.sin(walk)) * 0.04 * moving;
      let lean = lean0 + moving * 0.12, armX = -1.25 - Math.sin(t * 1.3 + phase) * 0.1, armZ = 0.12, elbow = -0.2, sway = Math.sin(walk * 0.5) * 0.12 * moving + Math.sin(t * 0.7 + phase) * 0.04;
      let headX = 0.35, headZ = loll + Math.sin(t * 0.9 + phase) * 0.12, jawOpen = 0.1 + Math.max(0, Math.sin(t * 2.3 + phase)) * 0.1;
      if (v.mode === 'idle') { armX = -0.45 + Math.sin(t * 0.8 + phase) * 0.1; elbow = -0.35; headX = 0.6; }
      if (v.mode === 'windup') {                       // the tell: rears back, both arms drawn up and back
        const k = ease(v.t / (SH.windup * 0.75));
        lean = lean0 - 0.45 * k; armX = -1.25 - 1.5 * k; armZ = 0.12 + 0.35 * k; elbow = -0.2 - 0.9 * k; headX = 0.35 - 0.5 * k; jawOpen = 0.1 + 0.25 * k;
        sway = Math.sin(t * 34) * 0.03 * k;
      } else if (v.mode === 'recover') {               // the swipe rakes down, then it hangs there, open
        const k = ease(v.t / 0.12);
        lean = lean0 - 0.45 + 0.95 * k; armX = -2.75 + 2.6 * k; armZ = 0.47 - 0.4 * k; elbow = -1.1 + 1.0 * k; headX = 0.6; jawOpen = 0.25;
      } else if (v.mode === 'grabwind') {              // the grab's tell: arms thrust straight out, it lunges in
        const k = ease(v.t / (SH.grabWindup * 0.8));
        lean = lean0 + 0.25 * k; armX = -1.55 - 0.1 * k; armZ = 0.05 + 0.25 * k; elbow = 0; headX = 0.1; jawOpen = 0.15 + 0.3 * k;
        sway = Math.sin(t * 30) * 0.02 * k;
      } else if (v.mode === 'hold') {                  // clutching, pulling you in, gnawing
        const k = ease(v.t / 0.15);
        lean = lean0 + 0.35; armX = -1.45 + 0.15 * k; armZ = 0.3 - 0.45 * k; elbow = -0.5 * k; headX = 0.55 + Math.sin(t * 9) * 0.12;
        jawOpen = 0.2 + Math.max(0, Math.sin(t * 9)) * 0.35; sway = Math.sin(t * 5) * 0.05;
      } else if (v.mode === 'stagger') {               // knocked back
        const k = 1 - Math.min(1, v.t / SH.stagger);
        lean = lean0 - 0.5 * k; armX = -0.6 + 0.3 * k; armZ = 0.4 * k; headX = -0.4 * k; sway = Math.sin(t * 14) * 0.15 * k;
      }
      // a blow lands: the head and body snap back for a moment
      const hk = v.hitT > 0 ? v.hitT / 0.25 : 0, hv = (v.hitHeavy ? 1.8 : 1) * hk;
      torso.rotation.x = lean - hv * 0.45;
      torso.rotation.z = sway + hv * 0.2 * Math.sin(phase * 7);
      neck.rotation.x = headX - hv * 0.7; neck.rotation.z = headZ;
      jaw.position.y = -jawOpen * 0.3; jaw.rotation.x = jawOpen;
      L.sh.rotation.set(armX + Math.sin(t * 2 + phase) * 0.05, 0, armZ); R.sh.rotation.set(armX + Math.sin(t * 2.2 + phase + 1) * 0.05, 0, -armZ);
      L.el.rotation.x = elbow; R.el.rotation.x = elbow - 0.1;
    },
  };
}
