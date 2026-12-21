// Lullabye, first grey-box slice: two players (or more) in a gatehouse yard, one winding road of
// 7 blocks to an outpost, and the Lullaby out there. The point of this slice is to find out
// whether the Lullaby's rules (js/lullaby.js) are scary and fair, with noise as the core.
//
// Controls: click to capture the mouse. W A S D walk, Shift sprints (loud), C crouches (quiet),
// G throws a stone (a noise where it lands), Q / E peek round corners (your body stays hidden), F uses what's in front of you (food store, shop,
// plaque, a cache on the ground). Left click attacks (tap: quick, hold: heavy), right click blocks,
// Space dodges (the way you're moving, else back), hold V to zoom. N shows the noise rings and the
// monsters' minds (debug), Tab your stats. The title screen picks which monsters are out there.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createNet } from './net.js';
import { createLullaby, stepLullaby, NOISE, RULES, menace } from './lullaby.js';
import { createAudio } from './audio.js';
import { createLullabyModel } from './lullaby-model.js';
import { createShambler, stepShambler, hitShambler, inSlam, inGrab, alertPack, createPack, stepPack, separate, assignFlanks, shoveShambler, SH } from './shambler.js';
import { createShamblerModel, updateDebris } from './shambler-model.js';
import { roadX } from './world.js';

// ---------- renderer: PS1, 240 lines, chunky pixels, heavy fog ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
const FOG = 0x4f544f;
const scene = new THREE.Scene();
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 2, 26);
const townFog = new THREE.Color(0x646a62), fogCol = new THREE.Color();
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
{ const hl = new THREE.HemisphereLight(0x9aa39a, 0x1e1c18, 0.75); hl.layers.enableAll(); scene.add(hl); }
const sun = new THREE.DirectionalLight(0xb8bfb4, 0.25); sun.position.set(-3, 8, 4); sun.layers.enableAll(); scene.add(sun);
const resize = () => { const ih = 240; renderer.setSize(Math.round(ih * innerWidth / innerHeight), ih, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const W = buildWorld(scene);
const A = createAudio();
const $ = (id) => document.getElementById(id);
const say = (text, secs = 3) => { const m = $('msg'); m.textContent = text; m.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => m.classList.remove('on'), secs * 1000); };

// ---------- me ----------
const me = {
  x: W.spots.spawn.x, z: W.spots.spawn.z, yaw: 0, y: W.floorAt(W.spots.spawn.x, W.spots.spawn.z), pitch: 0, name: 'Wanderer',
  health: 100, hunger: 100, sanity: 100, supplies: 0, food: 0, stones: 3, cap: 10,
  alive: true, crouch: false, held: null, heldT: 0, stepT: 0, muttT: 0, deadT: 0, cause: null,
  atk: null, block: false, dodge: null, dodgeCd: 0, hurtT: 0, loot: null, crank: null, weapon: 'pipe',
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
    else if (k === 'monsters' && !net.isHost() && a) { remoteMonster = a.l || null; remoteSh = a.s || []; }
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
const L = createLullaby(W.spots.gate.x, -65);
let remoteMonster = null;
const M = createLullabyModel(scene);

// which monsters are out there: picked on the title screen (the host's choice is the one that counts)
const enabled = { lullaby: true, shambler: true };
try { Object.assign(enabled, JSON.parse(localStorage.getItem('ly.mods') || '{}')); } catch {}
$('m-lullaby').checked = enabled.lullaby; $('m-shambler').checked = enabled.shambler;

// ---------- shamblers: packs of three to five that roam the wild, moaning as they go ----------
const PACKS = [[-44, 3], [-62, 4], [-80, 4], [-98, 5]].map(([z, n], i) => ({ P: createPack(roadX(z) + (i % 2 ? 7 : -7), z), n }));
const SHS = [];
PACKS.forEach(({ P, n }, pi) => { for (let k = 0; k < n; k++) { const a = k * 2.4; SHS.push(createShambler(P.x + Math.cos(a) * 1.6, P.z + Math.sin(a) * 1.6, pi)); } });
SHS.forEach((S, i) => { S.grabber = i % 3 === 1; });   // about a third of them grab
const shModels = SHS.map((_, i) => createShamblerModel(scene, i + 1));
const shView = SHS.map((S) => ({ x: S.x, z: S.z, face: S.face, mode: S.mode, t: 0, hp: S.hp, speed: 0, hitT: 0, hitHeavy: false, moanT: 2 + Math.random() * 10 }));
let remoteSh = null;
const shamblerCall = (e) => { net.event(e.k, e.d); onEvent(net.id, e.k, e.d); };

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

// ---------- caches: food (pale) and supplies (blue-grey), in four rarities; rarer ones are more likely deeper out ----------
// time: how long a full search takes (s); total: what a full search yields; you get it bit by bit as you search
const RARITY = {
  common:   { time: [2, 3],   total: [2, 3],  size: [0.45, 0.3, 0.35],  name: 'common' },
  uncommon: { time: [2, 4],   total: [3, 4],  size: [0.6, 0.38, 0.45],  name: 'uncommon' },
  rare:     { time: [4, 6],   total: [5, 7],  size: [0.75, 0.45, 0.5],  name: 'rare', glint: 0.35 },
  er:       { time: [10, 20], total: [8, 12], size: [0.9, 0.5, 0.55],   name: 'exceedingly rare', glint: 1, special: 'axe' },
};
const rollRarity = (r, depth) => {                    // depth 0 at the gate .. 1 at the outpost
  const w = [['common', 0.6 - 0.3 * depth], ['uncommon', 0.28], ['rare', 0.1 + 0.2 * depth], ['er', 0.02 + 0.06 * depth]];
  let x = r * w.reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of w) { if ((x -= v) <= 0) return k; }
  return 'common';
};
const glintTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.3, 'rgba(240,225,170,.5)'); gr.addColorStop(1, 'rgba(240,225,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const caches = [];
function addCache(x, z, food, rarity, need, total) {
  const R = RARITY[rarity], [w, h, d] = R.size;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: food ? 0xc8b88a : 0x7d8a98 }));
  m.position.set(x, h / 2, z); m.rotation.y = (x * 7.3 + z * 3.1) % 3; scene.add(m);
  if (rarity !== 'common') {                           // bands of darker trim: the more, the better
    const trim = new THREE.MeshLambertMaterial({ color: 0x3a3630 });
    for (let k = 0; k < (rarity === 'uncommon' ? 1 : 2); k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.12, d * 1.02), trim); t.position.y = (k ? 0.25 : -0.2) * h; m.add(t); }
  }
  let glint = null;
  if (R.glint) { glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending })); glint.position.set(w * 0.3, h * 0.55, 0); glint.scale.setScalar(0.35 + 0.25 * R.glint); m.add(glint); }
  caches.push({ m, x, z, food, rarity, need, total, prog: 0, got: 0, glint, taken: false });
}
{
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const span = ([a, b]) => a + rnd() * (b - a);
  for (let i = 0; i < 32; i++) {
    const z = -W.PASSAGE - 2 - rnd() * (-W.bounds.z0 - W.PASSAGE - 4), x = roadX(z) + (rnd() - 0.5) * 18, food = rnd() < 0.5;
    const rarity = rollRarity(rnd(), Math.min(1, -z / -W.bounds.z0)), R = RARITY[rarity];
    addCache(x, z, food, rarity, span(R.time), Math.round(span(R.total)));
  }
}
const updateGlints = (t) => { for (const c of caches) if (c.glint && !c.taken) {
  const R = RARITY[c.rarity];
  c.glint.material.opacity = R.special ? 0.35 + 0.55 * Math.max(0, Math.sin(t * 2.3 + c.x)) * (Math.sin(t * 17 + c.z) > -0.6 ? 1 : 0.2)   // a restless flicker
                                       : 0.25 * Math.max(0, Math.sin(t * 1.4 + c.x * 3)) ** 6;                                         // a glint now and then
} };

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
  else if (k === 'gate' && d) setGateState(d.s);
  else if (k === 'door' && d) setDoor(!!d.open);
  else if (k === 'cachep' && d) { const c = caches[d.i]; if (c && !c.taken) { c.prog = Math.max(c.prog, d.prog); c.got = Math.max(c.got, d.got); } }
  else if (k === 'hit' && d && net.isHost()) applyHit(d.i, d.dmg, d.heavy, from, d.px, d.pz, d.how);
  else if (k === 'flinch' && d) { const v = shView[d.i]; if (v) { if (d.down) A.fx('slam', near(v, 25) * 0.7); v.hitT = 0.25; v.hitHeavy = !!d.heavy; snd(d.dead ? 'sh-die' : 'sh-groan', d.dead ? 'die' : 'groan', 1, v); if (from !== net.id) blood(v.x, v.z, d.heavy); } }
  else if (k === 'roar' && d) { const v = shView[d.i]; if (v) snd('sh-attack', 'roar', 0.9, v); }
  else if (k === 'alert' && d) { const v = shView[d.i]; if (v) { snd('sh-alert', 'roar', 1.2, v); v.moanT = 4 + Math.random() * 4; } }
  else if (k === 'slam' && d) {
    if (me.alive && !me.held && inSlam(d, me.x, me.z)) {
      if (me.dodge && me.dodge.t < 0.35) { say('Dodged.', 1); snd('swing', 'swing', 0.5, d); }
      else if (me.block) {
        // you take it on the pipe: a clang and a thud, the world catches for a beat, you're shoved back half a step
        snd('block-hit', 'block', 1); A.fx('hit', 0.6);
        hurt(SH.damage * SH.blocked * armHurt(d), 'shambler', 0.15);
        kick(0.07, 1.0); hitStop = Math.max(hitStop, 0.07); me.blockHitT = 0.3;
        const dx = me.x - d.x, dz = me.z - d.z, dl = Math.hypot(dx, dz) || 1;
        me.shove = { x: dx / dl, z: dz / dl, t: 0 };
      }
      else { snd('claw-hit', 'slam', 1); hurt(SH.damage * armHurt(d), 'shambler', 0.6); kick(0.09, 1.2); }
    } else snd('swing', 'swing', 0.6, d);
  }
  else if (k === 'loot' && d) addCache(d.x, d.z, false, d.r || 'common', d.need || 2.5, d.total || 2);
  else if (k === 'clutch' && d) {
    if (me.alive && !me.held && !me.clutch && inGrab(d, me.x, me.z) && !(me.dodge && me.dodge.t < 0.35)) {
      me.clutch = { i: d.i, t: 0, presses: 0, biteT: SH.biteEvery }; me.atk = null; me.block = false;
      snd('claw-hit', 'slam', 0.7); kick(0.05, 1); say('Grabbed! Mash Space to break free.', 2);
    } else snd('swing', 'swing', 0.5, d);
  }
  else if (k === 'limb' && d) {
    const v = shView[d.i]; if (!v || !shModels[d.i]) return;
    shModels[d.i].drop(d.limb); blood(v.x, v.z, true);
    snd('hit-heavy', 'hit', 0.35, v);
  }
  else if (k === 'free' && d && net.isHost()) { const S = SHS[d.i]; if (S) shoveShambler(S); }
  else if (k === 'release' && d) { if (me.clutch && me.clutch.i === d.i) letGo('A friend knocked it off you.'); }
}
const monsterCall = (e) => { net.event(e.k, { id: e.id }); onEvent(net.id, e.k, { id: e.id }); };

