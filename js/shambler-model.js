// The shambler's grey-box body: a zombie. Human-sized, thin, hunched, head lolling, arms reaching,
// a limping lurch. Its arms drawing back is the tell; then a raking swipe.
//   const m = createShamblerModel(scene, seed);
//   m.update(dt, t, { x, z, face, mode, t: modeTime, speed, hitT, hitHeavy })
import * as T from 'three';
import { SH } from './shambler.js';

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
    return { sh, el };
  };
  const L = arm(-1), R = arm(1);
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

  let walk = 0, face = 0, deadT = 0;
  return {
    group: g,
    update(dt, t, v) {
      g.position.set(v.x, 0, v.z);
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
