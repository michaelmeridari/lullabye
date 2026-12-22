// The dressing-up part of the title screen (and of the screen after you die): a small turning figure, and rows of
// choices beside it. createDresser(root, { get, set }) builds it into root; get() → { kind, look }, set(kind, look)
// is called with every change. d.show(on) starts and stops the figure.
import * as THREE from 'three';
import { createSurvivor } from './people.js';
import { CHOICES, DEFAULTS, allowed, anyone } from './looks.js';

const ROWS = [['coat', 'Coat'], ['scarf', 'Scarf'], ['legs', 'Trousers'], ['head', 'On your head'], ['hat', 'Its colour'], ['skin', 'Skin'], ['hair', 'Hair'], ['style', 'Hair worn'], ['beard', 'Beard']];
const hex = (c) => '#' + c.toString(16).padStart(6, '0'), lighter = (c) => hex([16, 8, 0].reduce((a, s) => a | Math.min(255, ((c >> s) & 255) * 1.45 + 8) << s, 0));   // as it looks in the light

export function createDresser(root, { get, set }) {
  root.innerHTML = '<div class="figure"><canvas width="176" height="256" aria-label="How you look. Drag to turn."></canvas><button type="button" class="any">Someone else</button></div><div class="rows"></div>';
  const canvas = root.querySelector('canvas'), rows = root.querySelector('.rows'), H = 256, W = 176;
  let R = null, scene, cam, body = null, on = false, turn = 0.45, drag = null, held = 0, last = 0, fire;
  const start = () => {
    R = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true }); R.setPixelRatio(1); R.setSize(W, H, false); scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(27, W / H, 0.1, 20); cam.position.set(0, 1.12, 4.3); cam.lookAt(0, 0.96, 0);
    scene.add(new THREE.HemisphereLight(0xc8c0a4, 0x4a4234, 0.95)); const s = new THREE.DirectionalLight(0xe8dcc0, 0.6); s.position.set(-2, 3, 3); scene.add(s); fire = new THREE.PointLight(0xff9a4a, 0.7, 6); fire.position.set(1.6, 0.6, 1.4); scene.add(fire);
    const g = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })); g.rotation.x = -Math.PI / 2; g.position.y = 0.01; scene.add(g);
  };
  const free = (o) => o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } });
  const redress = () => { if (!R) return; const { kind, look } = get(); if (body) { scene.remove(body.group); free(body.group); } body = createSurvivor(scene, kind, null, look); body.glass.color.setHex(0xffc070); };
  const pick = (part, i) => { const { kind, look } = get(); set(kind, { ...look, [part]: i }); draw(); redress(); };
  const draw = () => {
    const { kind, look } = get(); rows.innerHTML = '';
    const row = (label) => { const r = document.createElement('div'); r.className = 'row'; r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); const l = document.createElement('span'); l.className = 'lab'; l.textContent = label; r.append(l); const b = document.createElement('div'); b.className = 'opts'; r.append(b); rows.append(r); return b; };
    const opt = (box, text, c, sel, go, part) => { const b = document.createElement('button'); b.type = 'button'; b.className = c === undefined ? 'chip' : 'dot'; if (c === undefined) b.textContent = text; else { b.style.background = part === 'skin' ? hex(c) : lighter(c); b.title = text; } b.setAttribute('aria-label', text); b.setAttribute('aria-pressed', sel); b.classList.toggle('on', sel); b.addEventListener('click', go); box.append(b); };
    const k = row('You wear'); for (const [q, t] of [['hood', 'Long parka, lantern'], ['cap', 'Work jacket, torch']]) opt(k, t, undefined, kind === q, () => { const c = get(), l = { ...c.look }; if (q !== 'hood' && l.head === 0) l.head = DEFAULTS.cap.head; if (q === 'hood' && c.kind !== q && l.head === DEFAULTS.cap.head) l.head = 0; set(q, l); draw(); redress(); });
    for (const [p, label] of ROWS) {
      if (p === 'hat' && ![2, 3, 4].includes(look.head)) continue;                  // only what would show
      if (p === 'style' && (look.head === 0 || look.head === 4)) continue; if (p === 'beard' && look.head === 0) continue;
      const b = row(label); CHOICES[p].forEach(([t, c], i) => { if (allowed(kind, p, i)) opt(b, t || `${label} ${i + 1}`, c, look[p] === i, () => pick(p, i), p); });
    }
  };
  const frame = (ms) => {
    if (!on) return; requestAnimationFrame(frame); const t = ms / 1000, dt = Math.min(0.05, t - last); last = t; if (!drag && t - held > 2.5) turn += dt * 0.35;
    fire.intensity = 0.65 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.04; body.update(dt, t, { x: 0, y: 0, z: 0, face: turn, speed: 0, weapon: 'pipe' }); R.render(scene, cam);
  };
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', (e) => { if (drag === null) return; turn += (e.clientX - drag) * 0.012; drag = e.clientX; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; held = last; });
  root.querySelector('.any').addEventListener('click', () => { const a = anyone(); set(a.kind, a.look); draw(); redress(); });
  draw();
  return { pose(face, y, d) { drag = 0; turn = face; if (cam) { cam.position.set(0, y, d); cam.lookAt(0, y, 0); } }, show(v) { if (v === on) return; on = v; if (on) { if (!R) start(); redress(); draw(); requestAnimationFrame(frame); } } };
}
