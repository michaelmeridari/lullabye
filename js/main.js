// Lullabye, first grey-box slice: two players (or more) in a gatehouse yard, one winding road of
// 7 blocks to an outpost, and the Lullaby out there. The point of this slice is to find out
// whether the Lullaby's rules (js/lullaby.js) are scary and fair, with noise as the core.
//
// Controls: click to capture the mouse. W A S D walk, Shift sprints (loud), C crouches (quiet),
// G throws a stone (a noise where it lands), click swings (loud), E uses what's in front of you
// (food store, shop, plaque, a cache on the ground). N shows the noise rings and the monster's
// mind (debug), Tab your stats.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createNet } from './net.js';
import { createLullaby, stepLullaby, NOISE, RULES, menace } from './lullaby.js';
import { createAudio } from './audio.js';
import { createLullabyModel } from './lullaby-model.js';

// ---------- renderer: PS1, 240 lines, chunky pixels, heavy fog ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
const FOG = 0x4f544f;
const scene = new THREE.Scene();
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 2, 26);
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
scene.add(new THREE.HemisphereLight(0x9aa39a, 0x1e1c18, 0.75));
const sun = new THREE.DirectionalLight(0xb8bfb4, 0.25); sun.position.set(-3, 8, 4); scene.add(sun);
const resize = () => { const ih = 240; renderer.setSize(Math.round(ih * innerWidth / innerHeight), ih, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const W = buildWorld(scene);
const A = createAudio();
const $ = (id) => document.getElementById(id);
const say = (text, secs = 3) => { const m = $('msg'); m.textContent = text; m.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => m.classList.remove('on'), secs * 1000); };

// ---------- me ----------
const me = {
  x: W.spots.spawn.x, z: W.spots.spawn.z, yaw: Math.atan2(W.spots.spawn.x - W.spots.gate.x, W.spots.spawn.z - W.spots.gate.z), pitch: 0, name: 'Wanderer',
  health: 100, hunger: 100, sanity: 100, supplies: 0, food: 0, stones: 3, cap: 10,
  alive: true, crouch: false, held: null, heldT: 0, stepT: 0, swingT: 0, muttT: 0, deadT: 0,
};
let generation = Number(localStorage.getItem('ly.gen') || 1);
const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);

// ---------- network ----------
const net = createNet({
  town: new URLSearchParams(location.search).get('town') || 'start',
  name: me.name,
  on: (k, a, b, c) => {
    if (k === 'food') { if (a !== null) townFood = a; else if (b === 'eat') townFood = Math.max(0, townFood - c); else townFood = Math.min(100, townFood + c); }
    else if (k === 'plaque') plaque = a || [];
    else if (k === 'died-offline') plaque.push({ name: a, at: Date.now() });
    else if (k === 'monsters' && !net.isHost()) remoteMonster = a;
    else if (k === 'ev') onEvent(a, b, c);
    else if (k === 'join') say(`${b} came through the gate.`);
    else if (k === 'bye') removeRemote(a);
    else if (k === 'offline') say('Lost the town. Trying again...');
  },
});
let townFood = 60, plaque = [];

// ---------- noises ----------
const noises = [];            // this step's, for the host's Lullaby
const rings = [];             // for the debug view
const makeNoise = (x, z, r, by = net.id, send = true) => {
  noises.push({ x, z, r, by });
  rings.push({ x, z, r, t: 0 });
  if (send) net.event('n', { x: +x.toFixed(2), z: +z.toFixed(2), r });
};

// ---------- the Lullaby: the AI (host only) and the body everyone sees ----------
const L = createLullaby(W.spots.gate.x, -30);
let remoteMonster = null;
const M = createLullabyModel(scene);

// who it turns towards: its victim, else whoever is nearest (me or another player)
function lookTarget() {
  const pos = new Map([[net.id, { x: me.x, z: me.z }]]);
  for (const r of net.remotes.values()) { const d = net.sample(r); if (d) pos.set(r.id, { x: d.x, z: d.z }); }
  if (M.attack && pos.has(M.attack.victim)) return pos.get(M.attack.victim);
  let best = null, bd = Infinity;
  for (const p of pos.values()) { const d = Math.hypot(p.x - monsterView.x, p.z - monsterView.z); if (d < bd) { bd = d; best = p; } }
  return best;
}

