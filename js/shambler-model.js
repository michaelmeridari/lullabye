// The shambler's grey-box body: big, hunched, long heavy arms. Its arms going up is the tell.
//   const m = createShamblerModel(scene);  m.update(dt, t, { x, z, face, mode, t: modeTime, speed, hitT })
import * as T from 'three';
import { SH } from './shambler.js';

export function createShamblerModel(scene) {
  const skin = new T.MeshLambertMaterial({ color: 0x4d4840, flatShading: true });
  const dark = new T.MeshLambertMaterial({ color: 0x2e2b27, flatShading: true });
  const g = new T.Group(); scene.add(g);
  const hips = new T.Group(); hips.position.y = 0.95; g.add(hips);
  const torso = new T.Group(); hips.add(torso);
  const chest = new T.Mesh(new T.BoxGeometry(1.0, 1.0, 0.65), skin); chest.position.set(0, 0.55, 0.1); torso.add(chest);
  const belly = new T.Mesh(new T.BoxGeometry(0.85, 0.5, 0.6), dark); belly.position.set(0, 0.05, 0.05); torso.add(belly);
  const head = new T.Mesh(new T.BoxGeometry(0.38, 0.4, 0.4), skin); head.position.set(0, 1.12, 0.32); torso.add(head);
  const eyes = new T.Mesh(new T.BoxGeometry(0.26, 0.05, 0.02), new T.MeshBasicMaterial({ color: 0x8a7a50 })); eyes.position.set(0, 1.15, 0.53); torso.add(eyes);
  const arm = (side) => {
    const sh = new T.Group(); sh.position.set(side * 0.62, 0.9, 0.1); torso.add(sh);
    const up = new T.Mesh(new T.BoxGeometry(0.28, 0.75, 0.28), skin); up.position.y = -0.37; sh.add(up);
    const el = new T.Group(); el.position.y = -0.75; sh.add(el);
    const fore = new T.Mesh(new T.BoxGeometry(0.32, 0.75, 0.32), skin); fore.position.y = -0.37; el.add(fore);
    const fist = new T.Mesh(new T.BoxGeometry(0.4, 0.32, 0.4), dark); fist.position.y = -0.82; el.add(fist);
    return { sh, el };
  };
  const L = arm(-1), R = arm(1);
  const leg = (side) => { const l = new T.Group(); l.position.set(side * 0.28, 0.95, 0); g.add(l); const m = new T.Mesh(new T.BoxGeometry(0.34, 0.95, 0.34), dark); m.position.y = -0.47; l.add(m); return l; };
  const legL = leg(-1), legR = leg(1);
  const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

  let walk = 0, face = 0;
  return {
    group: g,
    update(dt, t, s) {
      g.visible = true;
      g.position.set(s.x, 0, s.z);
      let d = (s.face || 0) - face; d = Math.atan2(Math.sin(d), Math.cos(d)); face += d * Math.min(1, dt * 8);
      g.rotation.y = face;
      walk += dt * (s.speed || 0) * 3.2;
      const sw = Math.sin(walk) * Math.min(1, (s.speed || 0) / 0.8);
      legL.rotation.x = sw * 0.5; legR.rotation.x = -sw * 0.5;
      let lean = 0.35, armUp = 0, elbow = -0.2, swing = sw * 0.3, tilt = Math.sin(t * 0.8) * 0.05;
      if (s.mode === 'windup') {                       // the tell: both arms rise over its head
        const k = ease(s.t / (SH.windup * 0.8));
        armUp = -2.6 * k; elbow = -0.2 - 0.6 * k; lean = 0.35 - 0.45 * k; swing = 0; tilt = Math.sin(t * 30) * 0.02 * k;
      } else if (s.mode === 'recover') {               // the slam, then slumped and open
        const k = ease(s.t / 0.15);
        armUp = -2.6 + 2.9 * k; elbow = -0.8 + 0.6 * k; lean = -0.1 + 0.75 * k; swing = 0;
        if (s.t > 0.3) { lean = 0.65; armUp = 0.3; }
      } else if (s.mode === 'stagger') {
        lean = -0.35 + Math.min(1, s.t / SH.stagger) * 0.6; armUp = 0.5; swing = Math.sin(t * 9) * 0.2;
      } else if (s.mode === 'dead') {
        const k = ease(s.t / 0.9);
        g.rotation.x = 0; hips.rotation.x = 0;
        torso.rotation.x = 0.35 + k * 1.2; hips.position.y = 0.95 - k * 0.7; legL.rotation.x = legR.rotation.x = -k * 1.2;
        L.sh.rotation.x = R.sh.rotation.x = -k * 1.4;
        return;
      }
      hips.position.y = 0.95 + Math.abs(sw) * 0.05;
      torso.rotation.x = lean;
      torso.rotation.z = tilt + (s.hitT > 0 ? Math.sin(s.hitT * 40) * 0.08 * s.hitT * 4 : 0);
      L.sh.rotation.x = armUp + swing; R.sh.rotation.x = armUp - swing;
      L.el.rotation.x = R.el.rotation.x = elbow;
    },
  };
}