// fewer arms, weaker swipe: with none left it can only lunge and butt at you
const armHurt = (d) => (d.arms === undefined || d.arms >= 2 ? 1 : d.arms === 1 ? 0.6 : 0.35);
const near = (p, range) => Math.max(0, 1 - Math.hypot(me.x - p.x, me.z - p.z) / range);   // loudness by distance
// a recorded clip from a place (or in your head), else the made-on-the-spot stand-in
const ZOMBIE_VOICE = 0.5;   // how loud the shamblers' moans, wails and groans are
const snd = (clip, fx, g = 1, pos = null) => {
  if (clip.startsWith('sh-')) g *= ZOMBIE_VOICE; if (!A.play(clip, g, pos ? { x: pos.x, y: 1.5, z: pos.z } : null)) A.fx(fx, pos ? g * near(pos, 30) : g); };

// the host applies hits (its own and those sent by others): the shambler groans, which is loud
function applyHit(i, dmg, heavy, by, px, pz, how) {
  const S = SHS[i]; if (!S || S.mode === 'dead') return;
  for (const e of hitShambler(S, dmg, heavy, by, px, pz, W.collide, how || {})) {
    if (e.k === 'groan') makeNoise(S.x, S.z, SH.groan, by);
    if (e.k === 'release') shamblerCall({ k: 'release', d: { i } });
    if (e.k === 'limb') shamblerCall({ k: 'limb', d: { i, limb: e.limb } });
    if (e.k === 'die' && Math.random() < SH.dropChance) {
      const r = Math.random() < 0.25 ? 'uncommon' : 'common', R = RARITY[r], sp = ([a, b]) => a + Math.random() * (b - a);
      shamblerCall({ k: 'loot', d: { x: +S.x.toFixed(2), z: +S.z.toFixed(2), r, need: +sp(R.time).toFixed(2), total: Math.round(sp(R.total)) } });
    }
  }
  shamblerCall({ k: 'flinch', d: { i, dead: S.mode === 'dead', down: S.mode === 'down', heavy: !!heavy } });
}

// being held by a grabber: you can't move or swing; mash Space, or a friend hits it
function letGo(msg) {
  if (!me.clutch) return;
  const i = me.clutch.i; me.clutch = null; me.dodgeCd = 0.3;
  if (msg) say(msg, 1.5);
  return i;
}