// ---------- other players: grey capsules with names ----------
const remoteMeshes = new Map();
const nameTag = (text) => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const g = c.getContext('2d'); g.fillStyle = '#e8e8e0'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText(text, 128, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false })); s.scale.set(1.6, 0.3, 1); return s;
};
const remoteMesh = (r) => {
  let m = remoteMeshes.get(r.id);
  if (!m) {
    m = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 8), new THREE.MeshLambertMaterial({ color: 0xa8a49a }));
    b.position.y = 0.85; m.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshLambertMaterial({ color: 0xb8b0a0 })); h.position.y = 1.8; m.add(h);
    m.userData.tag = nameTag(r.name); m.userData.tag.position.y = 2.3; m.add(m.userData.tag); m.userData.tagName = r.name;
    scene.add(m); remoteMeshes.set(r.id, m);
  }
  return m;
};
const removeRemote = (id) => { const m = remoteMeshes.get(id); if (m) { scene.remove(m); remoteMeshes.delete(id); } };

// ---------- caches on the road: food (pale) and supplies (blue-grey), deeper is richer ----------
const caches = [];
{
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const z = -4 - rnd() * 66, x = Math.sin(-z / 14) * 6 + (rnd() - 0.5) * 18, food = rnd() < 0.5;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.4), new THREE.MeshLambertMaterial({ color: food ? 0xc8b88a : 0x7d8a98 }));
    m.position.set(x, 0.18, z); scene.add(m);
    caches.push({ m, x, z, food, n: 1 + Math.floor(-z / 25), taken: false });
  }
}

// ---------- events from the others (and the host's monster calls) ----------
function onEvent(from, k, d) {
  if (k === 'n' && d) makeNoise(d.x, d.z, d.r, from, false);
  else if (k === 'grab' && d) { M.grab(d.id); if (d.id === net.id) grabbed(); }
  else if (k === 'drop' && d) { M.drop(); if (d.id === net.id) dropped(); }
  else if (k === 'eat' && d) {
    M.eat();
    if (d.id === net.id) eaten();
    else { const dd = Math.hypot(me.x - monsterView.x, me.z - monsterView.z); if (dd < 25) A.eaten(Math.max(0.15, 1 - dd / 25)); }
  }
  else if (k === 'cache' && d) { const c = caches[d.i]; if (c) { c.taken = true; c.m.visible = false; } }
}
const monsterCall = (e) => { net.event(e.k, { id: e.id }); onEvent(net.id, e.k, { id: e.id }); };

// ---------- being grabbed, dropped, eaten ----------
function grabbed() { me.held = 'lift'; me.heldT = 0; say('', 0.1); }
function dropped() { me.held = 'fall'; me.heldT = 0; me.health = Math.max(5, me.health - 40); say('It dropped you. Run.'); }
function eaten() {
  me.held = 'eaten'; me.heldT = 0; me.alive = false;
  A.eaten();
  const fullName = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}`;
  net.died(fullName);
  setTimeout(() => { $('dead').classList.add('on'); $('deadName').textContent = fullName; }, 600);
}
function respawn() {
  generation++; localStorage.setItem('ly.gen', generation);
  Object.assign(me, { x: W.spots.spawn.x, z: W.spots.spawn.z, yaw: Math.atan2(W.spots.spawn.x - W.spots.gate.x, W.spots.spawn.z - W.spots.gate.z), pitch: 0, health: 100, hunger: 100, sanity: 100, supplies: 0, food: 0, stones: 3, alive: true, held: null });
  $('dead').classList.remove('on');
  say(`${me.name} ${roman(generation)} wakes in the shelter.`);
}
$('again').addEventListener('click', () => { respawn(); canvas.requestPointerLock?.(); });

// ---------- input ----------
const keys = new Set();
let debug = false, stats = false;
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'tab') { e.preventDefault(); stats = !stats; $('stats').classList.toggle('on', stats); return; }
  if (!started) return;
  keys.add(k);
  if (k === 'c') me.crouch = !me.crouch;
  if (k === 'n') debug = !debug;
  if (k === 'e') use();
  if (k === 'g') throwStone();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || me.held) return;
  me.yaw -= e.movementX * 0.0025; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - e.movementY * 0.0025));
});
canvas.addEventListener('mousedown', () => {
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (me.alive && !me.held && me.swingT <= 0) { me.swingT = 0.5; makeNoise(me.x, me.z, NOISE.melee); A.step(1); }
});

function throwStone() {
  if (!me.alive || me.held) return;
  if (me.stones <= 0) { say('No stones left.'); return; }
  me.stones--;
  const x = me.x - Math.sin(me.yaw) * 11, z = me.z - Math.cos(me.yaw) * 11;
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), new THREE.MeshLambertMaterial({ color: 0x777777 }));
  s.position.set(me.x, 1.5, me.z); scene.add(s);
  flying.push({ s, x0: me.x, z0: me.z, x, z, t: 0 });
}
const flying = [];

function use() {
  if (!me.alive || me.held) return;
  const near = (p, r = 2.6) => Math.hypot(me.x - p.x, me.z - p.z) < r;
  const c = caches.find((q) => !q.taken && near(q, 1.6));
  if (c) {
    if (me.food + me.supplies + c.n > me.cap) { say('Your pack is full.'); return; }
    c.taken = true; c.m.visible = false; net.event('cache', { i: caches.indexOf(c) });
    if (c.food) me.food += c.n; else me.supplies += c.n;
    say(`Picked up ${c.n} ${c.food ? 'food' : 'supplies'}.`); return;
  }
  if (near(W.spots.food, 3)) {
    if (me.food > 0) { net.food('donate', me.food); say(`You add ${me.food} food to the store.`); me.food = 0; }
    else if (townFood >= 2 && me.hunger < 90) { net.food('eat', 2); me.hunger = Math.min(100, me.hunger + 40); say('You eat from the store.'); }
    else say(townFood < 2 ? 'The store is empty.' : 'You are not hungry.');
    return;
  }
  if (near(W.spots.shop, 3.2)) {
    if (me.supplies >= 2) { me.supplies -= 2; me.stones += 3; say('Three stones, for two supplies.'); }
    else if (me.supplies >= 1 && me.health < 100) { me.supplies -= 1; me.health = Math.min(100, me.health + 30); say('A bandage, for one supply.'); }
    else say('Stones: 2 supplies. Bandage: 1.');
    return;
  }
  if (near(W.spots.plaque, 2.6)) { say(plaque.length ? 'Fallen: ' + plaque.slice(-6).map((p) => p.name).join(', ') : 'The plaque is blank. For now.', 5); }
}

// ---------- start ----------
let started = false;
$('enter').addEventListener('click', () => {
  me.name = ($('name').value || 'Wanderer').trim().slice(0, 24);
  net.name = me.name;
  started = true;
  $('title').classList.add('gone');
  A.start(); net.connect(); canvas.requestPointerLock?.();
  say('Gather food and supplies on the road. Keep quiet. Listen for the song.', 5);
});

// ---------- the loop ----------
const clock = new THREE.Clock();
const target = new THREE.Vector3(), faceW = new THREE.Vector3();
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
const ringMeshes = [];
let monsterView = { x: L.x, z: L.z, face: 0, mode: 'drift', victim: null };

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  requestAnimationFrame(frame);

  // ---- me: move, make noise ----
  let moving = false, gait = 'walk';
  if (started && me.alive && !me.held) {
    const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    if (f || s) {
      moving = true;
      gait = keys.has('shift') ? 'sprint' : me.crouch ? 'crouch' : 'walk';
      const speed = { crouch: 1.0, walk: 1.6, sprint: 4.0 }[gait] * (me.health < 30 ? 0.7 : 1) * (me.hunger < 15 ? 0.8 : 1);
      const len = Math.hypot(f, s), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
      [me.x, me.z] = W.collide(me.x + (fx * f + rx * s) / len * speed * dt, me.z + (fz * f + rz * s) / len * speed * dt, 0.35);
      me.stepT -= dt * { crouch: 1.3, walk: 1.8, sprint: 3.2 }[gait];
      if (me.stepT <= 0) { me.stepT = 1; makeNoise(me.x, me.z, NOISE[gait]); A.step(gait === 'sprint' ? 1 : gait === 'walk' ? 0.4 : 0.1); }
    }
  }
  me.swingT -= dt;

  // ---- needs: hunger always, sanity by how far out you are ----
  if (me.alive && started) {
    me.hunger = Math.max(0, me.hunger - dt * 0.12);
    if (me.hunger <= 0) me.health = Math.max(0, me.health - dt * 0.5);
    const block = W.blockAt(me.z);
    me.sanity = W.isSafe(me.x, me.z) ? Math.min(100, me.sanity + dt * 3) : Math.max(0, me.sanity - dt * 0.12 * block);
    // low sanity makes you louder: muttering (concept doc, Insanity meter)
    if (me.sanity < 40) { me.muttT -= dt; if (me.muttT <= 0) { me.muttT = 2 + me.sanity / 10; makeNoise(me.x, me.z, NOISE.mutter * (1 - me.sanity / 60)); if (me.sanity < 25) say('You hear yourself humming.', 2); } }
  }

  // ---- stones in the air ----
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i]; f.t += dt / 0.7;
    const k = Math.min(1, f.t);
    f.s.position.set(f.x0 + (f.x - f.x0) * k, 1.5 + Math.sin(k * Math.PI) * 2.5 - k * 1.4, f.z0 + (f.z - f.z0) * k);
    if (k >= 1) { makeNoise(f.x, f.z, NOISE.land); scene.remove(f.s); flying.splice(i, 1); }
  }

  // ---- the Lullaby: the host runs it, everyone else draws it ----
  if (net.isHost()) {
    const players = [{ id: net.id, x: me.x, z: me.z, moving, crouch: me.crouch, lit: false, alive: me.alive && me.held !== 'eaten' }];
    for (const r of net.remotes.values()) { const d = net.sample(r); if (d) players.push({ id: r.id, x: d.x, z: d.z, moving: !!d.mv, crouch: !!d.cr, lit: false, alive: d.alive !== false }); }
    for (const e of stepLullaby(L, dt, players, noises, { isSafe: W.isSafe, canSee: W.canSee, collide: W.collide, path: W.path, bounds: W.bounds })) monsterCall(e);
    monsterView = { x: L.x, z: L.z, face: L.face, mode: L.mode, victim: L.victim, speed: L.speed, tx: L.target?.x, tz: L.target?.z };
    net.sendMonsters(monsterView);
  } else if (remoteMonster) {
    const k = Math.min(1, dt * 8);
    monsterView = { ...remoteMonster, x: monsterView.x + (remoteMonster.x - monsterView.x) * k, z: monsterView.z + (remoteMonster.z - monsterView.z) * k };
  }
  noises.length = 0;
  const md = Math.hypot(me.x - monsterView.x, me.z - monsterView.z);
  M.update(dt, t, { ...monsterView, dist: md, look: lookTarget() });
  if (M.attack && M.attack.t > 2.35 && !M.attack.screeched) { M.attack.screeched = true; if (md < 25) A.screech(Math.max(0.2, 1 - md / 25)); }

  // ---- held by it: lifted, dropped, eaten ----
  let camY = me.crouch ? 1.05 : 1.55, shake = 0;
  if (me.held) {
    me.heldT += dt;
    const a = M.attack || { lift: me.held === 'eaten' ? 1 : 0, bite: 1, lunge: 0 };
    if (me.held === 'lift' || me.held === 'eaten') {
      // held in front of it, on your own side of it, never pulled through its body
      const dx = me.x - monsterView.x, dz = me.z - monsterView.z, dl = Math.hypot(dx, dz) || 1;
      const hold = 1.4 - a.bite * 0.3;
      me.x += (monsterView.x + dx / dl * hold - me.x) * Math.min(1, dt * 6 * Math.max(0.2, a.lift));
      me.z += (monsterView.z + dz / dl * hold - me.z) * Math.min(1, dt * 6 * Math.max(0.2, a.lift));
      camY = 1.45 + a.lift * (1.2 + Math.sin(t * 4.5) * 0.05);
      shake = a.lunge * 0.035 + a.bite * 0.02;
    } else if (me.held === 'fall') { camY += Math.max(0, 1.2 - me.heldT * 4); if (me.heldT > 0.6) me.held = null; }
  }

  // ---- other players ----
  for (const r of net.remotes.values()) {
    const d = net.sample(r); if (!d) continue;
    const m = remoteMesh(r);
    m.position.set(d.x, 0, d.z); m.rotation.y = d.yaw; m.visible = d.alive !== false;
    if (m.userData.tagName !== r.name) { m.remove(m.userData.tag); m.userData.tag = nameTag(r.name); m.userData.tag.position.y = 2.3; m.add(m.userData.tag); m.userData.tagName = r.name; }
  }
  net.sendState({ x: +me.x.toFixed(2), y: 0, z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), mv: moving ? 1 : 0, cr: me.crouch ? 1 : 0, alive: me.alive && me.held !== 'eaten' });

  // ---- camera ----
  camera.position.set(me.x + (Math.random() - 0.5) * shake, camY + (moving ? Math.sin(t * { crouch: 6, walk: 7.5, sprint: 11 }[gait]) * { crouch: 0.006, walk: 0.01, sprint: 0.018 }[gait] : 0) + (Math.random() - 0.5) * shake, me.z);
  target.set(me.x - Math.sin(me.yaw) * Math.cos(me.pitch), camY + Math.sin(me.pitch), me.z - Math.cos(me.yaw) * Math.cos(me.pitch));
  if (me.held === 'lift' || me.held === 'eaten') { M.faceWorld(faceW); target.lerp(faceW, Math.min(1, me.heldT / 0.4)); }
  camera.lookAt(target);

  // ---- sound ----
  const fwd = target.clone().sub(camera.position);
  A.update({ x: camera.position.x, y: camera.position.y, z: camera.position.z, fx: fwd.x, fy: fwd.y, fz: fwd.z }, { x: monsterView.x, z: monsterView.z, mode: monsterView.mode, menace: menace(monsterView) });

  // ---- the screen: health at the edges, debug rings ----
  $('hurt').style.opacity = String(Math.max(0, (60 - me.health) / 60) * 0.85);
  for (const r of rings) r.t += dt;
  while (rings.length && rings[0].t > 1.5) rings.shift();
  ringMeshes.forEach((m) => (m.visible = false));
  if (debug) rings.forEach((r, i) => {
    let m = ringMeshes[i];
    if (!m) { m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 48), ringMat); m.rotation.x = -Math.PI / 2; scene.add(m); ringMeshes.push(m); }
    m.visible = true; m.position.set(r.x, 0.05, r.z); m.scale.setScalar(Math.max(0.1, r.r * Math.min(1, r.t * 3)));
  });
  $('debug').style.display = debug ? 'block' : 'none';
  if (debug) $('debug').textContent = `Lullaby: ${monsterView.mode}  ${md.toFixed(1)} m  ${W.canSee(monsterView.x, monsterView.z, me.x, me.z, me.crouch ? RULES.coverCrouch : RULES.coverStand) ? 'in sight' : 'hidden'}  ${net.isHost() ? '(you run it)' : ''}\nblock ${W.blockAt(me.z)}  ${me.crouch ? 'crouching' : ''}  ${net.online ? 'online, ' + (net.remotes.size + 1) + ' here' : 'offline'}`;
  if (stats) $('stats').textContent = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}\nhealth ${me.health | 0}  hunger ${me.hunger | 0}  sanity ${me.sanity | 0}\nfood ${me.food}  supplies ${me.supplies}  (cap ${me.cap})  stones ${me.stones}\ntown food store ${townFood | 0}`;
  renderer.render(scene, camera);
}
frame();

// for automated tests only: ?debug exposes the state
if (new URLSearchParams(location.search).has('debug')) window.__ly = { me, L, M, W };