// taking damage, and dying of something other than the Lullaby
const DEATHS = { lullaby: 'It sang you to sleep.', shambler: 'Beaten down in the fog.', hunger: 'You starved.' };
function hurt(n, cause, shake) {
  if (!me.alive) return;
  me.health -= n; me.hurtT = shake; me.sanity = Math.max(0, me.sanity - n * 0.15);   // getting hurt frays you
  if (me.health <= 0) { me.health = 0; die(cause); }
}
function die(cause) {
  if (!me.alive && cause !== 'lullaby') return;
  me.alive = false; me.cause = cause; me.deadT = 0; me.atk = null; me.block = false;
  const fullName = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}`;
  net.died(fullName);
  setTimeout(() => { $('deadTitle').textContent = DEATHS[cause] || 'You died.'; $('dead').classList.add('on'); $('deadName').textContent = fullName; }, cause === 'lullaby' ? 600 : 1400);
}

// ---------- being grabbed, dropped, eaten ----------
function grabbed() { me.held = 'lift'; me.heldT = 0; say('', 0.1); }
function dropped() { me.held = 'fall'; me.heldT = 0; me.health = Math.max(5, me.health - 40); say('It dropped you. Run.'); }
function eaten() {
  me.held = 'eaten'; me.heldT = 0;
  A.eaten();
  die('lullaby');
}
function respawn() {
  generation++; localStorage.setItem('ly.gen', generation);
  Object.assign(me, { x: W.spots.spawn.x, z: W.spots.spawn.z, y: W.floorAt(W.spots.spawn.x, W.spots.spawn.z), yaw: 0, pitch: 0, health: 100, hunger: 100, sanity: 100, supplies: 0, food: 0, stones: 3, alive: true, held: null, cause: null, atk: null, block: false, dodge: null, clutch: null, loot: null });
  setWeapon('pipe');   // a new generation starts with a pipe
  $('dead').classList.remove('on');
  say(`${me.name} ${roman(generation)} wakes in the shelter.`);
}
$('again').addEventListener('click', () => { respawn(); canvas.requestPointerLock?.(); });

// ---------- input ----------
const keys = new Set();
let debug = false, stats = false;
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.repeat) { if (k === 'tab' || k === ' ') e.preventDefault(); return; }   // held keys repeat: act once
  if (k === 'tab') { e.preventDefault(); stats = !stats; $('stats').classList.toggle('on', stats); return; }
  if (!started) return;
  keys.add(k);
  if (k === 'c') me.crouch = !me.crouch;
  if (k === 'n') debug = !debug;
  if (k === 'l') { $('checks').classList.toggle('on'); if ($('checks').classList.contains('on')) document.exitPointerLock?.(); }
  if (k === 'f') use();
  if (k === 'g') throwStone();
  if (k === ' ') { e.preventDefault(); dodge(); }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || me.held) return;
  me.yaw -= e.movementX * 0.0025 * sens; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - e.movementY * 0.0025 * sens));
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (!me.alive || me.held) return;
  if (e.button === 2) { me.block = true; return; }
  if (e.button === 0 && me.atk && me.atk.phase === 'swing' && !me.block && !me.clutch) { me.atk.queued = true; return; }   // remembered: fires as soon as it can
  if (e.button === 0 && !me.atk && !me.block && !me.clutch) me.atk = { phase: 'charge', t: 0, chain: performance.now() / 1000 - lastSwingEnd < CHAIN_GAP };
});
addEventListener('mouseup', (e) => {
  if (e.button === 2) me.block = false;
  if (e.button === 0 && me.atk && me.atk.phase === 'charge') release();
});

const haul = (n, food) => `${n} ${food ? 'food' : n === 1 ? 'supply' : 'supplies'}`;
// ---------- looting: hold F. You find things as you go: stay longer, get more, make more noise.
// Let go and you keep what you found; the cache remembers how far it's been searched.
const LOOT = { noiseFrom: 3, noiseTo: 12, every: 0.7 };   // m: the longer you dig, the further it carries
function lootStep(dt, moving) {
  const L = me.loot; if (!L) return;
  const c = L.c;
  const stop = (msg) => {
    me.loot = null; $('loot').style.opacity = '0'; if (msg) say(msg, 1.4);
    if (!c.taken && c.prog > 0) net.event('cachep', { i: caches.indexOf(c), prog: +c.prog.toFixed(2), got: c.got });
  };
  if (c.taken) return stop('Someone got there first.');
  if (!keys.has('f')) return stop(c.got ? `You leave it, with ${haul(L.gained, c.food)}.` : null);
  if (moving || me.atk || me.clutch || me.held || !me.alive || me.hurtT > 0.2) return stop('Interrupted.');
  c.prog = Math.min(c.need, c.prog + dt); L.noiseT -= dt;
  const f = c.prog / c.need;
  if (L.noiseT <= 0) { L.noiseT = LOOT.every; makeNoise(me.x, me.z, LOOT.noiseFrom + (LOOT.noiseTo - LOOT.noiseFrom) * f); snd('rummage', 'swing', 0.35 + 0.4 * f); }
  // what you've turned up so far
  const due = Math.round(c.total * f) - c.got;
  for (let k = 0; k < due; k++) {
    if (me.food + me.supplies >= me.cap) return stop('Your pack is full.');
    c.got++; L.gained++; if (c.food) me.food++; else me.supplies++;
    say(`${c.food ? 'Food' : 'Supplies'}: ${L.gained}`, 1);
  }
  $('loot').style.opacity = '1';
  $('loot').style.setProperty('--p', f);
  if (c.prog >= c.need) {
    c.taken = true; c.m.visible = false; net.event('cache', { i: caches.indexOf(c) });
    const R = RARITY[c.rarity];
    if (R.special === 'axe' && me.weapon !== 'axe') { setWeapon('axe'); stop(); say(`At the bottom: a fire axe. (${haul(L.gained, c.food)} too.)`, 4); snd('block-hit', 'block', 0.6); return; }
    stop(); say(`Cleared it: ${haul(L.gained, c.food)}.`, 2);
  }
}

// ---------- the gatehouse: both ends worked by hand. The outer gate is wound up and down on a winch (either side;
// slower from outside, and loud). It stays where you leave it. The town door swings shut by itself. They are never
// both open: the gate won't wind up while the door's open, and the door won't open while the gate's up or anything
// alive is in the passage.
const GATE = { townWind: 1.2, raiseInside: 2.0, raiseOutside: 3.5, lower: 1.0, lift: 0.7, drop: 0.35, noise: 14, slamNoise: 16, doorOpen: 4 };
const gate = { state: 'shut', k: 0, t: 0 };
const inner = { open: false, k: 0, t: 0 };
const gateOutside = () => ({ x: W.spots.gate.x, z: W.spots.gate.z - 0.6 });
const someoneUnder = (test) => test(me.x, me.z) || [...net.remotes.values()].some((r) => { const d = net.sample(r); return d && test(d.x, d.z); });
const underGate = (x, z) => Math.abs(x) < 1.0 && Math.abs(z - W.spots.gate.z) < 0.6;
const inDoorway = (x, z) => Math.abs(x) < 1.0 && Math.abs(z - W.door.z) < 0.6;
function setGateState(s) {
  if (gate.state === s) return;
  gate.state = s; gate.t = 0;
  if (s === 'opening') snd('gate-winch', 'slam', 0.25, gateOutside());
  if (s === 'closing') { snd('gate-slam', 'slam', 1, gateOutside()); if (net.isHost()) { const o = gateOutside(); makeNoise(o.x, o.z, GATE.slamNoise, 'gate'); } }
}
function setDoor(open) {
  if (inner.open === open) return;
  inner.open = open; inner.t = 0;
  snd('gate-slam', 'slam', open ? 0.2 : 0.4, { x: 0, z: -0.3 });
}
const passageOccupied = () => shView.some((v) => v.mode !== 'dead' && v.mode !== 'gone' && W.inPassage(v.x, v.z));
// F at a winch or at the door: returns true if it did something
function useGatehouse() {
  const near = (p, r) => Math.hypot(me.x - p.x, me.z - p.z) < r;
  const which = ['inside', 'outside', 'townIn', 'townOut'].find((n) => near(W.winches[n], 1.35));
  if (!which) return false;
  if (me.clutch || me.atk) return true;
  if (which === 'inside' || which === 'outside') {
    if (gate.state === 'shut') {
      if (inner.open || inner.k > 0.05) { say('The town gate is open. Wind it shut first: both can\'t be open at once.', 2.5); return true; }
      me.crank = { t: 0, need: which === 'outside' ? GATE.raiseOutside : GATE.raiseInside, noiseT: 0, dir: 'up', winch: which };
      say(which === 'outside' ? 'Hauling the gate open from outside...' : 'Winding the gate open...', 1.5);
    } else if (gate.state === 'open') {
      me.crank = { t: 0, need: GATE.lower, noiseT: 0, dir: 'down', winch: which };
      say('Winding the gate shut...', 1.2);
    }
    return true;
  }
  // the town gate: wound open, and wound shut again (it stays where you leave it)
  if (!inner.open) {
    if (gate.state !== 'shut') { say('The outer gate is open. The town gate won\'t open until it\'s shut.', 2.5); return true; }
    if (passageOccupied()) { say('The town gate won\'t open with them in here.', 2.5); return true; }
    me.crank = { t: 0, need: GATE.townWind, noiseT: 99, dir: 'townOpen', winch: which };
    say('Winding the town gate open...', 1.2);
  } else {
    me.crank = { t: 0, need: GATE.townWind, noiseT: 99, dir: 'townShut', winch: which };
    say('Winding the town gate shut...', 1.2);
  }
  return true;
}
function gateStep(dt, rawDt, moving) {
  // winding (anyone)
  const C = me.crank;
  if (C) {
    const stop = (msg) => { me.crank = null; $('loot').style.opacity = '0'; if (msg) say(msg, 1.2); };
    if ((C.dir === 'up' && gate.state !== 'shut') || (C.dir === 'down' && gate.state !== 'open') || (C.dir === 'townOpen' && (inner.open || gate.state !== 'shut' || passageOccupied())) || (C.dir === 'townShut' && !inner.open)) stop();
    else if (!keys.has('f')) stop();
    else if (moving || me.atk || me.clutch || me.held || !me.alive || me.hurtT > 0.2) stop('Interrupted.');
    else if ((C.dir === 'down' && someoneUnder(underGate)) || (C.dir === 'townShut' && someoneUnder(inDoorway))) { $('loot').style.setProperty('--p', 0); }
    else {
      C.t += dt; C.noiseT -= dt;
      W.spinWinch(C.winch, dt * (C.dir === 'down' || C.dir === 'townShut' ? -5 : 4));   // the wheel turns while you wind
      if (C.noiseT <= 0 && C.dir === 'up') { C.noiseT = 0.6; const o = gateOutside(); makeNoise(o.x, o.z, GATE.noise); if (!A.play('gate-winch', 0.5, { x: o.x, y: 2, z: o.z })) A.fx('block', 0.5); }
      $('loot').style.opacity = '1'; $('loot').style.setProperty('--p', Math.min(1, C.t / C.need));
      if (C.t >= C.need) {
        stop();
        if (C.dir === 'townOpen' || C.dir === 'townShut') { const open = C.dir === 'townOpen'; net.event('door', { open }); setDoor(open); }
        else { const s = C.dir === 'up' ? 'opening' : 'closing'; net.event('gate', { s }); setGateState(s); }
      }
    }
  }
  // the outer gate moves
  gate.t += rawDt;
  if (gate.state === 'opening') { gate.k = Math.min(1, gate.t / GATE.lift); if (gate.k >= 1) setGateState('open'); }
  else if (gate.state === 'closing') { gate.k = Math.max(0, 1 - gate.t / GATE.drop); if (gate.k <= 0) setGateState('shut'); }
  W.setGate(gate.k);
  inner.t += rawDt;
  inner.k += ((inner.open ? 1 : 0) - inner.k) * Math.min(1, rawDt * (inner.open ? 4 : 6));
  W.setInner(inner.k);
}

// ---------- melee: tap for a quick swing, hold for a heavy one ----------
const ATK = { light: { dmg: 25, hitAt: 0.09, len: 0.44, noise: 6 }, heavy: { dmg: 50, hitAt: 0.15, len: 0.55, noise: 9 }, heavyHold: 0.35, reach: 2.4, arc: 0.85, overhead: 35 };
// quick swings chain: right to left, a backhand left to right, then an overhead chop (keep the rhythm)
const CHAIN = ['r2l', 'l2r', 'over'], CHAIN_GAP = 0.8;
let chainI = 0, lastSwingEnd = -9;
function release() {
  const heavy = me.atk.t >= ATK.heavyHold, now = performance.now() / 1000;
  let kind = 'r2l';
  if (!heavy) { chainI = me.atk.chain ? (chainI + 1) % CHAIN.length : 0; kind = CHAIN[chainI]; }
  else chainI = -1;
  me.atk = { phase: 'swing', t: 0, heavy, done: false, kind, from: { ...wpn } };
  snd('swing', heavy ? 'heavy' : 'swing', heavy ? 1 : 0.7);
  kick(kind === 'over' ? -0.03 : heavy ? -0.03 : -0.015, kind === 'over' ? 0 : kind === 'l2r' ? -0.5 : 0.5);   // the body turns into the swing
}
function strike() {
  const a = me.atk, w = a.heavy ? ATK.heavy : ATK.light;
  makeNoise(me.x, me.z, w.noise);                       // swinging is never quiet
  // the nearest solid thing the swing would meet (a wall, the gate, a rock, a tree)
  const fy = Math.atan2(-Math.sin(me.yaw), -Math.cos(me.yaw));
  let wallD = Infinity;
  for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) for (let d = 0.45; d <= ATK.reach; d += 0.15) {
    const px = me.x + Math.sin(fy + da) * d, pz = me.z + Math.cos(fy + da) * d;
    if (d < wallD && W.boxes.some((b) => b.h >= 0.9 && px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1)) { wallD = d; break; }
  }
  let best = -1, bd = Infinity, bAng = 0;
  shView.forEach((v, i) => {
    if (!enabled.shambler || v.mode === 'dead') return;
    const d = Math.hypot(v.x - me.x, v.z - me.z); if (d > ATK.reach + SH.radius) return;
    let ang = Math.atan2(v.x - me.x, v.z - me.z) - fy; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    if (Math.abs(ang) >= ATK.arc || d >= bd) return;
    // never through something solid: a gate or a wall between you stops the blow
    if (!W.canSee(me.x, me.z, v.x, v.z, 1.2, 1.2) || d - SH.radius > wallD) return;
    bd = d; best = i; bAng = Math.abs(ang);
  });
  if (best < 0 && wallD < ATK.reach) {                   // it meets something solid: it rings, it bounces back, it jars your arms
    a.result = 'wall'; a.len = w.len + (a.heavy ? 0.25 : 0.15);
    snd('block-hit', 'block', a.heavy ? 1 : 0.8); A.fx('hit', 0.5);
    makeNoise(me.x, me.z, NOISE.melee * 0.7);
    hitStop = a.heavy ? 0.09 : 0.06;
    kick(a.heavy ? 0.07 : 0.045, (a.heavy ? 1.3 : 0.9) * (a.kind === 'l2r' ? 1 : -1));
    return;
  }
  if (best < 0) {                                        // a miss: the swing carries on through, and costs a moment
    a.result = 'miss'; a.len = w.len + (a.heavy ? 0.18 : 0.07);
    // the miss drags your view the way the swing was going
    if (a.kind === 'over') kick(0.05, 0);
    else { kick(0.012, (a.heavy ? 1.1 : 0.7) * (a.kind === 'l2r' ? -1 : 1)); camKick.yaw += (a.heavy ? 0.05 : 0.03) * (a.kind === 'l2r' ? -1 : 1); }
    return;
  }
  a.result = 'hit'; a.hitT = 0; bloodyPipe(a.heavy);
  const v = shView[best];
  // where it lands: the head (where you're looking, centred on it) or the body; a blow at the edge of the swing only glances
  const down = v.mode === 'down' || v.mode === 'getup';
  const aimY = (me.crouch ? 1.05 : 1.55) + Math.tan(me.pitch) * bd;
  const glance = bAng > ATK.arc * 0.65;
  const head = !glance && (down ? (aimY < 0.75 && bAng < 0.45) || a.kind === 'over' || a.heavy
                                : (aimY > 1.35 && aimY < 2.0 && bAng < 0.3) || a.kind === 'over');
  const how = { zone: head ? 'head' : 'body', glance };
  snd(head || a.heavy ? 'hit-heavy' : 'hit-pipe', 'hit', glance ? 0.5 : 1);
  makeNoise(me.x, me.z, NOISE.melee);
  hitStop = glance ? 0.04 : head ? (a.heavy ? 0.15 : 0.1) : a.heavy ? 0.12 : 0.06;   // the world freezes for a beat as it connects
  kick((a.heavy ? 0.06 : 0.035) * (glance ? 0.5 : 1), (a.heavy ? 1 : 0.6) * (glance ? 0.5 : 1));
  if (!glance) blood(v.x, v.z, head || a.heavy);
  const dmg = (!a.heavy && a.kind === 'over' ? ATK.overhead : w.dmg) * WEAPONS[me.weapon || 'pipe'].dmg;   // the chain's last blow lands harder
  if (net.isHost()) applyHit(best, dmg, a.heavy, net.id, me.x, me.z, how);
  else net.event('hit', { i: best, dmg, heavy: a.heavy, px: +me.x.toFixed(2), pz: +me.z.toFixed(2), how });
  v.hitT = 0.25; v.hitHeavy = a.heavy;
}

// ---------- weight: hit-stop, camera kicks, blood ----------
let hitStop = 0, lean = 0, insane = 0, insaneShown = -1, phantomT = 6;
const camKick = { pitch: 0, roll: 0, yaw: 0 };
function kick(pitch, roll) { camKick.pitch += pitch; camKick.roll += (Math.random() < 0.5 ? -1 : 1) * roll * 0.04; }
const gore = [];
const goreMat = new THREE.MeshLambertMaterial({ color: 0x4a0c08 });
function blood(x, z, heavy) {
  for (let i = 0; i < (heavy ? 12 : 6); i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), goreMat);
    m.position.set(x + (Math.random() - 0.5) * 0.3, 1.3 + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.3); scene.add(m);
    const a = Math.random() * 6.28, sp = 1 + Math.random() * (heavy ? 3 : 1.8);
    gore.push({ m, vx: Math.cos(a) * sp, vy: 1 + Math.random() * 2.5, vz: Math.sin(a) * sp, life: 1.2 });
  }
}

// ---------- dodge: a quick step, the way you're moving (else back); a moment where nothing lands ----------
function dodge() {
  if (me.clutch) {                                        // struggling
    me.clutch.presses++; kick(0.01, 0.4);
    if (me.clutch.presses >= SH.struggle) {
      const i = letGo('You tear free.'); snd('block-hit', 'block', 0.6);
      if (net.isHost()) shoveShambler(SHS[i]); else net.event('free', { i });
      const v = shView[i]; if (v) { const dx = me.x - v.x, dz = me.z - v.z, d = Math.hypot(dx, dz) || 1; [me.x, me.z] = W.collide(me.x + dx / d * 0.8, me.z + dz / d * 0.8, 0.35, me.y); }
    }
    return;
  }
  if (!me.alive || me.held || me.dodgeCd > 0) return;
  const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  const ff = f || s ? f : -1, len = Math.hypot(ff, s);
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  me.dodge = { t: 0, dx: (fx * ff + rx * s) / len, dz: (fz * ff + rz * s) / len };
  me.dodgeCd = 0.9; me.atk = null;
  makeNoise(me.x, me.z, NOISE.walk); A.step(0.6);
}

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
  if (useGatehouse()) return;
  const c = caches.find((q) => !q.taken && near(q, 1.6));
  if (c) {
    if (me.food + me.supplies >= me.cap) { say('Your pack is full.'); return; }
    if (me.clutch || me.atk) return;
    me.loot = { c, noiseT: 0.3, gained: 0 };
    if (!c.prog) say(`A${c.rarity === 'uncommon' ? 'n' : ''} ${RARITY[c.rarity].name} cache.`, 1.5);
    return;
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

// ---------- weapons: the pipe you start with; an exceedingly rare cache can hold a fire axe ----------
const WEAPONS = { pipe: { dmg: 1 }, axe: { dmg: 1.4 } };
let axeHead = null;
function setWeapon(w) {
  me.weapon = w;
  if (axeHead) { pipe.remove(axeHead); axeHead = null; }
  if (w === 'axe') {
    axeHead = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.025), new THREE.MeshLambertMaterial({ color: 0x8a2018 }));
    blade.position.set(-0.1, 0, 0); axeHead.add(blade);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.03), new THREE.MeshLambertMaterial({ color: 0xb8b8b0 }));
    edge.position.set(-0.2, 0, 0); axeHead.add(edge);
    const spike = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.03), new THREE.MeshLambertMaterial({ color: 0x8a2018 }));
    spike.position.set(0.06, 0, 0); axeHead.add(spike);
    axeHead.position.y = 0.33; pipe.add(axeHead); onWeaponLayer(axeHead);
    pipe.material.color.setHex(0x6a5038);                // a wooden haft
  } else pipe.material.color.setHex(0x5e5a54);
}

// ---------- the weapon in your hands: a length of pipe ----------
scene.add(camera);
const weapon = new THREE.Group(); camera.add(weapon);
const onWeaponLayer = (o) => o.traverse((c) => c.layers.set(1));
let pipe = null;
const smears = [], smearMat = new THREE.MeshLambertMaterial({ color: 0x3d0a07 });
// each hit leaves a smear on the business end of the pipe; old ones give way to new
function bloodyPipe(heavy) {
  for (let i = 0; i < (heavy ? 3 : 2); i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03 + Math.random() * 0.03, 0.04 + Math.random() * 0.08, 0.012), smearMat);
    const a = Math.random() * Math.PI * 2;
    m.position.set(Math.cos(a) * 0.027, 0.1 + Math.random() * 0.26, Math.sin(a) * 0.027); m.rotation.y = -a + Math.PI / 2;
    m.userData.born = performance.now() / 1000; pipe.add(m); onWeaponLayer(m); smears.push(m);
    if (smears.length > 14) pipe.remove(smears.shift());
  }
}
{
  pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.75, 6), new THREE.MeshLambertMaterial({ color: 0x5e5a54 }));
  pipe.position.y = 0.3; weapon.add(pipe);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 6), new THREE.MeshLambertMaterial({ color: 0x2a2622 }));
  grip.position.y = -0.02; weapon.add(grip);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: 0x8a7a68 }));
  hand.position.y = -0.03; weapon.add(hand);
}
weapon.position.set(0.32, -0.32, -0.55);
onWeaponLayer(weapon);
const W0 = { x: 0.36, y: -0.36, z: -0.55, rx: -0.5, ry: 0, rz: 0.3 };   // resting: held up, end tilted in to the left
const wpn = { ...W0 };
const L0 = (a, b, k) => a + (b - a) * Math.min(1, k);
// mid-chain the pipe recovers towards where the next swing starts (a right-to-left swing ends on your left,
// right where the backhand begins), so the swings run into each other; once the chain lapses, back to rest
function readyPose(midSwing = false) {
  if (!me.alive || (!midSwing && performance.now() / 1000 - lastSwingEnd > CHAIN_GAP)) return { ...W0 };
  const n = SWINGS[CHAIN[(chainI + 1) % CHAIN.length]].s, o = {};
  for (const k of Object.keys(W0)) o[k] = n[k] + (W0[k] - n[k]) * 0.15;
  return o;
}
// the three arcs: where the pipe starts (s) and where it meets what it hits (i)
const SWINGS = {
  r2l:  { s: { x: 0.3, y: -0.12, z: -0.6, rx: 0.5, ry: 0, rz: -0.8 }, i: { x: -0.25, y: -0.37, z: -0.6, rx: -1.1, ry: 0, rz: 0.6 } },
  l2r:  { s: { x: -0.3, y: -0.1, z: -0.6, rx: 0.5, ry: 0, rz: 0.9 },  i: { x: 0.36, y: -0.36, z: -0.6, rx: -1.1, ry: 0, rz: -0.7 } },
  over: { s: { x: 0.12, y: 0.06, z: -0.45, rx: 1.25, ry: 0, rz: 0.12 }, i: { x: 0.06, y: -0.42, z: -0.62, rx: -1.45, ry: 0, rz: 0.05 } },
};
function updateWeapon(dt, t) {
  // blood on the pipe dries off after about 15 s, shrinking away over the last two
  const now = performance.now() / 1000;
  for (let i = smears.length - 1; i >= 0; i--) {
    const sm = smears[i], age = now - sm.userData.born;
    if (age > 15) { pipe.remove(sm); smears.splice(i, 1); }
    else if (age > 13) sm.scale.setScalar(Math.max(0.01, (15 - age) / 2));
  }
  weapon.visible = me.alive && !me.held;
  let g = me.atk ? { ...W0 } : readyPose();
  if (me.block) {
    g = { x: 0.27, y: -0.13, z: -0.54, rx: 0.12, ry: 0, rz: 1.42 };
    const j = (me.blockHitT || 0) / 0.3;                        // a blow on the pipe: driven back at you, shuddering
    if (j > 0) { g.z += 0.12 * j; g.y -= 0.06 * j; g.rz += Math.sin(j * 40) * 0.08 * j; g.x += Math.sin(j * 33) * 0.015 * j; }
  }            // held across you, grip right, end to the left
  else if (me.atk && me.atk.phase === 'charge') {
    // while it could still be a quick swing, the pipe goes to where that swing starts;
    // only once you've held a while does it draw back over the shoulder for a heavy
    const nextS = SWINGS[me.atk.chain ? CHAIN[(chainI + 1) % CHAIN.length] : 'r2l'].s;
    const k = Math.min(1, Math.max(0, (me.atk.t / ATK.heavyHold - 0.55) / 0.45));
    const heavyP = { x: 0.4, y: -0.1, z: -0.4, rx: 0.55, ry: 0, rz: -0.75 };
    g = {}; for (const n of Object.keys(W0)) g[n] = nextS[n] + (heavyP[n] - nextS[n]) * k;
    g.x += Math.sin(t * 40) * 0.004 * k;
  } else if (me.atk && me.atk.phase === 'swing') {
    const a = me.atk, w = a.heavy ? ATK.heavy : ATK.light, k = Math.min(1, a.t / w.hitAt), after = a.t - w.hitAt;
    const P = SWINGS[a.kind || 'r2l'], lp = (A, B, f) => { const o = {}; for (const n of Object.keys(A)) o[n] = A[n] + (B[n] - A[n]) * Math.min(1, Math.max(0, f)); return o; };
    // from wherever the pipe is, bending through the arc's start, into the blow (accelerating)
    const wind = Math.min(1, a.t / 0.06), ws = wind * wind * (3 - 2 * wind);
    g = lp(a.from ? lp(a.from, P.s, ws) : P.s, P.i, k * k * (3 - 2 * k));
    const R = readyPose(true);   // a swing in progress recovers towards the next one in the chain
    if (after > 0 && a.result === 'miss') {
      // nothing there: it carries on through along the same arc, then you haul it back
      const over = Math.min(1, after / 0.11), len = (a.len || w.len) - w.hitAt, back = Math.max(0, (after - 0.11) / (len - 0.11));
      const far = {}; for (const n of Object.keys(P.i)) far[n] = P.i[n] + (P.i[n] - P.s[n]) * 0.35;
      g = back > 0 ? lp(far, R, back) : lp(P.i, far, over);
    } else if (after > 0 && (a.result === 'hit' || a.result === 'wall')) {
      // it connects: the pipe stops dead, jolts back the way it came and shudders in your hand
      const back = Math.max(0, (after - 0.09) / ((a.len || w.len) - w.hitAt - 0.09));
      const wall = a.result === 'wall';   // a wall throws it back harder, and it rings in your hands for longer
      const jolt = Math.exp(-after * (wall ? 12 : 18)) * (wall ? 0.35 : 0.12), shud = Math.sin(after * (wall ? 85 : 70)) * (wall ? 0.035 : 0.02) * Math.exp(-after * (wall ? 6 : 10));
      g = lp(P.i, P.s, jolt); g.x += shud; g.y += shud;
      if (back > 0) g = lp(g, R, back);
    }
  }
  const bob = Math.sin(t * 7.5) * 0.008 * (keys.size ? 1 : 0.2);
  const inBlow = me.atk && me.atk.phase === 'swing' && me.atk.t < (me.atk.heavy ? ATK.heavy : ATK.light).hitAt + 0.12;
  const s = Math.min(1, dt * (inBlow || me.blockHitT > 0 ? 40 : 11));
  for (const k of Object.keys(wpn)) wpn[k] += (g[k] - wpn[k]) * s;
  weapon.position.set(wpn.x, wpn.y + bob, wpn.z); weapon.rotation.set(wpn.rx, wpn.ry, wpn.rz);
}

// ---------- the co-op checklist (L): things to try together, ticked off as you go (remembered) ----------
const CHECKS = [
  'Both online: N shows "online, 2 here", and you can see each other with name tags',
  'You both move smoothly on each other\'s screens (no jitter or teleporting)',
  'Monsters are in the same places on both screens',
  'Rescue from a grab: one gets grabbed, the other hits the grabber off',
  'Rescue from the Lullaby: while she lifts one of you, the other throws a stone (G) near her',
  'Decoy: one makes noise to pull her away while the other searches a cache',
  'Shared cache: one searches halfway and lets go, the other finishes it',
  'Limbs, knockdowns and deaths look the same for both of you',
  'A pack spots one of you: the whole pack comes, and they spread out round you',
  'Food store: donating and eating changes it for both of you',
  'One of you dies: the name is on the plaque for both, and they wake as the next generation',
];
let ticks = {}; try { ticks = JSON.parse(localStorage.getItem('ly.checks') || '{}'); } catch {}
const drawChecks = () => {
  $('checkList').innerHTML = '';
  CHECKS.forEach((text, i) => {
    const li = document.createElement('li'); if (ticks[i]) li.className = 'done';
    const box = document.createElement('span'); box.className = 'box'; box.textContent = ticks[i] ? '✓' : '';
    const span = document.createElement('span'); span.textContent = text;
    li.append(box, span);
    li.addEventListener('click', () => { ticks[i] = !ticks[i]; try { localStorage.setItem('ly.checks', JSON.stringify(ticks)); } catch {} drawChecks(); });
    $('checkList').append(li);
  });
};
drawChecks();

// ---------- the Esc menu: the browser releases the mouse on Esc, and the menu comes up ----------
let sens = +(localStorage.getItem('ly.sens') || 1), volume = +(localStorage.getItem('ly.vol') || 1);
$('sens').value = sens; $('volume').value = volume; A.volume(volume);
const menuOpen = (on) => {
  $('menu').classList.toggle('gone', !on);
  if (on) { $('mm-lullaby').checked = enabled.lullaby; $('mm-shambler').checked = enabled.shambler; keys.clear(); me.block = false; if (me.atk?.phase === 'charge') me.atk = null; }
};
document.addEventListener('pointerlockchange', () => {
  if (!started) return;
  const locked = document.pointerLockElement === canvas;
  if (!locked && !$('dead').classList.contains('on') && !$('checks').classList.contains('on')) menuOpen(true); else if (locked) { menuOpen(false); $('checks').classList.remove('on'); }
});
$('resume').addEventListener('click', () => { menuOpen(false); canvas.requestPointerLock?.(); });
$('sens').addEventListener('input', (e) => { sens = +e.target.value; localStorage.setItem('ly.sens', sens); });
$('volume').addEventListener('input', (e) => { volume = +e.target.value; A.volume(volume); localStorage.setItem('ly.vol', volume); });
for (const k of ['lullaby', 'shambler']) $('mm-' + k).addEventListener('change', (e) => {
  enabled[k] = e.target.checked; $('m-' + k).checked = enabled[k];
  try { localStorage.setItem('ly.mods', JSON.stringify(enabled)); } catch {}
  if (!net.isHost()) say('The host decides which monsters are out. This applies when you run the town.', 4);
});

// ---------- start ----------
let started = false;
$('enter').addEventListener('click', () => {
  me.name = ($('name').value || 'Wanderer').trim().slice(0, 24);
  enabled.lullaby = $('m-lullaby').checked; enabled.shambler = $('m-shambler').checked;
  try { localStorage.setItem('ly.mods', JSON.stringify(enabled)); } catch {}
  net.name = me.name;
  started = true;
  $('title').classList.add('gone');
  A.start(); net.connect(); canvas.requestPointerLock?.();
  say(enabled.lullaby ? 'Gather food and supplies on the road. Keep quiet. Listen for the song.' : 'Gather food and supplies on the road. Keep quiet.', 5);
});

// ---------- the loop ----------
const clock = new THREE.Clock();
const target = new THREE.Vector3(), faceW = new THREE.Vector3();
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
const ringMeshes = [];
let monsterView = { x: L.x, z: L.z, face: 0, mode: 'drift', victim: null };

function frame() {
  const rawDt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  requestAnimationFrame(frame);
  const dt = hitStop > 0 ? rawDt * 0.08 : rawDt;
  hitStop -= rawDt;

  // ---- me: move, make noise ----
  let moving = false, gait = 'walk';
  if (started && me.alive && !me.held && !me.clutch) {
    const f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    if (f || s) {
      moving = true;
      gait = keys.has('shift') ? 'sprint' : me.crouch ? 'crouch' : 'walk';
      if (me.block && gait === 'sprint') gait = 'walk';
      const speed = { crouch: 1.0, walk: 1.6, sprint: 4.0 }[gait] * (me.health < 30 ? 0.7 : 1) * (me.hunger < 15 ? 0.8 : 1) * (me.block || me.atk ? 0.55 : 1);
      const len = Math.hypot(f, s), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
      [me.x, me.z] = W.collide(me.x + (fx * f + rx * s) / len * speed * dt, me.z + (fz * f + rz * s) / len * speed * dt, 0.35, me.y);
      me.stepT -= dt * { crouch: 1.3, walk: 1.8, sprint: 3.2 }[gait];
      if (me.stepT <= 0) { me.stepT = 1; makeNoise(me.x, me.z, NOISE[gait]); A.step(gait === 'sprint' ? 1 : gait === 'walk' ? 0.4 : 0.1); }
    }
  }
  // dodging: 3 m in a quarter of a second
  me.dodgeCd -= dt;
  if (me.dodge) {
    me.dodge.t += dt;
    if (me.dodge.t < 0.25 && me.alive && !me.held) [me.x, me.z] = W.collide(me.x + me.dodge.dx * 12 * dt, me.z + me.dodge.dz * 12 * dt, 0.35, me.y);
    if (me.dodge.t > 0.45) me.dodge = null;
  }
  // shoved back by a blocked blow
  if (me.shove) { me.shove.t += dt; if (me.shove.t < 0.15) [me.x, me.z] = W.collide(me.x + me.shove.x * 3 * dt, me.z + me.shove.z * 3 * dt, 0.35, me.y); else me.shove = null; }
  me.blockHitT = Math.max(0, (me.blockHitT || 0) - rawDt);
  // attacking
  if (me.atk) {
    me.atk.t += dt;
    if (me.atk.phase === 'swing') {
      const w = me.atk.heavy ? ATK.heavy : ATK.light;
      if (!me.atk.done && me.atk.t >= w.hitAt) { me.atk.done = true; strike(); }
      if (me.atk && me.atk.t < w.hitAt + 0.05 && !me.held) {   // you step into the blow
        const lunge = (me.atk.heavy ? 2.2 : 1.2) * dt;
        [me.x, me.z] = W.collide(me.x - Math.sin(me.yaw) * lunge, me.z - Math.cos(me.yaw) * lunge, 0.35, me.y);
      }
      const canChain = me.atk.queued && !me.atk.heavy && me.atk.done && me.atk.t >= w.hitAt + (me.atk.result === 'miss' ? 0.38 : 0.32);
      if (canChain || me.atk.t >= (me.atk.len || w.len)) {
        const queued = me.atk.queued; me.atk = null; lastSwingEnd = performance.now() / 1000;
        if (queued && me.alive && !me.held && !me.clutch && !me.block) { me.atk = { phase: 'charge', t: 0, chain: true }; release(); }
      }
    } else if (me.atk.t > 1.5) release();               // held too long: it goes anyway
  }
  me.hurtT = Math.max(0, me.hurtT - dt);
  me.y += (W.floorAt(me.x, me.z) - me.y) * Math.min(1, dt * 14);   // up and down the shelter steps
  lootStep(dt, moving);
  gateStep(dt, rawDt, moving);
  if (me.clutch) {
    const c = me.clutch, v = shView[c.i];
    c.t += dt;
    if (!me.alive || !v || v.mode === 'dead' || (c.t > 0.4 && v.mode !== 'hold') || c.t > SH.hold + 0.4) letGo(v && v.mode === 'stagger' ? 'It lets go.' : null);
    else {
      // pulled in close, facing it, and it gnaws at you
      const dx = me.x - v.x, dz = me.z - v.z, d = Math.hypot(dx, dz) || 1;
      me.x += (v.x + dx / d * 1.1 - me.x) * Math.min(1, dt * 8); me.z += (v.z + dz / d * 1.1 - me.z) * Math.min(1, dt * 8);
      let dy = Math.atan2(dx, dz) - me.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); me.yaw += dy * Math.min(1, dt * 12); me.pitch += (0.08 - me.pitch) * Math.min(1, dt * 8);
      c.biteT -= dt;
      if (c.biteT <= 0) { c.biteT = SH.biteEvery; hurt(SH.bite, 'shambler', 0.25); snd('claw-hit', 'hit', 0.45); }
    }
  }

  // ---- needs: hunger always, sanity by how far out you are ----
  if (me.alive && started) {
    me.hunger = Math.max(0, me.hunger - dt * 0.12);
    if (me.hunger <= 0) hurt(dt * 0.5, 'hunger', 0);
    const block = W.blockAt(me.z);
    if (W.isSafe(me.x, me.z)) me.sanity = Math.min(100, me.sanity + dt * 3);
    else {
      let drain = 0.12 * block;                                    // the further out, the more it wears on you
      // zombies on you: each one close and after you
      const close = shView.filter((v) => v.mode !== 'dead' && v.mode !== 'gone' && v.mode !== 'idle' && v.mode !== 'down' && Math.hypot(v.x - me.x, v.z - me.z) < 7).length;
      drain += Math.min(4, close) * 0.5;
      // her: near, worse if you can see her, worse still if she's on to you
      if (monsterView.on !== 0) {
        const d = Math.hypot(monsterView.x - me.x, monsterView.z - me.z);
        if (d < 25) drain += (25 - d) / 25 * 1.4 * (W.canSee(me.x, me.z, monsterView.x, monsterView.z, 2.4, 1.55) ? 1.6 : 1) * (monsterView.mode === 'lock' ? 1.5 : 1);
      }
      if (me.clutch) drain += 1.5;
      me.sanity = Math.max(0, me.sanity - dt * drain);
    }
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
  let players = null;
  if (net.isHost()) {
    players = [{ id: net.id, x: me.x, z: me.z, moving, crouch: me.crouch, lit: false, alive: me.alive && me.held !== 'eaten' }];
    for (const r of net.remotes.values()) { const d = net.sample(r); if (d) players.push({ id: r.id, x: d.x, z: d.z, moving: !!d.mv, crouch: !!d.cr, lit: false, alive: d.alive !== false }); }
    const wopts = { isSafe: W.isSafe, canSee: W.canSee, collide: W.collide, path: W.path, bounds: W.bounds };
    if (enabled.lullaby) {
      for (const e of stepLullaby(L, dt, players, noises, { ...wopts, isSafe: W.isSafeLullaby })) monsterCall(e);
      monsterView = { x: L.x, z: L.z, face: L.face, mode: L.mode, victim: L.victim, speed: L.speed, tx: L.target?.x, tz: L.target?.z, on: 1 };
    } else monsterView = { x: 0, z: -500, face: 0, mode: 'drift', on: 0 };
    if (enabled.shambler) PACKS.forEach(({ P }, pi) => stepPack(P, SHS.filter((S) => S.pack === pi), dt, Math.random, W.bounds, roadX));
    if (enabled.shambler) { separate(SHS, W.collide); assignFlanks(SHS); }
    const shopts = { ...wopts, others: SHS };
    if (enabled.shambler) SHS.forEach((S, i) => {
      const before = S.mode;
      for (const e of stepShambler(S, dt, players, noises, shopts)) {
        if (e.k === 'slam') shamblerCall({ k: 'slam', d: { i, x: +e.x.toFixed(2), z: +e.z.toFixed(2), face: +e.face.toFixed(3) } });
        if (e.k === 'limb') shamblerCall({ k: 'limb', d: { i, limb: e.limb } });
        if (e.k === 'clutch') shamblerCall({ k: 'clutch', d: { i, x: +e.x.toFixed(2), z: +e.z.toFixed(2), face: +e.face.toFixed(3) } });
        // the wail wakes the pack, and carries far enough to bring the Lullaby (to whoever they spotted)
        if (e.k === 'alert') { shamblerCall({ k: 'alert', d: { i } }); alertPack(SHS, S, e.target); makeNoise(S.x, S.z, NOISE.wail, e.target.id); }
      }
      if ((S.mode === 'windup' || S.mode === 'grabwind') && before !== S.mode) shamblerCall({ k: 'roar', d: { i } });
      const v = shView[i]; if (v.mode !== S.mode) v.t = 0;
      Object.assign(v, { x: S.x, z: S.z, face: S.face, mode: S.mode, t: S.t, hp: S.hp, speed: S.speed });
    });
    net.sendMonsters({ l: enabled.lullaby ? monsterView : null, s: enabled.shambler ? SHS.map((S) => [+S.x.toFixed(2), +S.z.toFixed(2), +S.face.toFixed(2), S.mode, S.hp, +S.speed.toFixed(2), ['foreL', 'foreR', 'armL', 'armR', 'head'].reduce((a, n, b) => a | (S.limbs[n] ? 1 << b : 0), 0)]) : [] });
  } else {
    if (remoteMonster) {
      const k = Math.min(1, dt * 8);
      monsterView = { ...remoteMonster, x: monsterView.x + (remoteMonster.x - monsterView.x) * k, z: monsterView.z + (remoteMonster.z - monsterView.z) * k };
    } else monsterView = { x: 0, z: -500, face: 0, mode: 'drift', on: 0 };
    shView.forEach((v, i) => {
      const r = remoteSh && remoteSh[i];
      if (!r) { v.mode = 'gone'; return; }
      const k = Math.min(1, dt * 8);
      v.x += (r[0] - v.x) * k; v.z += (r[1] - v.z) * k; v.face = r[2];
      if (v.mode !== r[3]) { v.mode = r[3]; v.t = 0; } else v.t += dt;
      v.hp = r[4]; v.speed = r[5]; if (r[6] !== undefined) shModels[i].sync(r[6]);
    });
  }
  M.group.visible = !!monsterView.on || monsterView.on === undefined;
  shView.forEach((v, i) => {
    v.hitT = Math.max(0, v.hitT - dt);
    const on = net.isHost() ? enabled.shambler : v.mode !== 'gone';
    shModels[i].group.visible = on;
    if (on) shModels[i].update(dt, t, v);
  });
  noises.length = 0;
  const md = Math.hypot(me.x - monsterView.x, me.z - monsterView.z);
  M.update(dt, t, { ...monsterView, dist: md, look: lookTarget() });
  if (M.attack && M.attack.t > 2.35 && !M.attack.screeched) { M.attack.screeched = true; if (md < 25) A.screech(Math.max(0.2, 1 - md / 25)); }

  // ---- shamblers moan as they roam, more often when they're after someone ----
  shView.forEach((v) => {
    if (v.mode === 'dead' || v.mode === 'gone' || !(net.isHost() ? enabled.shambler : true)) return;
    v.moanT -= dt;
    if (v.moanT <= 0) { v.moanT = (v.mode === 'idle' ? 7 : 3.5) + Math.random() * 7; if (Math.hypot(v.x - me.x, v.z - me.z) < 40) snd('sh-moan', 'groan', v.mode === 'idle' ? 0.6 : 0.9, v); }
  });
  updateDebris(scene, dt); updateGlints(t);
  for (let i = gore.length - 1; i >= 0; i--) {
    const g = gore[i]; g.life -= dt; g.vy -= 9 * dt;
    g.m.position.x += g.vx * dt; g.m.position.y = Math.max(0.02, g.m.position.y + g.vy * dt); g.m.position.z += g.vz * dt;
    if (g.m.position.y <= 0.02) { g.vx *= 0.8; g.vz *= 0.8; }
    if (g.life <= 0) { scene.remove(g.m); gore.splice(i, 1); }
  }

  // ---- what insanity does: tunnel vision and drained colour, your heartbeat, and (near the bottom) her song from
  // somewhere she isn't, and the world swaying
  {
    const ins = started && me.alive ? 1 - me.sanity / 100 : 0;
    insane += (ins - insane) * Math.min(1, rawDt * 1.5);
    if (Math.abs(insane - insaneShown) > 0.01) {
      insaneShown = insane;
      $('insane').style.opacity = String(Math.max(0, (insane - 0.25) / 0.75));
      canvas.style.filter = insane > 0.3 ? `saturate(${(1 - 0.75 * (insane - 0.3) / 0.7).toFixed(2)}) contrast(${(1 + 0.15 * (insane - 0.3) / 0.7).toFixed(2)})` : '';
    }
    A.setHeart(me.sanity < 50 && me.alive ? (50 - me.sanity) / 50 : 0);
    if (me.alive && me.sanity < 25) {
      phantomT -= rawDt;
      if (phantomT <= 0) {
        phantomT = 8 + Math.random() * 12;
        const real = Math.atan2(monsterView.x - me.x, monsterView.z - me.z), a = real + Math.PI * (0.5 + Math.random()), r = 15 + Math.random() * 12;
        A.phantom(me.x + Math.sin(a) * r, me.z + Math.cos(a) * r, 0.4 + (25 - me.sanity) / 50);
      }
    }
  }

  // ---- held by it: lifted, dropped, eaten ----
  let camY = me.crouch ? 1.05 : 1.55, shake = me.hurtT * 0.15 + (me.clutch ? 0.025 : 0), roll = 0;
  if (!me.alive && me.cause && me.cause !== 'lullaby') {   // beaten down: you fall
    me.deadT += dt; const k = Math.min(1, me.deadT / 0.7);
    camY = 1.55 - k * 1.3; roll = k * 1.1;
  }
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
    m.position.set(d.x, d.y || 0, d.z); m.rotation.y = d.yaw; m.visible = d.alive !== false;
    if (m.userData.tagName !== r.name) { m.remove(m.userData.tag); m.userData.tag = nameTag(r.name); m.userData.tag.position.y = 2.3; m.add(m.userData.tag); m.userData.tagName = r.name; }
  }
  net.sendState({ x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), mv: moving ? 1 : 0, cr: me.crouch ? 1 : 0, alive: me.alive && me.held !== 'eaten' });

  // ---- camera ----
  // peeking: hold Q or E. Only your head leans out; your body (what monsters see) stays put.
  const wantLean = me.alive && !me.held && !me.atk ? (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0) : 0;
  lean += (wantLean - lean) * Math.min(1, rawDt * 9);
  let lx = Math.cos(me.yaw) * 0.5 * lean, lz = -Math.sin(me.yaw) * 0.5 * lean;
  for (let k = 1; k >= 0; k -= 0.1) {                       // don't lean your head into a wall
    const [cx, cz] = W.collide(me.x + lx * k, me.z + lz * k, 0.12, me.y);
    if (Math.hypot(cx - (me.x + lx * k), cz - (me.z + lz * k)) < 1e-4) { lx *= k; lz *= k; break; }
    if (k <= 0.05) { lx = 0; lz = 0; }
  }
  roll -= lean * 0.16;
  camera.position.set(me.x + lx + (Math.random() - 0.5) * shake, me.y + camY + (moving ? Math.sin(t * { crouch: 6, walk: 7.5, sprint: 11 }[gait]) * { crouch: 0.006, walk: 0.01, sprint: 0.018 }[gait] : 0) + (Math.random() - 0.5) * shake, me.z + lz);
  target.set(me.x + lx - Math.sin(me.yaw) * Math.cos(me.pitch), me.y + camY + Math.sin(me.pitch), me.z + lz - Math.cos(me.yaw) * Math.cos(me.pitch));
  if (me.held === 'lift' || me.held === 'eaten') { M.faceWorld(faceW); target.lerp(faceW, Math.min(1, me.heldT / 0.4)); }
  camera.lookAt(target);
  camKick.pitch *= Math.exp(-rawDt * 14); camKick.roll *= Math.exp(-rawDt * 10);
  camKick.yaw *= Math.exp(-rawDt * 7);
  camera.rotateY(camKick.yaw); camera.rotateX(camKick.pitch); roll += camKick.roll;
  if (me.sanity < 25 && me.alive) roll += Math.sin(t * 0.7) * 0.035 * (25 - me.sanity) / 25;   // the world sways
  if (roll) camera.rotateZ(roll);
  // zoom: hold V
  const fov = keys.has('v') && me.alive && !me.held ? 30 : 62;
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
  updateWeapon(dt, t);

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
  let nearSh = null, nsd = Infinity;
  shView.forEach((v) => { const d = Math.hypot(v.x - me.x, v.z - me.z); if (v.mode !== 'gone' && v.mode !== 'dead' && d < nsd) { nsd = d; nearSh = v; } });
  if (debug) $('debug').textContent = (enabled.shambler && nearSh ? `Shambler: ${nearSh.mode}  ${nsd.toFixed(1)} m  hp ${nearSh.hp | 0}\n` : '') + (monsterView.on === 0 ? 'Lullaby: off' : `Lullaby: ${monsterView.mode}  ${md.toFixed(1)} m  ${W.canSee(monsterView.x, monsterView.z, me.x, me.z, me.crouch ? RULES.headCrouch : RULES.headStand, RULES.eye) ? 'in sight' : 'hidden'}`) + `  ${net.isHost() ? '(you run them)' : ''}\nblock ${W.blockAt(me.z)}  ${me.crouch ? 'crouching' : ''}  ${net.online ? 'online, ' + (net.remotes.size + 1) + ' here' : 'offline'}`;
  if (stats) $('stats').textContent = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}\nhealth ${me.health | 0}  hunger ${me.hunger | 0}  sanity ${me.sanity | 0}\nfood ${me.food}  supplies ${me.supplies}  (cap ${me.cap})  stones ${me.stones}\ntown food store ${townFood | 0}`;
  // the air: lighter inside the walls, thickest on the bare outskirts, then the ordinary fog of the wild
  {
    const z = me.z, town = Math.max(0, Math.min(1, (z - 0.5) / 3));
    const far = 26 + town * 18, near = 2 + town * 3;
    scene.fog.far += (far - scene.fog.far) * Math.min(1, rawDt * 2); scene.fog.near += (near - scene.fog.near) * Math.min(1, rawDt * 2);
    fogCol.setHex(FOG).lerp(townFog, town); scene.fog.color.lerp(fogCol, Math.min(1, rawDt * 2)); scene.background.copy(scene.fog.color);
  }
  renderer.autoClear = false; renderer.clear();
  camera.layers.set(0); renderer.render(scene, camera);
  // the weapon, drawn over the world so it never goes into a wall (without the background, which would wipe the frame)
  const bg = scene.background; scene.background = null;
  renderer.clearDepth(); camera.layers.set(1); renderer.render(scene, camera);
  scene.background = bg; camera.layers.set(0);
}
frame();

// for automated tests only: ?debug exposes the state
if (new URLSearchParams(location.search).has('debug')) window.__ly = { me, L, M, W, SHS, shView, enabled, caches, wpn };
