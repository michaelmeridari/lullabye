// Lullabye, first grey-box slice: two players (or more) in a gatehouse town, a 400 m road
// through woods, works and marsh (world.js), and the Lullaby out there. The point of this slice is to find out
// whether the Lullaby's rules (js/lullaby.js) are scary and fair, with noise as the core.
//
// Controls: click to capture the mouse. W A S D walk, Shift sprints (loud), C crouches (quiet),
// G throws a stone (a noise where it lands), Q / E peek round corners (your body stays hidden), F uses what's in front of you (food store, shop,
// plaque, a cache on the ground). Left click attacks (tap: quick, hold: heavy), right click blocks,
// Space jumps, hold V to zoom. N shows the noise rings and the
// monsters' minds (debug), Tab your stats. The title screen picks which monsters are out there.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createNet } from './net.js';
import { createLullaby, stepLullaby, NOISE, RULES, menace } from './lullaby.js';
import { createAudio, SONGS } from './audio.js';
import { createLullaby as createLullabyModel } from './lullaby-art.js';
import { view } from './senses.js';
import { createSurvivor, dressWorker } from './people.js';
import { createDresser } from './dress.js';
import { encode, decode, anyone, colour } from './looks.js';
import { createShambler, stepShambler, hitShambler, inSlam, inGrab, alertPack, createPack, stepPack, separate, assignFlanks, shoveShambler, SH } from './shambler.js';
import { createShamblerModel, updateDebris } from './shambler-model.js';
import { roadX } from './world.js';
import { STORES, fill } from './stores.js';
import { ITEMS, START, createPack as newPack, add, take as takeOut, count, canFit, spill, worn, remove as takeAway, changeBack } from './items.js';
import { createPackUI } from './packui.js';
import { weaponModel } from './gear.js';
import { createAnomalies } from './anomaly.js';
import { createBindings, ACTIONS, tokenOf, nameOf } from './keys.js';
import { newLife, load as loadLife, level, outside, stepped, searched, reach, effect, marks, epitaph, arrival, picked, DEATH, SKILLS } from './living.js';
import { createForester, straying, FOREST } from './forester.js';
import { createAir, DAY } from './air.js';
import { createDefenders, stepDefenders, hurtDefender } from './defend.js';
import { TEX, mat, blockGeo, loft, merge, paint, mottled } from './art.js';

// ---------- renderer: PS1, 240 lines, chunky pixels, heavy fog ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 420);
const air = createAir({ scene, camera, renderer });   // sky, fog, day and night, lamps, and the picture itself (air.js)

const W = buildWorld(scene, air);
const A = createAudio();
const $ = (id) => document.getElementById(id);
const binds = createBindings((() => { try { return JSON.parse(localStorage.getItem('ly.keys')); } catch { return null; } })());      // your keys (keys.js)
const say = (text, secs = 3) => { const m = $('msg'); m.textContent = binds.text(text); m.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => m.classList.remove('on'), secs * 1000); };

// ---------- me ----------
const me = {
  x: W.spots.spawn.x, z: W.spots.spawn.z, yaw: 0, y: W.floorAt(W.spots.spawn.x, W.spots.spawn.z, -3), pitch: 0, name: 'Wanderer',
  health: 100, hunger: 100, sanity: 100, pack: newPack(), worn: { ...START }, tea: 0,
  alive: true, crouch: false, held: null, heldT: 0, stepT: 0, muttT: 0, deadT: 0, cause: null,
  atk: null, block: false, guard: 100, guardT: 0, guardRest: 0, dodge: null, dodgeCd: 0, hurtT: 0, loot: null, crank: null, light: false,
};
// what you carry lives in the pack (items.js); these read and change it by count, so `me.food++` puts a tin in the
// pack. What won't go in ends up at your feet.
for (const [name, k] of [['food', 'food'], ['supplies', 'supplies'], ['stones', 'stones'], ['bandages', 'bandage']]) Object.defineProperty(me, name, {
  get: () => count(me.pack, k),
  set: (n) => { const d = Math.round(n) - count(me.pack, k); if (d < 0) takeOut(me.pack, k, -d); else if (d > 0) { const left = d - add(me.pack, k, d); if (left > 0) layDown(Array(k === 'stones' ? Math.ceil(left / 3) : left).fill(k)); } },
});
Object.defineProperty(me, 'weapon', { get: () => me.worn.hand });
const wielding = () => ITEMS[me.worn.hand] || ITEMS.pipe;
me.stones = 3;
// this one survivor's life: what they've learned by staying in it (living.js). Kept if you close the page; lost if you die
let life = loadLife(localStorage.getItem('ly.life')), lifeFx = effect(life), lifeT = 0;
const learned = (text) => { lifeFx = effect(life); if (text && me.alive) say(text, 3); };
const keepLife = () => { try { localStorage.setItem('ly.life', JSON.stringify(life)); } catch { /* private window */ } };
let generation = Number(localStorage.getItem('ly.gen') || 1);
const roman = (n) => {                     // any generation: XIV, XXIII, ...
  let out = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { out += r; n -= v; }
  return out;
};

// ---------- network ----------
const net = createNet({
  town: new URLSearchParams(location.search).get('town') || 'start',
  name: me.name,
  on: (k, a, b, c) => {
    if (k === 'food') { if (a !== null) townFood = a; else if (b === 'eat') townFood = Math.max(0, townFood - c); else townFood = Math.min(100, townFood + c); }
    else if (k === 'plaque') { plaque = a || []; W.setPlaque(plaque.map((p) => p.name)); }
    else if (k === 'died-offline') { plaque.push({ name: a, at: Date.now() }); W.setPlaque(plaque.map((p) => p.name)); }
    else if (k === 'monsters' && !net.isHost() && a) { remoteMonster = a.l || null; remoteSh = a.s || []; remoteFolk = a.f || null; }
    else if (k === 'ev') onEvent(a, b, c);
    else if (k === 'join') { say(`${b} came through the gate.`); if (net.isHost()) { for (const [i, R] of risen) if (SHS[i].mode !== 'gone') net.event('risen', { i, n: R.n, lk: R.lk, wp: R.wp }); if (air.override) net.event('sky', { s: air.override }); net.event('csync', { t: caches.flatMap((c) => (c.taken && !c.dyn ? [c.id] : [])).slice(0, 300) }); for (const c of caches.filter((q) => q.dyn && !q.taken).slice(-40)) net.event('loot', { x: c.x, z: c.z, r: c.rarity, need: c.need, total: c.items.length, items: c.items, look: c.own.look, id: c.id }); for (const c of caches) if (!c.dyn && !c.taken && c.known) net.event('cachel', { i: c.id, items: c.items }); } }
    else if (k === 'bye') removeRemote(a);
    else if (k === 'welcome' && a) { air.setServerTime(a.now); if (a.town) loadTown(a.town); }
    else if (k === 'reset') startOver();
    else if (k === 'offline') say('Lost the town. Trying again...');
  },
});
let townFood = 60, plaque = [];

// ---------- taking over as host: the monsters carry on from where everyone last saw them ----------
// the town's state outlives a session: the host saves it to the town's server, and it's loaded on joining
function loadTown(T) {
  if (typeof T.stock === 'number') shopStock = T.stock;
  if (T.stash) Object.assign(stash, T.stash);
  if (T.lvl) Object.assign(town.lvl, T.lvl);
  if (T.hp) Object.assign(raid.hp, T.hp);
  if (T.rb) Object.assign(raid.rebuild, T.rb);
  if (T.broken) for (const g of ['outer', 'inner']) if (T.broken[g]) W.breakGate(g);
}
let savedTown = '', saveT = 0, resetting = false;
// the town's been started over (by any of you): begin again from the title screen
function startOver() { if (resetting) return; resetting = true; try { localStorage.removeItem('ly.gen'); localStorage.removeItem('ly.life'); localStorage.removeItem('ly.dead'); sessionStorage.setItem('ly.over', '1'); } catch { /* */ } location.reload(); }
function saveTown() {
  const now = performance.now() / 1000;
  if (resetting || !net.isHost() || !net.online || now - saveT < 5) return;
  saveT = now;
  const T = JSON.stringify({ stock: shopStock, stash, lvl: town.lvl, hp: { outer: Math.round(raid.hp.outer), inner: Math.round(raid.hp.inner) }, rb: raid.rebuild, broken: W.broken });
  if (T !== savedTown) { savedTown = T; net.saveTown(JSON.parse(T)); }
}
let wasHost = false, stockShown = -1;
function takeOver() {
  const now = net.isHost();
  if (now && !wasHost && started) {
    shView.forEach((v, i) => {
      const S = SHS[i]; if (!S || v.mode === 'gone') return;
      Object.assign(S, { x: v.x, z: v.z, y: v.y || 0, face: v.face, hp: v.hp, mode: v.mode === 'dead' ? 'dead' : 'idle', t: 0, target: null, route: null, stuck: 0 });
    });
    if (monsterView && monsterView.on !== 0) Object.assign(L, { x: monsterView.x, z: monsterView.z, face: monsterView.face || 0, mode: 'drift', t: 0, target: null, victim: null, lockId: null, route: null, wander: null });
  }
  wasHost = now;
}

// ---------- the Forester: leave the road for the deep trees and it comes. Each of you has your own reckoning with it
// (your own game decides), and whoever's nearby sees it standing there ----------
const forest = createForester(scene, W.groundY, (a, b, c, d) => W.canSee(a, b, c, d, 1.5, 2.5)), faceF = new THREE.Vector3(); let woodSaid = 0, creakT = 0; me.wood = 0; me.woodY = 0;
const WOOD_SAYS = ['The trees have gone quiet.', 'Something moves when you move.', 'GO BACK TO THE ROAD.'];
function foresterStep(dt, t) {
  if (me.held === 'wood') {
    const k = forest.taking; me.woodY = Math.min(1.7, Math.max(0, k - 0.35) * 2.6); $('taken').style.opacity = Math.max(0, Math.min(1, (k - 1.5) / 0.35));
    if (me.alive && k > 1.9) die('forester');
    if (k > 3.5) forest.update(dt, t, null); else forest.update(dt, t, null); return;
  }
  const on = me.alive && started && !me.held && !me.clutch && me.y > -0.5; if (on) me.wood = straying(me.wood, W.stray(me.x, me.z), dt, 1 + 0.35 * air.night); else if (!me.alive) me.wood = 0;
  const n = FOREST.stages.filter((q) => me.wood > q).length; if (n > woodSaid) { say(WOOD_SAYS[n - 1], n > 2 ? 4 : 3); A.play('wood-creak', 0.35 + n * 0.2, { x: me.x + (Math.sign(me.x - roadX(me.z)) || 1) * (16 - n * 3), y: 3, z: me.z }); woodSaid = n; } else if (me.wood < 0.05) woodSaid = 0;
  let s = me.wood > 0.3 ? { x: me.x, z: me.z, yaw: me.yaw, m: me.wood } : null; if (!s) for (const r of net.remotes.values()) { const d = net.sample(r); if (d && d.fs > 0.3 && Math.hypot(d.x - me.x, d.z - me.z) < 70) { s = { x: d.x, z: d.z, yaw: d.yaw, m: d.fs }; break; } }
  if (s) s.out = Math.sign(s.x - roadX(s.z)) || 1;
  if (me.wood >= 1 && on) { me.held = 'wood'; me.heldT = 0; me.atk = null; me.block = false; if (packUI.on) openPack(false); forest.take(me.x, me.z, s.out); say('', 0.1); forest.root.traverse((c) => c.layers.set(1)); A.play('wood-take', 1.1); net.event('wtake', { x: +me.x.toFixed(1), z: +me.z.toFixed(1), v: myVoice }); setTimeout(() => A.play(myVoice === 'f' ? 'scream-f' : 'scream', 0.8), 450); return; }
  if (forest.update(dt, t, s) === 'step') { const P = forest.pos; A.play('wood-step', 1.3, { x: P.x, y: 1, z: P.z }); if (Math.hypot(P.x - me.x, P.z - me.z) < 14) me.hurtT = Math.max(me.hurtT, 0.12); }
}

// ---------- where the Lullaby wanders: round whoever's furthest out, so a longer road isn't a safer one ----------
const haunt = (players) => { const zs = players.filter((p) => p.alive && !W.isSafe(p.x, p.z)).map((p) => p.z), z = Math.min(-55, ...zs), R = 50 - 20 * air.night; return { x0: -30, x1: 30, z0: Math.max(W.bounds.z0, z - R), z1: Math.min(-1.8, z + R) + 38 }; };      // (she keeps 38 m off the near end of it herself)

// ---------- noises ----------
const noises = [];            // this step's, for the host's Lullaby
const rings = [];             // for the debug view
// the places where something's wrong: they move each day, and in a hush no noise gets out
const An = createAnomalies(scene, W.groundY); let hushK = 0, coldK = 0, coldT = 0, metHush = false, metCold = false;
const makeNoise = (x, z, r, by = net.id, send = true) => {
  if (An.hushed(x, z)) return;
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
PACKS.push({ P: createPack(W.spots.fallen.x - 1, W.spots.fallen.z + 0.5), n: 5, stay: true });      // whoever held the other checkpoint, still there
for (const h of W.haunts) PACKS.push({ P: createPack(h.x, h.z), n: h.n, stay: h.stay, far: true, side: h.side, at: h.at, B: h.at ? null : { x0: -30, x1: 30, z0: h.z0, z1: h.z1 + SH.roamBuffer } });      // and down the rest of the road (these don't come to raids)
let inK = 0;
// your nerves come back slowly: a little anywhere safe, properly by a fire
const REST = { safe: 0.25, fire: 1.4 }, FIRES = [[3.6, 18.6], [-10.2, 28.2], [4.6, 8.6], [22.4, 38.4], [W.spots.outpost.x + 1.2, W.spots.outpost.z - 0.4], ...W.fires]; let warmed = false;
// a shut gate keeps her at arm's length: her hands may come through the slot, not her face
const atGate = (x, z, r, y) => { const p = W.lull.collide(x, z, r, y); if (W.gateShut() && p[1] > -W.PASSAGE - 1.15 && p[1] < -W.PASSAGE + 0.1 && Math.abs(p[0]) < 4) p[1] = -W.PASSAGE - 1.15; return p; };
let nightSaid = false;
let hummed = false, litHint = false;
const PLACES = [[-111, 'The checkpoint. Rest here: it\'s halfway to nothing.'], [-134, 'The trees come right up to the road.'], [-188, 'Fields. Somebody farmed this.'], [-239, 'The road goes in one side of the works and out the other. In the narrow ways, she can\'t follow.'], [-318, 'Marsh. Keep to the road and the boards: wading is slow, and loud.'], [-386, 'Another town. The gate\'s shut, but there\'s a fire.']].map(([z, say]) => ({ z, say }));      // said once, the first time you get there
const RISEN = 3; for (let i = 0; i < RISEN; i++) PACKS.push({ P: createPack(0, -500), n: 0, stay: true, far: true });      // room for a few of your own dead (below)
const home = (S) => PACKS[S.pack].stay || PACKS[S.pack].far;      // the ones a raid doesn't stir
const SHS = [];
PACKS.forEach(({ P, n, at }, pi) => { for (let k = 0; k < n; k++) { const a = k * 2.4; SHS.push(at ? createShambler(at[k][0], at[k][1], pi) : createShambler(P.x + Math.cos(a) * 1.6, P.z + Math.sin(a) * 1.6, pi)); } });
const ownFrom = SHS.length; for (let i = 0; i < RISEN; i++) SHS.push(Object.assign(createShambler(0, -500, PACKS.length - RISEN + i), { mode: 'gone' }));
SHS.forEach((S, i) => { S.grabber = i % 3 === 1 && i < ownFrom; });   // about a third of them grab
const worker = (i) => dressWorker(createShamblerModel(scene, i + 1), ['helmet', 'vest', 'mask'][i % 3], i + 1);   // the workers they used to be
const shModels = SHS.map((_, i) => worker(i));
const shView = SHS.map((S) => ({ x: S.x, z: S.z, face: S.face, mode: S.mode, t: 0, hp: S.hp, speed: 0, hitT: 0, hitHeavy: false, moanT: 2 + Math.random() * 10 }));
let remoteSh = null, remoteFolk = null;
// the townspeople who stay to fight in a raid (host only)
const DEFS = createDefenders(W.fighters.map((f) => ({ x: f.hx, z: f.hz, post: f.fight.post, weapon: f.fight.weapon })));
const shamblerCall = (e) => { net.event(e.k, e.d); onEvent(net.id, e.k, e.d); };

// who it turns towards: its victim, else whoever is nearest (me or another player)
function lookTarget() {
  const pos = new Map([[net.id, { x: me.x, z: me.z }]]);
  for (const r of net.remotes.values()) { const d = net.sample(r); if (d) pos.set(r.id, { x: d.x, z: d.z }); }
  if (M.attack && pos.has(M.attack.victim)) return pos.get(M.attack.victim);
  if ((monsterView.mode === 'wail' || monsterView.mode === 'lock') && pos.has(monsterView.lk)) return pos.get(monsterView.lk);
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
// how you look to the others: chosen on the title screen
let mine; { let was = null; try { was = localStorage.getItem('ly.dress') || localStorage.getItem('ly.look'); } catch {} mine = was ? decode(was) : anyone(); }
let myLook = mine.kind, myDress = encode(mine.kind, mine.look), dressHands = () => {};
const dresser = createDresser($('dress'), { get: () => mine, set: (kind, look) => { mine = { kind, look }; myLook = kind; myDress = encode(kind, look); try { localStorage.setItem('ly.dress', myDress); } catch {} dressHands(); } });
dresser.show(true);
// and how you sound when she has you: a man's scream or a woman's (the others hear yours, you hear theirs)
let myVoice = localStorage.getItem('ly.voice') === 'f' ? 'f' : 'm';
for (const k of ['m', 'f']) { $('voice-' + k).checked = myVoice === k; $('voice-' + k).addEventListener('change', () => { myVoice = k; try { localStorage.setItem('ly.voice', k); } catch {} }); }
const voiceOf = (id) => { if (id === net.id) return myVoice; const r = net.remotes.get(id), d = r && net.sample(r); return d && d.vc === 'f' ? 'f' : 'm'; };
const remoteMesh = (r, look, code) => {
  let m = remoteMeshes.get(r.id);
  if (m && look && (m.userData.p.kind !== look || code && m.userData.code !== code)) { removeRemote(r.id); m = null; }
  if (!m) {
    const p = createSurvivor(scene, look || 'cap', null, code ? decode(code, look).look : null); m = p.group; p.glass.color.setHex(0xd08a40);
    m.userData = { p, code, tag: nameTag(r.name), tagName: r.name, low: 0, speed: 0, sw: null, swing: null }; m.userData.tag.position.y = 2.2; m.add(m.userData.tag); remoteMeshes.set(r.id, m);
  }
  return m;
};
const removeRemote = (id) => { const m = remoteMeshes.get(id); if (m) { scene.remove(m); if (m.userData.fake) scene.remove(m.userData.fake.group); remoteMeshes.delete(id); } };

// ---------- caches: food (pale) and supplies (blue-grey), in four rarities; rarer ones are more likely deeper out ----------
// time: how long a full search takes (s); total: what a full search yields; you get it bit by bit as you search
// something put down: the thing itself lying there, or (when somebody died) their whole pack
function groundModel(k, h) {
  const g = new THREE.Group(), slot = k !== 'pack' && ITEMS[k].slot;
  if (slot === 'hand') { const w = weaponModel(k); w.rotation.set(0, 0, Math.PI / 2 - 0.05); w.position.set(0.3, -h / 2 + 0.05, 0); g.add(w); }
  else if (k === 'pack') { const b = new THREE.Mesh(loft([[0, 0.2, 0.15], [0.1, 0.25, 0.19], [0.42, 0.23, 0.17], [0.55, 0.16, 0.11]], { sides: 9, box: 0.6 }), CM.green); b.position.y = -h / 2; b.rotation.set(-0.5, 0, 0.2); g.add(b); const r = new THREE.Mesh(tinG, CM.sack); r.scale.set(2, 5, 2); r.rotation.z = Math.PI / 2; r.position.set(0, -h / 2 + 0.42, -0.16); g.add(r); }
  else { const o = new THREE.Mesh(blockGeo(k === 'food' || k === 'bandage' || k === 'stones' || k === 'clock' ? 0.16 : 0.36, 0.13, 0.24, 1, { ao: 0 }), { food: CM.red, supplies: CM.wood, bandage: CM.white, stones: CM.steel, clock: CM.red, flask: CM.green, vest: CM.green, plate: CM.rust }[k] || CM.sack); o.position.y = -h / 2 + 0.07; g.add(o); }
  const sh = new THREE.Mesh(shadowGeo, air.blobM); sh.scale.set(0.9, 1, 0.7); sh.position.y = -h / 2 + 0.03; sh.renderOrder = 1; g.add(sh); return g;
}
// put down where you are, for anyone to pick up (one thing by itself, or a whole pack)
function layDown(items, look) {
  if (!items.length) return; const t = me.y < -1 && look === 'pack' ? W.hatch.top : null, a = Math.random() * 6.28, r = look === 'pack' ? 0 : 0.5;     // (someone who dies in the shelter: their pack's left by the hatch)
  const d = { id: newId(), x: +(t ? t.x : me.x + Math.sin(a) * r).toFixed(2), z: +(t ? t.z - 0.6 : me.z + Math.cos(a) * r).toFixed(2), r: 'common', need: look === 'pack' ? 2.5 : 0.35, total: items.length, items, look: look || items[0] };
  net.event('loot', d); onEvent(net.id, 'loot', d);
}
const leftIn = (c, items) => { if (!items.length) { emptied(c); return; } c.items = items; c.total = items.length; c.got = 0; c.prog = 0; c.need = Math.max(0.35, items.length * 0.35); c.known = true; c.left = -1; };      // been through: what's still in it is on top
const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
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
// what a cache looks like: food in sacks, crates of tins, a cold box; supplies in toolboxes, steel cases, a locker.
// The rarest is a long red case (what's in it is worth the noise).
const CM = { wood: mat({ map: TEX.planks(), vertexColors: true }), rust: mat({ map: TEX.rust(), vertexColors: true }), green: mat({ map: TEX.sheet(31, 0x4a5a42), vertexColors: true }), blue: mat({ map: TEX.sheet(32, 0x4a5e70), vertexColors: true }), red: mat({ map: TEX.sheet(33, 0x7a3024), vertexColors: true }), white: mat({ map: TEX.concrete(37), vertexColors: true }), dark: mat({ color: 0x24221f, vertexColors: true }), steel: mat({ color: 0x74766e, vertexColors: true }), sack: mat({ map: TEX.ground(), color: 0xc8bc98, vertexColors: true }) };
const tinG = loft([[-0.06, 0.05, 0.05], [0.06, 0.05, 0.05]], { sides: 7, box: 1, shade: 0.1 }), sackG = loft([[-0.5, 0.2, 0.2], [-0.32, 0.46, 0.42], [0.32, 0.46, 0.42], [0.42, 0.2, 0.16], [0.5, 0.26, 0.2]], { sides: 7, box: 0.8, shade: 0.2 });
function cacheModel(food, rarity, w, h, d) {
  const g = new THREE.Group(), b = (x, y, z, a, c, e, m, r = 0) => { const o = new THREE.Mesh(blockGeo(a, c, e, 1, { ao: 0 }), m); o.position.set(x, y, z); o.rotation.y = r; g.add(o); return o; };
  const straps = (m, n) => { for (let i = 0; i < n; i++) b((i / Math.max(1, n - 1) - 0.5) * w * 0.7 * (n > 1 ? 1 : 0), 0.004, 0, 0.05, h + 0.02, d + 0.02, m); };
  if (rarity === 'er') { b(0, -0.03, 0, w * 1.15, h * 0.8, d * 0.8, CM.red); b(0, h * 0.4, 0, w * 1.18, h * 0.16, d * 0.84, CM.red); straps(CM.steel, 3); b(0, h * 0.2, d * 0.43, 0.12, 0.16, 0.04, CM.steel); }
  else if (food && rarity === 'common') { for (const [x, z, r, k] of [[-w * 0.2, 0, 0.3, 1], [w * 0.28, d * 0.1, -0.4, 0.85]]) { const o = new THREE.Mesh(sackG, CM.sack); o.scale.set(w * 0.62 * k, h * 1.15 * k, d * 0.8 * k); o.position.set(x, -h * 0.5 + h * 0.56 * k, z); o.rotation.set(0.08, r, 0.1); g.add(o); } }
  else if (food) { b(0, -h * 0.08, 0, w, h * 0.84, d, rarity === 'rare' ? CM.white : CM.wood); if (rarity === 'rare') { b(0, h * 0.38, 0, w * 1.03, h * 0.14, d * 1.03, CM.blue); straps(CM.steel, 2); } else for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(tinG, i % 2 ? CM.red : CM.steel); o.position.set((i % 3 - 1) * w * 0.27, h * 0.4, (i > 2 ? 1 : -1) * d * 0.2); o.rotation.z = i === 4 ? 1.4 : 0; g.add(o); } }
  else if (rarity === 'common') { b(0, -h * 0.1, 0, w, h * 0.72, d * 0.7, CM.blue); b(0, h * 0.3, 0, w * 0.55, 0.03, 0.04, CM.dark); for (const s of [-1, 1]) b(s * w * 0.27, h * 0.23, 0, 0.03, h * 0.16, 0.04, CM.dark); }        // a toolbox
  else { b(0, -h * 0.06, 0, w, h * 0.86, d, CM.green); b(0, h * 0.4, 0, w * 1.02, h * 0.14, d * 1.02, CM.green); straps(rarity === 'rare' ? CM.steel : CM.rust, rarity === 'rare' ? 3 : 2); for (const s of [-1, 1]) b(s * (w / 2 + 0.02), 0, 0, 0.04, 0.05, d * 0.4, CM.dark); }
  const sh = new THREE.Mesh(shadowGeo, air.blobM); sh.scale.set(w * 2, 1, d * 2.4); sh.position.y = -h / 2 + 0.04; sh.renderOrder = 1; g.add(sh);
  return g;
}
const RELICS = ['axe', 'sledge', 'plate', 'frame', 'axe', 'vest'];      // what's at the bottom of the long red case
const LOOSE = { food: { common: 'the sacks', uncommon: 'the crate of tins', rare: 'the cold box', er: 'the long red case' }, supplies: { common: 'the toolbox', uncommon: 'the steel case', rare: 'the banded case', er: 'the long red case' } };
let dropN = 0;
const newId = () => `d${Math.random().toString(36).slice(2, 8)}${dropN++}`, byId = (id) => caches.find((c) => c.id === id);
function addCache(x, z, food, rarity, need, total, own = {}) {       // own: { id, items, look } for things people put down
  const R = RARITY[rarity], [w, h, d] = R.size;
  [x, z] = W.collide(x, z, 0.6);                          // never inside a wall or a wagon
  const m = own.look ? groundModel(own.look, h) : cacheModel(food, rarity, w, h, d); m.position.set(x, W.groundY(x, z) + h / 2, z); m.rotation.y = (x * 7.3 + z * 3.1) % 3; scene.add(m);
  let glint = null;
  if (R.glint) { glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending })); glint.position.set(w * 0.3, h * 0.55, 0); glint.scale.setScalar(0.35 + 0.25 * R.glint); m.add(glint); }
  const items = own.items || [...Array(total).fill(food ? 'food' : 'supplies'), ...(rarity === 'er' ? [RELICS[Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 999) % RELICS.length]] : [])]; total = items.length;
  caches.push({ id: own.id || 's' + caches.length, m, name: own.name || (own.look ? (own.look === 'pack' ? 'the pack' : ITEMS[own.look].name) : LOOSE[food ? 'food' : 'supplies'][rarity]), dyn: !!own.id, own, x, z, items, rarity, need, total, prog: 0, got: 0, glint, taken: false });
}
{
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const span = ([a, b]) => a + rnd() * (b - a);
  for (let i = 0; i < 32; i++) {
    const z = -W.PASSAGE - 2 - rnd() * (-W.near.z0 - W.PASSAGE - 4), x = roadX(z) + (rnd() - 0.5) * 18, food = rnd() < 0.5;
    const rarity = rollRarity(rnd(), Math.min(1, -z / -W.near.z0)), R = RARITY[rarity];
    addCache(x, z, food, rarity, span(R.time), Math.round(span(R.total)));
  }
  // further out there's less to find, and it's better
  for (const [x, z] of W.loot) { const food = rnd() < 0.5, rarity = rollRarity(rnd(), 1), R = RARITY[rarity]; addCache(x, z, food, rarity, span(R.time), Math.round(span(R.total))); }
}
// the ones that belong where they stand: shelves, a fridge, lockers, car boots (stores.js)
{
  let q = 23; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (const st of W.stores) { const S = STORES[st.kind], items = fill(st.kind, rnd); st.stock(items); caches.push({ id: 's' + caches.length, st, name: S.name, x: st.at.x, z: st.at.z, items, rarity: 'common', need: S.time[0] + rnd() * (S.time[1] - S.time[0]), total: items.length, prog: 0, got: 0, k: 0, taken: false }); }
}
// a store stays where it is, standing open, and you can see what's left in it
const stepStores = (dt) => { for (const c of caches) { const by = Math.abs(c.z - me.z) < 65; if (c.m) c.m.visible = by && !c.taken; else if (c.st) c.st.group.visible = by; if (!c.st || !by) continue; const to = c.taken || c.prog > 0 ? 1 : 0; if (c.k !== to) { c.k += Math.sign(to - c.k) * Math.min(Math.abs(to - c.k), dt * 2.2); c.st.open(c.k * c.k * (3 - 2 * c.k)); } const left = c.taken ? 0 : c.total - c.got; if (c.left !== left) { c.left = left; c.st.show(left, c.total); } } };
const nearestCache = () => { let b = null, d = 1.6; for (const c of caches) if (!c.taken) { const q = Math.hypot(me.x - c.x, me.z - c.z); if (q < d) { d = q; b = c; } } return b; };
const emptied = (c) => { c.taken = true; if (c.m) c.m.visible = false; };
const updateGlints = (t) => { for (const c of caches) if (c.glint && !c.taken) {
  const R = RARITY[c.rarity];
  c.glint.material.opacity = R.special ? 0.35 + 0.55 * Math.max(0, Math.sin(t * 2.3 + c.x)) * (Math.sin(t * 17 + c.z) > -0.6 ? 1 : 0.2)   // a restless flicker
                                       : 0.25 * Math.max(0, Math.sin(t * 1.4 + c.x * 3)) ** 6;                                         // a glint now and then
} };

// soft shadows under whatever moves
const shades = []; let shadeN = 0;
function shade(x, z, s, y = 0) { let m = shades[shadeN]; if (!m) { m = new THREE.Mesh(shadowGeo, air.blobM); m.renderOrder = 1; scene.add(m); shades.push(m); } m.visible = true; m.scale.set(s, 1, s); m.position.set(x, y + W.groundY(x, z) + 0.045, z); shadeN++; }

// ---------- events from the others (and the host's monster calls) ----------
function onEvent(from, k, d) {
  if (k === 'n' && d) makeNoise(d.x, d.z, d.r, from, false);
  else if (k === 'grab' && d) { M.grab(d.id); if (d.id === net.id && me.alive) grabbed(); }
  else if (k === 'drop' && d) { M.drop(); if (d.id === net.id) dropped(); }
  else if (k === 'eat' && d) {
    M.eat();
    if (d.id === net.id) { if (me.alive) eaten(); }
    else { const dd = Math.hypot(me.x - monsterView.x, me.z - monsterView.z); if (dd < 25) A.eaten(Math.max(0.15, 1 - dd / 25), voiceOf(d.id)); }
  }
  else if (k === 'wail') {                               // she's locked on to someone, and everyone knows it
    const dd = Math.hypot(me.x - monsterView.x, me.z - monsterView.z), near = Math.max(0, 1 - dd / 28); A.wail(monsterView.x, monsterView.z, dd);
    if (me.alive && near > 0 && me.y > -1) { wailT = 2.4; wailG = near; me.sanity = Math.max(0, me.sanity - 10 * near); }
  }
  else if (k === 'notice' && d) { const v = shView[d.i]; if (v) snd('sh-groan', 'groan', 0.35, v); }
  else if (k === 'cache' && d) { const c = byId(d.i); if (c) emptied(c); }
  else if (k === 'csync' && d) { for (const i of d.t || []) if (byId(i)) emptied(byId(i)); }
  else if (k === 'wtake' && d) { const P = { x: d.x, y: 3, z: d.z }; A.play('wood-take', 1.4, P); setTimeout(() => A.play(d.v === 'f' ? 'scream-f' : 'scream', 1, P), 450); }
  else if (k === 'hum' && d) { if (Math.hypot(me.x - d.x, me.z - d.z) < 40) A.play(d.v === 'f' ? 'hum-f' : 'hum-m', d.g * 4.5, { x: d.x, y: 1.6, z: d.z }); }
  else if (k === 'toll') tolled(false);
  else if (k === 'fell' && net.isHost()) buried(d);
  else if (k === 'risen' && d) riseAs(d);
  else if (k === 'laid' && d) { const R = risen.get(d.i); if (R) { if (d.by === net.id) me.sanity = Math.max(0, me.sanity - 12); say(`${R.n} can rest now.`, 3.5); } }
  else if (k === 'odd' && d) { const w = An.reveal(d.x, d.z); if (w && w.kind === 'cold') A.crackle(d.x, d.z, me); }
  else if (k === 'cachel' && d) { const c = byId(d.i); if (c && !c.taken) leftIn(c, d.items || []); }
  else if (k === 'gate' && d) setGateState(d.s);
  else if (k === 'door' && d) setDoor(!!d.open);
  else if (k === 'cachep' && d) { const c = caches[d.i]; if (c && !c.taken) { c.prog = Math.max(c.prog, d.prog); c.got = Math.max(c.got, d.got); } }
  else if (k === 'hit' && d && net.isHost()) applyHit(d.i, d.dmg, d.heavy, from, d.px, d.pz, d.how);
  else if (k === 'flinch' && d) { const v = shView[d.i]; if (v) { if (d.down) A.fx('slam', near(v, 25) * 0.7); v.hitT = 0.25; v.hitHeavy = !!d.heavy; snd(d.dead ? 'sh-die' : 'sh-groan', d.dead ? 'die' : 'groan', 1, v); if (from !== net.id) blood(v.x, v.z, d.heavy); } }
  else if (k === 'roar' && d) { const v = shView[d.i]; if (v) snd('sh-attack', 'roar', 0.9, v); }
  else if (k === 'alert' && d) { const v = shView[d.i]; if (v) { snd('sh-alert', 'roar', 1.2, v); v.moanT = 4 + Math.random() * 4; } }
  else if (k === 'slam' && d) {
    if (me.alive && !me.held && Math.abs((d.y || 0) - me.y) < 1.2 && inSlam(d, me.x, me.z)) {
      if (me.dodge && me.dodge.t < 0.35) { say('Dodged.', 1); snd('swing', 'swing', 0.5, d); }
      else if (me.block) {
        // you take it on the pipe: a clang and a thud, the world catches for a beat, you're shoved back half a step
        // the block stops it, but each one costs you guard; run out and your guard breaks
        snd('block-hit', 'block', 1); A.fx('hit', 0.6);
        me.guard -= GUARD.perBlock * armHurt(d) * wielding().guard; me.guardRest = GUARD.restAfter;
        kick(0.07, 1.0); hitStop = Math.max(hitStop, 0.07); me.blockHitT = 0.3;
        if (me.guard <= 0) guardBreak();
        const dx = me.x - d.x, dz = me.z - d.z, dl = Math.hypot(dx, dz) || 1;
        me.shove = { x: dx / dl, z: dz / dl, t: 0 };
      }
      else { snd('claw-hit', 'slam', 1); hurt(SH.damage * armHurt(d), 'shambler', 0.6); kick(0.09, 1.2); }
    } else snd('swing', 'swing', 0.6, d);
  }
  else if (k === 'loot' && d) { if (!d.id || !byId(d.id)) addCache(d.x, d.z, !!d.f, RARITY[d.r] ? d.r : 'common', d.need || 2.5, d.total || 2, { id: d.id || newId(), items: Array.isArray(d.items) ? d.items.filter((q) => ITEMS[q]).slice(0, 80) : null, look: d.look === 'pack' || ITEMS[d.look] ? d.look : null }); }
  else if (k === 'clock' && d) startClock(d);
  else if (k === 'sky' && d) setSky(d.s || null);
  else if (k === 'nfall' && d) { snd('claw-hit', 'hit', 0.7, d); if (Math.hypot(d.x - me.x, d.z - me.z) < 30) say(d.f ? 'She\'s in sight. They\'re running.' : 'One of ours is hurt and falling back.', 2.5); }
  else if (k === 'nswing' && d) snd('swing', 'swing', 0.6, d);
  else if (k === 'hatch' && d) setHatch(!!d.open);
  else if (k === 'raid' && d) raidNews(!!d.on);
  else if (k === 'raidreq' && net.isHost()) toggleRaid();
  else if (k === 'bash' && d) { snd('gate-slam', 'slam', 0.55, d); A.play('hit-heavy', 0.35 * near(d, 40), { x: d.x, y: 1.5, z: d.z }); }
  else if (k === 'gbreak' && d) {
    W.breakGate(d.g); const at = d.g === 'outer' ? gateOutside() : { x: 0, z: -0.1 };
    if (!A.play('gate-break', 1, { x: at.x, y: 1.5, z: at.z })) A.fx('slam', near(at, 50));
    say(d.g === 'outer' ? 'The outer gate is down!' : 'The town gate is down! They\'re in the town!', 4);
  }
  else if (k === 'mend' && d) {
    W.mendGates(d.g);
    if (d.g === 'outer') { gate.state = 'shut'; gate.k = 0; } else { inner.open = false; inner.k = 0; }
    say(d.g === 'outer' ? 'The outer gate is back up.' : 'The town gate is back up.', 3);
  }
  else if (k === 'eerie' && d) {
    if (d.s === 'come') say('Her song is coming up the road. She\'s come for the town.', 5);
    else { const dd = Math.hypot(me.x - d.x, me.z - d.z); A.screech(Math.max(0.3, 1 - dd / 40)); if (dd < 25) kick(0.05, 1.5); }
  }
  else if (k === 'upg' && d) { town.lvl = d.lvl; say(`The town has built up its ${UPG[d.k].name}: ${upgNote(d.k)}.`, 4); }
  else if (k === 'upgrade' && d && net.isHost() && UPG[d.k]) applyUpgrade(d.k);
  else if (k === 'ghp' && d) { raid.hp = d.hp; raid.rebuild = d.rb; }
  else if (k === 'repair' && d && net.isHost()) repairGate(d.g, !!d.own);
  else if (k === 'stock' && d) shopStock = d.n;
  else if (k === 'stash' && d) Object.assign(stash, d);
  else if (k === 'given' && d) { if (d.id === net.id) given(d); }
  else if (k === 'stockop' && d && net.isHost()) applyStock(from, d.n, d.buy);
  else if (k === 'stashop' && d && net.isHost()) applyStash(from, d.what, d.n);
  else if (k === 'steal' && d) {
    const v = shView[d.i]; if (!v) return;
    snd('rummage', 'block', 0.8, v);
    if (!raid.told[d.what] && Math.hypot(me.x - v.x, me.z - v.z) < 60) { raid.told[d.what] = true; say(d.what === 'food' ? 'They\'re at the food store!' : 'They\'re robbing the shop!', 3); }
  }
  else if (k === 'rise' && d) { if (shModels[d.i]) shModels[d.i].whole(); }
  else if (k === 'clutch' && d) {
    if (me.alive && !me.held && !me.clutch && Math.abs((d.y || 0) - me.y) < 1.2 && inGrab(d, me.x, me.z) && !(me.dodge && me.dodge.t < 0.35)) {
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
  const S = SHS[i]; if (!S || S.mode === 'dead' || S.mode === 'gone') return;
  for (const e of hitShambler(S, dmg, heavy, by, px, pz, W.collide, how || {})) {
    if (e.k === 'groan') makeNoise(S.x, S.z, SH.groan, by);
    if (e.k === 'release') shamblerCall({ k: 'release', d: { i } });
    if (e.k === 'limb') shamblerCall({ k: 'limb', d: { i, limb: e.limb } });
    if (e.k === 'die' && risen.has(i)) { const R = risen.get(i); shamblerCall({ k: 'laid', d: { i, by } }); if (R.wp) shamblerCall({ k: 'loot', d: { id: newId(), x: +S.x.toFixed(2), z: +S.z.toFixed(2), r: 'common', need: 0.35, total: 1, items: [R.wp], look: R.wp } }); }
    else if (e.k === 'die' && S.stolen > 0) {          // a raider carrying what it took from town: it drops it
      shamblerCall({ k: 'loot', d: { id: newId(), x: +S.x.toFixed(2), z: +S.z.toFixed(2), r: 'common', need: 1.5, total: S.stolen, f: S.side === 'food' ? 1 : 0 } });
      S.stolen = 0;
    } else if (e.k === 'die' && Math.random() < SH.dropChance) {
      const r = Math.random() < 0.25 ? 'uncommon' : 'common', R = RARITY[r], sp = ([a, b]) => a + Math.random() * (b - a);
      shamblerCall({ k: 'loot', d: { id: newId(), x: +S.x.toFixed(2), z: +S.z.toFixed(2), r, need: +sp(R.time).toFixed(2), total: Math.round(sp(R.total)) } });
    }
  }
  shamblerCall({ k: 'flinch', d: { i, dead: S.mode === 'dead', down: S.mode === 'down', heavy: !!heavy } });
}

// ---------- guard: blocking stops a swipe outright, but each one wears your guard down; at empty it breaks
// (the pipe knocked aside, a moment wide open), and it comes back while you're not blocking ----------
const GUARD = { perBlock: 34, refill: 30, restAfter: 0.8, broken: 1.3, raiseAt: 35 }   // (raised again with enough for at least one block);
function guardBreak() {
  me.guard = 0; me.block = false; me.guardT = GUARD.broken; me.atk = null;
  snd('block-hit', 'block', 1.3); A.fx('hit', 1); kick(0.12, 2.2); hitStop = Math.max(hitStop, 0.12);
  say('Your guard breaks!', 1.5);
}
function guardStep(dt) {
  me.guardT = Math.max(0, (me.guardT || 0) - dt); me.guardRest = Math.max(0, (me.guardRest || 0) - dt);
  // still holding the button: it comes back up once you can
  if (me.blockHeld && !me.block && me.alive && !me.held && !me.clutch && !me.atk && me.guardT <= 0 && me.guard >= GUARD.raiseAt) me.block = true;
  if (!me.block && me.guardRest <= 0) me.guard = Math.min(100, me.guard + GUARD.refill * dt);
  const show = me.alive && (me.block || me.guard < 100);
  $('guard').style.opacity = show ? '1' : '0';
  $('guard').style.setProperty('--g', (me.guard / 100).toFixed(3));
  $('guard').classList.toggle('low', me.guard < GUARD.raiseAt || me.guardT > 0);
}

// being held by a grabber: you can't move or swing; mash Space, or a friend hits it
function letGo(msg) {
  if (!me.clutch) return;
  const i = me.clutch.i; me.clutch = null; me.dodgeCd = 0.3;
  if (msg) say(msg, 1.5);
  return i;
}

// taking damage, and dying of something other than the Lullaby
const DEATHS = { forester: 'You left the road.', cold: 'The cold got into you, and stayed.', lullaby: 'It sang you to sleep.', shambler: 'Beaten down in the fog.', hunger: 'You starved.' };
function hurt(n, cause, shake) {
  if (!me.alive || me.held === 'wood') return;
  if (cause === 'shambler') n *= worn.take(me.worn);
  me.health -= n; me.hurtT = shake; me.sanity = Math.max(0, me.sanity - n * 0.1);   // getting hurt frays you
  if (me.health <= 0) { me.health = 0; die(cause); }
}
function die(cause) {
  if (!me.alive) return;                 // already dead: once is enough (one name on the plaque)
  me.alive = false; me.cause = cause; me.deadT = 0; me.atk = null; me.block = false;
  if (packUI.on) openPack(false);
  if (cause === 'forester') { const s = Math.sign(me.x - roadX(me.z)) || 1; for (let i = 0; i < 60 && W.stray(me.x, me.z) > 0; i++) me.x -= s; [me.x, me.z] = W.collide(me.x - s * 2, me.z, 0.5); }      // it has no use for your things: they're back at the line
  const hadIn = me.worn.hand;
  layDown(spill(me.pack, me.worn), 'pack');      // everything you had lies where you fell, for someone to go back for
  me.pack = newPack(); me.worn = { ...START }; me.onWear();
  const fullName = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}`;
  net.died(fullName);
  // what's left of you may get up again, in your coat. (She leaves nothing to get up, and nor does the Forester)
  if (me.z < -W.PASSAGE - 2 && me.y > -0.5 && !['lullaby', 'forester'].includes(cause)) { const d = { x: +me.x.toFixed(1), z: +me.z.toFixed(1), n: fullName, lk: myDress, wp: hadIn }; if (net.isHost()) buried(d); else net.event('fell', d); }
  $('epitaph').textContent = epitaph(life); life = newLife(); lifeFx = effect(life); keepLife(); try { localStorage.setItem('ly.dead', '1'); } catch { /* */ }
  const others = [...net.remotes.values()].some((r) => { const d = net.sample(r); return d && d.alive !== false; });
  wake.need = others ? DEATH.wait : DEATH.alone; wake.at = performance.now() + wake.need * 1000; wake.bell = 0; wake.rung = false; $('again').disabled = true;
  setTimeout(() => { $('deadTitle').textContent = DEATHS[cause] || 'You died.'; $('dead').classList.add('on'); document.exitPointerLock?.(); $('dead').querySelector('.card').insertBefore($('dress'), $('again')); dresser.show(true); $('deadName').textContent = fullName; }, cause === 'lullaby' ? 600 : cause === 'forester' ? 900 : 1400);
}

// ---------- being grabbed, dropped, eaten ----------
function grabbed() { me.held = 'lift'; me.heldT = 0; say('', 0.1); }
function dropped() { me.held = 'fall'; me.heldT = 0; me.health = Math.max(5, me.health - 40); say('It dropped you. Run.'); }
function eaten() {
  me.held = 'eaten'; me.heldT = 0;
  A.eaten(1, myVoice);
  die('lullaby');
}
function respawn() {
  try { localStorage.removeItem('ly.dead'); } catch { /* */ }
  // whoever comes next is hungry and shaken, and the town feeds and fits them out, for as long as it has anything
  const A0 = arrival(townFood, shopStock); if (A0.ate) net.food('eat', A0.ate);
  generation++; localStorage.setItem('ly.gen', generation);
  Object.assign(me, { x: W.spots.spawn.x, z: W.spots.spawn.z, y: W.floorAt(W.spots.spawn.x, W.spots.spawn.z, -3), yaw: 0, pitch: 0, health: A0.health, hunger: A0.hunger, sanity: A0.sanity, pack: newPack(), worn: { ...START }, tea: 0, bandaging: null, alive: true, held: null, cause: null, atk: null, block: false, guard: 100, guardT: 0, dodge: null, clutch: null, loot: null, wood: 0, woodY: 0 }); forest.done(); forest.root.traverse((c) => c.layers.set(0)); $('taken').style.opacity = 0;
  me.onWear(); if (A0.kit) stockOp(-DEATH.kit, 'kit');
  $('dead').classList.remove('on'); dresser.show(false);
  const cost = [A0.ate ? `${A0.ate} food` : '', A0.kit ? `${DEATH.kit} supplies` : ''].filter(Boolean).join(' and ');
  say(`${me.name} ${roman(generation)} wakes in the shelter. ${A0.ate === DEATH.meal && A0.kit ? `It cost the town ${cost}.` : cost ? `The town could only spare ${cost}.` : 'There was nothing in the stores for them.'}`, 5);
}
$('again').addEventListener('click', () => { if (performance.now() < wake.at) return; respawn(); canvas.requestPointerLock?.(); });
// ---------- waiting: the next one wakes at the next bell. Until then your friend is alone out there, and all you
// can do is ring it: everything within earshot that hasn't got eyes on them comes to the gate instead ----------
const wake = { at: 0, need: 0, bell: 0, rung: false };
const whereIs = (z) => (z > -0.5 ? 'safe in town' : z > -W.PASSAGE - 2 ? 'at the gate' : z > -104 ? 'on the near road' : z > -120 ? 'at the checkpoint' : z > -186 ? 'in the woods' : z > -232 ? 'by the farm' : z > -312 ? 'in the works' : z > -384 ? 'out in the marsh' : 'at the second town\'s gate');
function waiting() {
  if (me.alive || !$('dead').classList.contains('on')) return; const left = Math.max(0, wake.at - performance.now()) / 1000, b = $('again');
  if (left > 0) b.textContent = `The next bell: ${Math.floor(left / 60)}:${String(Math.ceil(left % 60) % 60).padStart(2, '0')}`; else if (b.disabled) { b.disabled = false; b.textContent = 'Wake as the next generation'; if (!A.play('alarm-bell', 0.5)) A.fx('slam', 0.5); }
  const out = [...net.remotes.values()].map((r) => ({ r, d: net.sample(r) })).filter((q) => q.d); $('friends').textContent = out.map(({ r, d }) => (d.alive === false ? `${r.name} is dead too.` : `${r.name} is ${whereIs(d.z)}${d.z < -W.PASSAGE - 2 ? ', alone' : ''}.`)).join(' ');
  const cool = Math.max(0, wake.bell - performance.now()) / 1000, t = $('toll'); t.classList.toggle('gone', raid.on || !out.some(({ d }) => d.alive !== false && d.z < -W.PASSAGE)); t.disabled = cool > 0; t.textContent = cool > 0 ? `Ring the bell (${Math.ceil(cool)})` : 'Ring the bell';
}
$('toll').addEventListener('click', () => { if (performance.now() < wake.bell || raid.on) return; wake.bell = performance.now() + DEATH.bellEvery * 1000; net.event('toll', {}); tolled(true); });
let tollSaid = false;
function tolled(mine) {
  const d = mine ? 0 : Math.hypot(me.x, me.z + 6), g = mine ? 0.8 : Math.max(0.06, 0.9 * (1 - d / 420)); if (!A.play('alarm-bell', g)) A.fx('slam', g * 0.8);
  if (net.isHost()) makeNoise(0, -W.PASSAGE - 2.5, DEATH.bellCarries, 'bell', false); if (!mine && me.alive && !tollSaid) { tollSaid = true; say('The bell. Someone\'s calling them off you.', 3.5); }
}
// ---------- the dead come back: some of those who fall on the road get up again, wearing what they wore, and start
// for home. The host decides; everyone sees it ----------
const graves = [], risen = new Map(); let rose = 0;
function buried(d) { if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return; if (rose && Math.random() > DEATH.rises) return; rose++; const [a, b] = DEATH.riseAfter; graves.push({ x: d.x, z: d.z, n: String(d.n || 'Somebody').slice(0, 40), lk: String(d.lk || '').slice(0, 60), wp: ITEMS[d.wp] && ITEMS[d.wp].slot === 'hand' ? d.wp : null, t: a + Math.random() * (b - a) }); }
function gravesStep(dt) {
  for (let k = graves.length - 1; k >= 0; k--) {
    const g = graves[k]; if ((g.t -= dt) > 0 || !nobodyNear(g.x, g.z, 9) || raid.on) continue;
    let i = -1; for (let q = ownFrom; q < SHS.length; q++) if (SHS[q].mode === 'gone') { i = q; break; } if (i < 0) for (let q = ownFrom; q < SHS.length; q++) if (SHS[q].mode === 'idle' && nobodyNear(SHS[q].x, SHS[q].z, 50)) { i = q; break; }
    graves.splice(k, 1); if (i < 0) continue;
    // it takes its weapon back out of the pack, if nobody has been there first
    const c = caches.find((q) => !q.taken && q.own?.look === 'pack' && q.items.includes(g.wp) && Math.hypot(q.x - g.x, q.z - g.z) < 3); if (c) { const rest = [...c.items]; rest.splice(rest.indexOf(g.wp), 1); shamblerCall({ k: 'cachel', d: { i: c.id, items: rest } }); } else g.wp = null;
    const [x, z] = W.collide(g.x, g.z, 0.5); Object.assign(SHS[i], createShambler(x, z, PACKS.length - RISEN + i - ownFrom), { grabber: false, raid: null, hp: 75, y: 0, deadT: 0, route: null, stuck: 0, bash: null, walkT: 20 }); shamblerCall({ k: 'risen', d: { i, n: g.n, lk: g.lk, wp: g.wp } });
  }
  for (const [i] of risen) { const S = SHS[i]; if (S.mode === 'dead' && S.deadT > 45 && nobodyNear(S.x, S.z, 20)) { S.mode = 'gone'; S.x = 0; S.z = -500; risen.delete(i); } else if (S.mode === 'idle' && (S.walkT = (S.walkT ?? 20) - dt) < 0) { S.walkT = 9; if (S.home.z < -26) { S.home = { x: roadX(S.home.z + 5), z: S.home.z + 5 }; S.wander = { ...S.home }; } } }      // it's going home
  // packs left lying out get picked over
  for (const c of caches) if (c.own?.look === 'pack' && !c.taken && c.items.length && !W.isSafe(c.x, c.z) && (c.pickT = (c.pickT || 0) + dt) > DEATH.pickEvery) { c.pickT = 0; if (nobodyNear(c.x, c.z, 14)) shamblerCall({ k: 'cachel', d: { i: c.id, items: picked(c.items) } }); }
}
function riseAs(d) {
  const i = d.i; if (!(i >= ownFrom && i < SHS.length)) return; const own = { ...decode(d.lk), weapon: ITEMS[d.wp] ? d.wp : null }; const old = shModels[i]; scene.remove(old.group); old.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  shModels[i] = dressWorker(createShamblerModel(scene, i + 1), 'own', i + 1, own); risen.set(i, { n: String(d.n || 'Somebody').slice(0, 40), lk: d.lk, wp: own.weapon, seen: false });
}
// close enough to know the coat
function knowThem() { if (!me.alive) return; for (const [i, R] of risen) { const v = shView[i]; if (R.seen || v.mode === 'dead' || v.mode === 'gone' || Math.hypot(v.x - me.x, v.z - me.z) > 11 || !W.canSee(me.x, me.z, v.x, v.z, 1.5, 1.6)) continue; R.seen = true; me.sanity = Math.max(0, me.sanity - 8); say(`That's ${R.n}'s coat.`, 3.5); } }

// ---------- input ----------
const keys = new Set();
let debug = false, stats = false;
// everything pressed comes through here, already turned into the game's own name for it (keys.js)
function press(k, e) {
  if (!k) return;
  if (k.startsWith('mouse')) { if (started && !packUI.on) mouseDown(+k[5]); return; }
  if (k === 'o') { stats = !stats; $('stats').classList.toggle('on', stats); return; }
  if (!started) return;
  if (k === 'tab' || k === 'i') { openPack(!packUI.on); return; }
  if (packUI.on) { if (k === 'escape') openPack(false); else if (k === 'r') packUI.turn(); else if (k === 'b') bandage(); else if ('wasd'.includes(k)) keys.add(k); return; }
  keys.add(k);
  if (k === 'c') me.crouch = !me.crouch;
  if (k === 'n') debug = !debug;
  if (k === 'l') { $('checks').classList.toggle('on'); if ($('checks').classList.contains('on')) document.exitPointerLock?.(); }
  if (k === 'f') use();
  if (k === 'g') throwStone();
  if (k === ' ') dodge();   // (jumps)
  if (k === 'r') startRepair();
  if (k === 't') take();
  if (k === 'b') bandage();
  if (k === 'z') swapWeapon();
  if (k === 'x' && me.alive) { me.light = !me.light; A.fx('block', 0.12); }
}
const keyLifted = (k) => { if (!k) return; if (k.startsWith('mouse')) mouseUp(+k[5]); else keys.delete(k); };
const typing = (e) => /INPUT|TEXTAREA/.test(e.target?.tagName || '') && e.target.type !== 'range' && e.target.type !== 'checkbox';
addEventListener('keydown', (e) => {
  if (rebinding || typing(e)) return; const t = tokenOf(e); if (started && (t === 'tab' || t === ' ' || t.startsWith('arrow')) || t === 'tab' && !$('binds').classList.contains('gone')) e.preventDefault();
  if (!e.repeat && $('binds').classList.contains('gone')) press(binds.canon(t), e);      // held keys repeat: act once
});
addEventListener('keyup', (e) => keyLifted(binds.canon(tokenOf(e))));
addEventListener('blur', () => keys.clear());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || me.held) return;
  me.yaw -= e.movementX * 0.0025 * sens; me.pitch = Math.max(-1.3, Math.min(1.3, me.pitch - e.movementY * 0.0025 * sens));
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (packUI.on) return;
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (e.button) e.preventDefault(); press(binds.canon('mouse' + e.button), e);
});
function mouseDown(button) {
  if (!me.alive || me.held) return;
  if (button === 2) {
    me.blockHeld = true;
    if (me.guardT > 0 || me.guard < GUARD.raiseAt) { say('Your arms won\'t come up yet.', 0.8); return; }
    me.block = true; return;
  }
  if (button === 0) { me.lmb = true; me.lmbAt = performance.now() / 1000; }
  if (me.guardT > 0) return;   // reeling from a broken guard
  if (button === 0 && me.atk && me.atk.phase === 'swing' && !me.block && !me.clutch) { me.atk.queued = true; return; }   // remembered: fires as soon as it can
  if (button === 0 && !me.atk && !me.block && !me.clutch) me.atk = { phase: 'charge', t: 0, chain: performance.now() / 1000 - lastSwingEnd < CHAIN_GAP };
}
addEventListener('mouseup', (e) => keyLifted(binds.canon('mouse' + e.button)));
function mouseUp(button) {
  if (button === 2) { me.block = false; me.blockHeld = false; }
  if (button === 0) me.lmb = false;
  if (button === 0 && me.atk && me.atk.phase === 'charge') release();
}

const haul = (n, food) => `${n} ${food ? 'food' : n === 1 ? 'supply' : 'supplies'}`;
// ---------- looting: hold F. You find things as you go: stay longer, get more, make more noise.
// Let go and you keep what you found; the cache remembers how far it's been searched.
const LOOT = { noiseFrom: 3, noiseTo: 12, every: 0.7 };   // m: the longer you dig, the further it carries
const hauled = (g) => Object.entries(g).map(([k, n]) => (k === 'food' || k === 'supplies' ? haul(n, k === 'food') : k === 'stones' ? `${n * 3} stones` : n > 1 ? `${n} ${ITEMS[k].name.replace(/^an? /, '')}s` : ITEMS[k].name)).join(', ').replace(/, ([^,]*)$/, ' and $1') || 'nothing new';
function lootStep(dt, moving) {
  const L = me.loot; if (!L) return;
  const c = L.c;
  const stop = (msg) => {
    me.loot = null; $('loot').style.opacity = '0'; if (msg) say(msg, 1.4);
    if (!c.taken && c.prog > 0 && L.left) { const rest = [...L.left, ...c.items.slice(c.got)]; leftIn(c, rest); net.event('cachel', { i: c.id, items: rest }); return; }
    if (!c.taken && c.prog > 0) net.event('cachep', { i: c.id, prog: +c.prog.toFixed(2), got: c.got });
  };
  if (c.taken) return stop('Someone got there first.');
  if (!keys.has('f')) return stop(c.got ? `You leave it, with ${hauled(L.got)}.` : null);
  if (moving || me.atk || me.clutch || me.held || !me.alive || me.hurtT > 0.2) return stop('Interrupted.');
  c.prog = Math.min(c.need, c.prog + dt * lifeFx.search * (wielding().pry && !c.known ? wielding().pry : 1)); L.noiseT -= dt;
  const f = c.prog / c.need;
  if (L.noiseT <= 0) { L.noiseT = LOOT.every; makeNoise(me.x, me.z, LOOT.noiseFrom + (LOOT.noiseTo - LOOT.noiseFrom) * f); snd('rummage', 'swing', 0.35 + 0.4 * f); }
  // what you've turned up so far: into the pack if there's room for its shape, else left on top for you to come back to
  const due = Math.round(c.total * f) - c.got;
  for (let k = 0; k < due; k++) {
    const it = c.items[c.got] || 'supplies'; c.got++;
    if (!canFit(me.pack, it)) { (L.left = L.left || []).push(it); say(`No room for ${ITEMS[it].name}. (Tab: your pack)`, 2); continue; }
    add(me.pack, it, it === 'stones' ? 3 : 1); L.got[it] = (L.got[it] || 0) + 1; if (packUI.on) packUI.refresh();
    if (ITEMS[it].slot) { snd('block-hit', 'block', 0.35); say(`You find ${ITEMS[it].name}. (Tab: your pack)`, 3); } else say(it === 'food' ? `Food: ${L.got.food}` : it === 'supplies' ? `Supplies: ${L.got.supplies}` : `You find ${ITEMS[it].name}.`, 1);
  }
  $('loot').style.opacity = '1';
  $('loot').style.setProperty('--p', f);
  if (c.prog >= c.need) {
    if (!c.known) learned(searched(life));
    const left = L.left || []; if (left.length) { leftIn(c, left); net.event('cachel', { i: c.id, items: left }); } else { emptied(c); net.event('cache', { i: c.id }); }
    stop(); if (left.length) say(`You leave ${left.length === 1 ? ITEMS[left[0]].name : `${left.length} things`}: no room. (Tab: your pack)`, 3); else if (c.total > 1 || !Object.keys(L.got).some((q) => ITEMS[q].slot)) say(`Cleared it: ${hauled(L.got)}.`, 2);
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
const passageOccupied = () => shView.some((v) => v.mode !== 'dead' && v.mode !== 'gone' && W.inPassage(v.x, v.z)) || (monsterView.on !== 0 && W.inPassage(monsterView.x, monsterView.z));   // her too
// F at a winch or at the door: returns true if it did something
function useGatehouse() {
  const near = (p, r) => Math.hypot(me.x - p.x, me.z - p.z) < r;
  const which = ['inside', 'outside', 'townIn', 'townOut'].find((n) => near(W.winches[n], 1.35));
  if (!which) return false;
  if (me.clutch || me.atk) return true;
  if (W.broken[which === 'inside' || which === 'outside' ? 'outer' : 'inner']) { say('Smashed. It\'ll be mended once they\'re gone.', 2); return true; }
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
    if (gate.state === 'open') {          // left open (by someone out there): this winch takes it down first
      me.crank = { t: 0, need: GATE.lower, noiseT: 0, dir: 'down', winch: which };
      say('The outer gate\'s open. Winding it shut from here first...', 1.8);
      return true;
    }
    if (gate.state !== 'shut') { say('The outer gate is moving. Wait for it.', 1.5); return true; }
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
  // in a raid, someone below pulls it shut a few seconds after it's opened (once nobody's on the top steps)
  if (net.isHost() && raid.on && hatch.open && (hatch.openT += rawDt) > 3 && !someoneUnder(inHatchway) && !shView.some((v) => v.mode !== 'dead' && v.mode !== 'gone' && inHatchway(v.x, v.z))) { net.event('hatch', { open: false }); setHatch(false); say('Someone below hauls the hatch shut.', 1.5); }
  hatch.k += ((hatch.open ? 1 : 0) - hatch.k) * Math.min(1, rawDt * (hatch.open ? 3 : 5));
  W.setHatch(hatch.k);
  if (raid.bells > 0 && (raid.bellT -= rawDt) <= 0) { raid.bells--; raid.bellT = 6; if (!A.play('alarm-bell', 1)) A.fx('slam', 1); }
}

// ---------- the shelter's hatch: two heavy leaves over the stairs, opened and shut from above or below ----------
const hatch = { open: false, k: 0 };
const inHatchway = (x, z) => x > 11.4 && x < 13.6 && z > 1.6 && z < 4.3;   // where it'd come down on you
function setHatch(open) {
  if (hatch.open === open) return;
  hatch.open = open; hatch.openT = 0;
  if (!A.play('trapdoor', 1, { x: W.hatch.inside.x, y: 0.5, z: W.hatch.inside.z })) A.fx('slam', near(W.hatch.inside, 20) * 0.6);
}
function useHatch() {
  const top = me.y > -0.3 && Math.hypot(me.x - W.hatch.top.x, me.z - W.hatch.top.z) < 1.5;
  const below = me.y < -1 && Math.hypot(me.x - W.hatch.below.x, me.z - W.hatch.below.z) < 1.3;
  if (!top && !below) return false;
  if (me.clutch || me.atk) return true;
  if (below && !hatch.open && raid.on) {      // in a raid it only opens from above: from below you can shut it, and that's all
    say('You can\'t bring yourself to open it. Not while the bell\'s still ringing.', 3); return true; }
  if (hatch.open && someoneUnder(inHatchway)) { say('Someone\'s in the way.', 1.2); return true; }
  net.event('hatch', { open: !hatch.open }); setHatch(!hatch.open);
  say(hatch.open ? 'You heave the hatch open.' : 'You pull the hatch shut.', 1.2);
  return true;
}

// ---------- raids: the shamblers come for the town. They beat the gates down, then rob the food store and the
// shop; the only safe place is the shelter with its hatch shut. Started from the Esc menu for now (a test). ----------
const RAID = { eerieAt: 100, smash: 1.8, len: 300, outer: 120, inner: 80, steals: 3, stealEvery: 2.5, back: 8, respawn: 60, forceAfter: 60 };
const raid = { eerie: null, smashT: 0, on: false, t: 0, hp: { outer: 120, inner: 80 }, rebuild: { outer: 0, inner: 0 }, told: {}, bells: 0, bellT: 0, endT: 0 };
let shopStock = 20;
const GOALS = { outer: { x: 0, z: -W.PASSAGE - 0.75 }, inner: { x: 0, z: -0.85 }, food: { x: 0, z: 9.1 }, shop: { x: -11, z: 9.9 }, out: { x: roadX(-45), z: -45 } };
const GATES_AT = { outer: { x: 0, z: -W.PASSAGE - 0.75, gz: -W.PASSAGE }, inner: { x: 0, z: -0.85, gz: -0.1 } };
const GOALS_OUT = { inner: { x: 0, z: 0.75 }, outer: { x: 0, z: -W.PASSAGE + 0.75 } };   // the inside face of each gate
const RAID_B = { x0: -30, x1: 30, z0: W.near.z0, z1: W.town.z1 - 1 };
function raidGoal(S) {
  if (S.raid === 'leave') {                // on the way out: through the gates, from the inside
    if (S.z > -0.1 && W.innerShut()) return GOALS_OUT.inner;
    if (S.z > -W.PASSAGE && W.gateShut()) return GOALS_OUT.outer;
    return GOALS.out;
  }
  if (S.z < -W.PASSAGE + 0.2 && W.gateShut()) return GOALS.outer;
  if (S.z < 0.3 && W.innerShut()) return GOALS.inner;
  return S.side === 'food' ? GOALS.food : GOALS.shop;
}
// up top, down in the shelter, or on its stairs: they can't see or reach through the ground
const levelOf = (x, z, y) => W.onStairs(x, z) ? 'stairs' : (y || 0) < -1.2 ? 'below' : 'above';
function raidView(S, players, noises) {
  const sl = levelOf(S.x, S.z, S.y), shut = W.hatchShut(), mouth = W.hatch.inside;
  const under = (l, y) => l === 'below' || (l === 'stairs' && (y || 0) < -0.5);
  const sUnder = under(sl, S.y), moved = new Map();
  const view = players.map((p) => {
    const pl = levelOf(p.x, p.z, p.y);
    if (under(pl, p.y) === sUnder) return p;                                    // the same level
    if (!shut && (sl === 'stairs' || pl === 'stairs')) return p;                // on the open stairs: in plain view
    if (shut) { moved.set(p.id, null); return { ...p, alive: false }; }        // the hatch is shut: you're not there
    // the hatch is open: from up top they only notice you down there when they're near the stairs
    if (!sUnder && Math.hypot(S.x - mouth.x, S.z - mouth.z) > 9) { moved.set(p.id, null); return { ...p, alive: false }; }
    moved.set(p.id, mouth); return { ...p, x: mouth.x, z: mouth.z };
  });
  const heard = noises.flatMap((n) => n.by === 'gate' ? [] : !moved.has(n.by) ? [n] : moved.get(n.by) ? [{ ...n, x: mouth.x, z: mouth.z }] : []);
  return [view, heard];
}
function revive(S, i, x, z) {
  Object.assign(S, createShambler(x, z, S.pack), { grabber: S.grabber, raid: raid.on && !home(S) ? 'go' : null, side: S.side, stolen: 0, y: 0, deadT: 0, route: null, stuck: 0, bash: null, stealT: undefined, circle: 0, flank: 0 });
  shModels[i].whole(); shamblerCall({ k: 'rise', d: { i } });
}
const nobodyNear = (x, z, r) => { const by = (q, on) => on && Math.hypot(q.x - x, q.z - z) < r; return !by(me, me.alive) && ![...net.remotes.values()].some((q) => { const d = net.sample(q); return d && by(d, d.alive !== false); }); };      // (the dead don't count)
const raidSpawn = () => { const z = -40 - Math.random() * 10; return { x: roadX(z) + (Math.random() - 0.5) * 12, z }; };
function toggleRaid() {
  if (!net.isHost()) { net.event('raidreq', {}); say('Asking the host...', 1.5); return; }
  if (!enabled.shambler) { say('Shamblers are off. Tick them in this menu first.', 3); return; }
  if (!raid.on) {
    raid.t = 0;
    SHS.forEach((S, i) => {
      if (home(S)) return;                 // they don't leave their post
      if (S.mode === 'dead') { const p = raidSpawn(); revive(S, i, p.x, p.z); }
      S.raid = 'go'; S.side = i % 2 ? 'food' : 'shop'; S.stolen = 0;
    });
  } else SHS.forEach((S) => { if (S.raid) S.raid = 'leave'; });
  shamblerCall({ k: 'raid', d: { on: raid.on ? 0 : 1 } });
}
function raidNews(on) {
  raid.on = on; raid.endT = 0; troubled(rawTown());
  $('raid').textContent = on ? 'End the raid' : 'Start a test raid';
  if (on) { raid.told = {}; raid.bells = 3; raid.bellT = 0; say('RAID! They\'re coming for the gates. A few of the town are standing by the gate. Fight with them, or get down the hatch and shut it.', 7); }
  else say('The raid is over. They\'re drifting back out.', 4);
}
// the host: what each raider does at its goal (beats on the gate, robs the store), the raid's clock, mending
// the town keeps its head down, and its fighters out, for as long as anything's still inside the walls: not just while
// the bell's ringing. (Everyone's own game works this out from what it can see.)
const rawTown = () => raid.on || shView.some((v) => v.mode !== 'dead' && v.mode !== 'gone' && v.z > -0.6) || monsterView.on !== 0 && !!monsterView.on && monsterView.z > -0.6;
let trouble = false; const troubled = (on) => { if (on !== trouble) { trouble = on; W.setRaid(on); } };
function raidStep(dt) {
  // it's over at the time limit, or once every one of them has robbed the place and gone (the dead come back, so
  // killing them doesn't end it)
  if (raid.on) { raid.t += dt; if (raid.t >= RAID.len || raid.t > 20 && !SHS.some((S) => S.raid === 'go')) toggleRaid(); }
  SHS.forEach((S, i) => {
    if (!S.raid) return;
    if (S.raid === 'go' && S.mode === 'chase') {
      // after someone on the other side of a shut gate (they can see you down the passage): they beat on it
      for (const [g, G] of [['outer', GATES_AT.outer], ['inner', GATES_AT.inner]]) {
        if (!(g === 'outer' ? W.gateShut() : W.innerShut())) continue;
        const tz = S.target ? S.target.z : -99;
        if (Math.hypot(S.x - G.x, S.z - G.z) < 1.9 && tz > G.gz) { S.bash = g; S.face = 0; S.mode = 'windup'; S.t = 0; return; }
      }
    }
    if (S.mode !== 'idle') return;
    if (S.raid === 'leave') {
      if (S.z < -20) { S.raid = null; S.y = 0; return; }
      // shut in (someone put a gate back): they batter their way out
      const g = raidGoal(S), which = g === GOALS_OUT.inner ? 'inner' : g === GOALS_OUT.outer ? 'outer' : null;
      if (which && Math.hypot(S.x - g.x, S.z - g.z) < 1.9) { S.bash = which; S.face = Math.PI; S.mode = 'windup'; S.t = 0; }
      return;
    }
    const g = raidGoal(S), d = Math.hypot(S.x - g.x, S.z - g.z);
    if (g === GOALS.outer || g === GOALS.inner) {
      if (d < 1.9) { S.bash = g === GOALS.outer ? 'outer' : 'inner'; S.face = 0; S.mode = 'windup'; S.t = 0; }
    } else if (d < 1.5) {
      S.stealT = (S.stealT ?? RAID.stealEvery) - dt;
      if (S.stealT > 0) return;
      S.stealT = RAID.stealEvery;
      const what = S.side;
      if (what === 'food' && townFood > 0) { net.food('eat', 1); S.stolen++; }
      else if (what === 'shop' && shopStock > 0) { shopStock--; S.stolen++; shamblerCall({ k: 'stock', d: { n: shopStock } }); }
      else S.stolen = Math.max(S.stolen, RAID.steals);   // nothing left: off they go
      shamblerCall({ k: 'steal', d: { i, what } });
      if (S.stolen >= RAID.steals) S.raid = 'leave';
    }
  });
  // after the raid: any still hanging about in town after a minute just drop (they come back later, outside)
  if (!raid.on && SHS.some((S) => S.raid)) {
    raid.endT += dt;
    const left = SHS.filter((S) => S.raid && S.mode !== 'dead');
    if (raid.endT > RAID.forceAfter) left.forEach((S) => { if (S.z > -W.PASSAGE - 1) { S.mode = 'dead'; S.raid = null; S.deadT = 0; } else S.raid = null; });
  }
}
// the eerie: late in a raid the Lullaby comes for the town. She smashes whatever gate still stands and hunts the
// yard, so a raid can be stalled but never held off. The shelter (hatch shut or not: she won't go down) is safe.
// Returns true when it has moved her itself this step (standing at a gate, smashing it).
function eerieStep(dt, players, noises, wopts) {
  if (raid.on && !raid.eerie && raid.t >= RAID.eerieAt) { raid.eerie = 'coming'; shamblerCall({ k: 'eerie', d: { s: 'come' } }); }
  if (!raid.on && raid.eerie && raid.eerie !== 'leave') raid.eerie = 'leave';
  if (!raid.eerie) return false;
  if (raid.eerie === 'leave' && L.z < -20) { raid.eerie = null; return false; }
  const busy = L.mode === 'lock' || L.mode === 'wail' || L.mode === 'grab';
  const shut = W.gateShut() ? 'outer' : W.innerShut() ? 'inner' : null;
  if (raid.eerie !== 'leave' && shut && !busy) {
    const G = GATES_AT[shut];
    if (Math.hypot(L.x - G.x, L.z - G.z) < 1.8) {          // at the gate: she stands, screams, and it gives
      L.speed = 0; L.face = 0; L.mode = 'drift';
      if ((raid.smashT += dt) >= RAID.smash) {
        raid.smashT = 0; raid.hp[shut] = 0;
        shamblerCall({ k: 'eerie', d: { s: 'smash', x: +L.x.toFixed(2), z: +L.z.toFixed(2) } }); shamblerCall({ k: 'gbreak', d: { g: shut } });
        shamblerCall({ k: 'ghp', d: { hp: raid.hp, rb: raid.rebuild } });
      }
      monsterView = { x: L.x, z: L.z, face: L.face, mode: 'listen', victim: null, speed: 0, on: 1 };
      return true;
    }
    raid.smashT = 0;
    if (L.mode !== 'hunt' || !L.target || Math.hypot(L.target.x - G.x, L.target.z - G.z) > 0.5) { L.mode = 'hunt'; L.t = 0; L.target = { x: G.x, z: G.z }; }
  } else if (!busy && raid.eerie === 'leave' && L.z > -18 && L.mode !== 'hunt') { L.mode = 'hunt'; L.t = 0; L.target = { x: roadX(-40), z: -40 }; }
  else if (!busy && raid.eerie !== 'leave' && L.z > -W.PASSAGE && L.mode === 'drift') {   // in town: she prowls the yard
    if (!L.wander || L.wander.z < 1) L.wander = { x: -13 + Math.random() * 20, z: 2 + Math.random() * 17 };
  }
  // down in the shelter (or on its stairs) you're out of her reach; once the raid's over, so is the whole town
  const hidden = (p) => (p.y || 0) < -0.4 || W.onStairs(p.x, p.z) || raid.eerie === 'leave' && W.isSafe(p.x, p.z);
  const ids = new Set(players.filter(hidden).map((p) => p.id));
  const pl = players.map((p) => ids.has(p.id) ? { ...p, alive: false } : p), ns = noises.filter((n) => !ids.has(n.by));
  const o = { ...wopts, isSafe: () => false, bounds: RAID_B, noGiveUp: true };
  for (const e of stepLullaby(L, dt, pl, ns, o)) monsterCall(e);
  return true;
}
function bashGate(g, S) {
  if (!(g === 'outer' ? W.gateShut() : W.innerShut())) return;   // someone opened it: nothing to hit
  raid.hp[g] -= 1;
  const at = g === 'outer' ? gateOutside() : { x: 0, z: -0.3 };
  shamblerCall({ k: 'bash', d: { g, x: +S.x.toFixed(2), z: +S.z.toFixed(2) } });
  shamblerCall({ k: 'ghp', d: { hp: raid.hp, rb: raid.rebuild } });
  makeNoise(at.x, at.z, 20, 'gate');
  if (raid.hp[g] <= 0) shamblerCall({ k: 'gbreak', d: { g } });
}

// ---------- mending the gates: hold R by a gate. Each supply (yours, else the town's) shores up a standing gate,
// even while they're beating on the other side; a smashed one takes several to rebuild. Hammering is noisy. ----------
const REPAIR = { per: 15, rebuild: 4, rebuiltHp: 30, hold: 1.0, noise: 12 };
// ---------- town upgrades, bought at the town hall with the backroom's supplies ----------
const UPG = {
  gates:    { lv: [{ outer: 120, inner: 80 }, { outer: 180, inner: 120 }, { outer: 260, inner: 170 }], cost: [0, 15, 30], name: 'gates' },
  backroom: { lv: [24, 48, 72], cost: [0, 10, 20], name: 'backroom' },
  stash:    { lv: [10, 20, 30], cost: [0, 8, 16], name: 'shelter stash' },
};
const town = { lvl: { gates: 0, backroom: 0, stash: 0 } };
const gateMax = (g) => UPG.gates.lv[town.lvl.gates][g];
const backroomCap = () => UPG.backroom.lv[town.lvl.backroom];
const stashCap = () => UPG.stash.lv[town.lvl.stash];
function upgrade(k) {
  const L = town.lvl[k], U = UPG[k];
  if (L >= U.lv.length - 1) return say(`The ${U.name} can't be built up any further.`, 2);
  const cost = U.cost[L + 1];
  if (shopStock < cost) return say(`Building up the ${U.name}: ${cost} of the town's supplies (the backroom has ${shopStock}).`, 2.5);
  if (net.isHost()) applyUpgrade(k); else net.event('upgrade', { k });
}
function applyUpgrade(k) {        // the host
  const L = town.lvl[k], U = UPG[k]; if (L >= U.lv.length - 1) return;
  const cost = U.cost[L + 1]; if (shopStock < cost) return;
  shopStock -= cost; shamblerCall({ k: 'stock', d: { n: shopStock } });
  if (k === 'gates') for (const g of ['outer', 'inner']) if (!W.broken[g]) raid.hp[g] += U.lv[L + 1][g] - U.lv[L][g];   // reinforced on the spot
  shamblerCall({ k: 'upg', d: { lvl: { ...town.lvl, [k]: L + 1 }, k } });
  shamblerCall({ k: 'ghp', d: { hp: raid.hp, rb: raid.rebuild } });
}
const upgNote = (k) => { const L = town.lvl[k], U = UPG[k], now = k === 'gates' ? `outer ${U.lv[L].outer}, town ${U.lv[L].inner}` : `holds ${U.lv[L]}`;
  return L >= U.lv.length - 1 ? `${now} (fully built)` : `${now}; next: ${k === 'gates' ? `outer ${U.lv[L + 1].outer}, town ${U.lv[L + 1].inner}` : `holds ${U.lv[L + 1]}`}, for ${U.cost[L + 1]} supplies`; };
const GATE_Z = { outer: -W.PASSAGE, inner: -0.1 };
const nearGate = () => ['outer', 'inner'].find((g) => Math.abs(me.x) < 1.6 && Math.abs(me.z - GATE_Z[g]) < 1.7 && me.y > -0.5);
function repairGate(g, own) {     // the host
  if (!own) { if (shopStock <= 0) return; shopStock--; shamblerCall({ k: 'stock', d: { n: shopStock } }); }
  if (W.broken[g]) {
    raid.rebuild[g]++;
    if (raid.rebuild[g] >= REPAIR.rebuild) { raid.rebuild[g] = 0; raid.hp[g] = REPAIR.rebuiltHp; shamblerCall({ k: 'mend', d: { g } }); }
  } else raid.hp[g] = Math.min(gateMax(g), raid.hp[g] + REPAIR.per);
  shamblerCall({ k: 'ghp', d: { hp: raid.hp, rb: raid.rebuild } });
}
const gateNote = (g) => W.broken[g] ? `rebuilding: ${raid.rebuild[g]} of ${REPAIR.rebuild} supplies` : `${Math.max(0, raid.hp[g]) | 0} / ${gateMax(g)}`;
function startRepair() {
  const g = nearGate(); if (!g || !me.alive || me.held || me.clutch || me.atk) return;
  if (!W.broken[g] && raid.hp[g] >= gateMax(g)) { say(`The ${g === 'outer' ? 'outer' : 'town'} gate is sound (${gateNote(g)}).`, 1.5); return; }
  if (me.supplies <= 0 && shopStock <= 0) { say('Nothing to mend it with: no supplies, yours or the town\'s.', 2); return; }
  me.repair = { g, t: 0 };
  say(`Mending the ${g === 'outer' ? 'outer' : 'town'} gate (${gateNote(g)})...`, 1.5);
}
function repairStep(dt, moving) {
  const R = me.repair; if (!R) return;
  const stop = (msg) => { me.repair = null; $('loot').style.opacity = '0'; if (msg) say(msg, 1.5); };
  if (!keys.has('r')) return stop();
  if (moving || me.atk || me.clutch || me.held || !me.alive || me.hurtT > 0.2) return stop('Interrupted.');
  R.t += dt;
  $('loot').style.opacity = '1'; $('loot').style.setProperty('--p', Math.min(1, R.t / REPAIR.hold));
  if (R.t < REPAIR.hold) return;
  R.t = 0;
  const own = me.supplies > 0;
  if (!own && shopStock <= 0) return stop('Out of supplies.');
  if (own) me.supplies--;
  snd('block-hit', 'block', 0.7); makeNoise(me.x, me.z, REPAIR.noise);   // hammering: they'll hear it
  if (net.isHost()) repairGate(R.g, own); else net.event('repair', { g: R.g, own });
  setTimeout(() => say(`${own ? 'One of your supplies' : 'One of the town\'s supplies'} into the ${R.g === 'outer' ? 'outer' : 'town'} gate (${gateNote(R.g)}).`, 1.5), 150);
  if (!W.broken[R.g] && raid.hp[R.g] + REPAIR.per >= gateMax(R.g)) stop();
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
  me.atk = { phase: 'swing', t: 0, heavy, done: false, kind, from: { ...wpn } }; me.swings = (me.swings || 0) + 1; me.swingKind = heavy ? 'heavy' : kind;   // (so the others see it)
  snd('swing', heavy ? 'heavy' : 'swing', heavy ? 1 : 0.7);
  kick(kind === 'over' ? -0.03 : heavy ? -0.03 : -0.015, kind === 'over' ? 0 : kind === 'l2r' ? -0.5 : 0.5);   // the body turns into the swing
}
function strike() {
  const a = me.atk, w = a.heavy ? ATK.heavy : ATK.light, wp = wielding(), far = ATK.reach * wp.reach;
  makeNoise(me.x, me.z, w.noise * wp.noise);                       // swinging is never quiet
  // the nearest solid thing the swing would meet (a wall, the gate, a rock, a tree)
  const fy = Math.atan2(-Math.sin(me.yaw), -Math.cos(me.yaw));
  let wallD = Infinity;
  for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) for (let d = 0.45; d <= far; d += 0.15) {
    const px = me.x + Math.sin(fy + da) * d, pz = me.z + Math.cos(fy + da) * d;
    if (d < wallD && W.boxes.some((b) => b.h >= me.y + 0.9 && (b.y0 || 0) <= me.y + 1.2 && px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1)) { wallD = d; break; }
  }
  let best = -1, bd = Infinity, bAng = 0;
  shView.forEach((v, i) => {
    if (!enabled.shambler || v.mode === 'dead' || Math.abs((v.y || 0) - me.y) > 1.2) return;
    const d = Math.hypot(v.x - me.x, v.z - me.z); if (d > far + SH.radius) return;
    let ang = Math.atan2(v.x - me.x, v.z - me.z) - fy; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    if (Math.abs(ang) >= ATK.arc || d >= bd) return;
    // never through something solid: a gate or a wall between you stops the blow
    if (!W.canSee(me.x, me.z, v.x, v.z, 1.2, 1.2) || d - SH.radius > wallD) return;
    bd = d; best = i; bAng = Math.abs(ang);
  });
  if (best < 0 && wallD < far) {                   // it meets something solid: it rings, it bounces back, it jars your arms
    a.result = 'wall'; a.len = w.len + (a.heavy ? 0.25 : 0.15);
    snd('block-hit', 'block', a.heavy ? 1 : 0.8); A.fx('hit', 0.5);
    makeNoise(me.x, me.z, NOISE.melee * 0.7 * wp.noise);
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
  // a knife in the back of one that hasn't noticed you
  const sly = wp.back && !glance && (v.mode === 'idle' || v.mode === 'down') && view(v.face, me.x - v.x, me.z - v.z) < 0.45;
  const how = { zone: head || sly ? 'head' : 'body', glance, quiet: !!sly };
  snd(head || a.heavy ? 'hit-heavy' : 'hit-pipe', 'hit', glance ? 0.5 : 1);
  makeNoise(me.x, me.z, NOISE.melee * wp.noise * (sly ? 0.4 : 1));
  hitStop = glance ? 0.04 : head ? (a.heavy ? 0.15 : 0.1) : a.heavy ? 0.12 : 0.06;   // the world freezes for a beat as it connects
  kick((a.heavy ? 0.06 : 0.035) * (glance ? 0.5 : 1), (a.heavy ? 1 : 0.6) * (glance ? 0.5 : 1));
  if (!glance) blood(v.x, v.z, head || a.heavy);
  const dmg = (!a.heavy && a.kind === 'over' ? ATK.overhead : w.dmg) * wp.dmg * (sly ? wp.back : 1);   // the chain's last blow lands harder
  if (net.isHost()) applyHit(best, dmg, a.heavy, net.id, me.x, me.z, how);
  else net.event('hit', { i: best, dmg, heavy: a.heavy, px: +me.x.toFixed(2), pz: +me.z.toFixed(2), how });
  v.hitT = 0.25; v.hitHeavy = a.heavy;
}

// ---------- weight: hit-stop, camera kicks, blood ----------
let wailT = 0, wailG = 0, hitStop = 0, lean = 0, insane = 0, insaneShown = -1, phantomT = 6;
const camKick = { pitch: 0, roll: 0, yaw: 0 };
function kick(pitch, roll) { camKick.pitch += pitch; camKick.roll += (Math.random() < 0.5 ? -1 : 1) * roll * 0.04; }
const gore = [];
const goreMat = mat({ color: 0x5a100a });
function blood(x, z, heavy) {
  for (let i = 0; i < (heavy ? 12 : 6); i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), goreMat);
    m.position.set(x + (Math.random() - 0.5) * 0.3, 1.3 + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.3); scene.add(m);
    const a = Math.random() * 6.28, sp = 1 + Math.random() * (heavy ? 3 : 1.8);
    gore.push({ m, vx: Math.cos(a) * sp, vy: 1 + Math.random() * 2.5, vz: Math.sin(a) * sp, life: 1.2 });
  }
}

// ---------- Space: a jump (or, held by one of them, struggling free) ----------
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
  // a jump: up about half a metre (over the lowest rocks), and you land with a thud others can hear
  if (!me.alive || me.held || me.jh > 0 || me.crouch || me.block) return;
  me.jv = 3.2; me.jh = 0.001;
}
function jumpStep(dt) {
  if (!(me.jh > 0)) return;
  me.jh += me.jv * dt; me.jv -= 10 * dt;
  if (me.jh <= 0) { me.jh = 0; me.jv = 0; makeNoise(me.x, me.z, NOISE.walk * 1.3); A.step(0.9); kick(0.02, 0); }
}

function throwStone() {
  if (!me.alive || me.held) return;
  if (me.stones <= 0) { say('No stones left.'); return; }
  me.stones--;
  const x = me.x - Math.sin(me.yaw) * 11, z = me.z - Math.cos(me.yaw) * 11;
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), mat({ color: 0x8a8a80 }));
  s.position.set(me.x, 1.5, me.z); scene.add(s);
  flying.push({ s, x0: me.x, z0: me.z, x, z, t: 0 });
}
const flying = [];

function use() {
  if (!me.alive || me.held) return;
  const near = (p, r = 2.6) => Math.hypot(me.x - p.x, me.z - p.z) < r;
  if (useGatehouse()) return;
  if (useHatch()) return;
  const c = nearestCache();
  if (c) {
    me.loot = { c, noiseT: 0.3, got: {} };
    if (!c.prog && !c.st) say(`A${c.rarity === 'uncommon' ? 'n' : ''} ${RARITY[c.rarity].name} cache.`, 1.5);
    return;
  }
  if (near(W.spots.food, 3)) {
    if (me.food > 0) { net.food('donate', me.food); say(`You add ${me.food} food to the store.`); me.food = 0; }
    else if (townFood >= 2 && me.hunger < 90) { net.food('eat', 2); me.hunger = Math.min(100, me.hunger + 40); say('You eat from the store.'); }
    else say(townFood < 2 ? 'The store is empty.' : 'You are not hungry.');
    return;
  }
  // the town hall: F at a table builds that up (or tells you what it'd take)
  for (const [k, spot] of [['gates', W.spots.upGates], ['backroom', W.spots.upBackroom], ['stash', W.spots.upStash]]) {
    if (me.y > -0.5 && near(spot, 1.3)) {
      if (town.lvl[k] >= UPG[k].lv.length - 1) say(`The ${UPG[k].name}: ${upgNote(k)}.`, 3); else upgrade(k);
      return;
    }
  }
  // the shop: buy what's on the shelf (paid from the town's stock); the backroom is where supplies go in and come out
  if (me.y > -0.5 && near(W.spots.buyStones, 1.2)) {
    if (shopStock >= 2) stockOp(-2, 'stones'); else say('Not enough in the backroom: stones take 2 supplies.', 2);
    return;
  }
  if (me.y > -0.5 && near(W.spots.buyBandage, 1.2)) {
    if (!canFit(me.pack, 'bandage')) say('No room in your pack.', 1.5); else if (shopStock >= 1) stockOp(-1, 'bandage'); else say('The backroom is empty.', 2);
    return;
  }
  if (me.y > -0.5 && near(W.spots.buyPack, 1.2)) {
    const k = nextPack(); if (!k) say('There\'s nothing bigger than what you\'re wearing.', 2); else if (shopStock >= PACK_COST[k]) stockOp(-PACK_COST[k], k); else say(`${cap(ITEMS[k].name)} costs ${PACK_COST[k]} supplies: the backroom has ${shopStock}${backroomCap() < PACK_COST[k] ? `, and only holds ${backroomCap()} until it's built bigger` : ''}.`, 3.5);
    return;
  }
  if (me.y > -0.5 && near(W.spots.shop, 2)) {
    const room = backroomCap() - shopStock;
    if (me.supplies > 0 && room <= 0) say(`The backroom's full (${backroomCap()}). The town hall can build it bigger.`, 2.5);
    else if (me.supplies > 0) { const n = Math.min(me.supplies, room); me.supplies -= n; stockOp(n); say(`You stack ${haul(n, false)} in the backroom${me.supplies ? ` (it's full: you keep ${me.supplies})` : ''}.`, 2); }
    else say(`The backroom: ${shopStock} of ${backroomCap()} supplies. T takes one.`, 2);
    return;
  }
  if (me.y < -1 && near(W.spots.stash, 1.8)) {
    if (me.food + me.supplies === 0) { say(`The stash: ${stash.food} food, ${stash.supplies} supplies (room for ${stashCap()}). T takes one out.`, 2.5); return; }
    let room = stashCap() - stash.food - stash.supplies;
    if (room <= 0) { say(`The stash is full (${stashCap()}). The town hall can build it bigger.`, 2.5); return; }
    const f = Math.min(me.food, room); room -= f; const sp = Math.min(me.supplies, room); me.food -= f; me.supplies -= sp;
    stashOp('food', f); stashOp('supplies', sp);
    say(`You hide ${[f && haul(f, true), sp && haul(sp, false)].filter(Boolean).join(' and ')} in the stash.`, 2);
    return;
  }
  if (near(W.spots.plaque, 2.6)) { say(plaque.length ? 'Fallen: ' + plaque.slice(-6).map((p) => p.name).join(', ') : 'The plaque is blank. For now.', 5); }
}

// ---------- the town's stores and the shelter's stash. The host keeps the shop's stock and the stash (the food
// store is kept by the server). T takes one from where you are into your pack; F (above) puts things in. ----------
const stash = { food: 0, supplies: 0 };
function stockOp(n, buy) {                 // n > 0 adds to the shop's stock, n < 0 takes (for a purchase or to carry)
  if (net.isHost()) applyStock(net.id, n, buy); else net.event('stockop', { n, buy });
}
function applyStock(who, n, buy) {         // the host
  if (n < 0 && shopStock < -n) return;
  shopStock += n; shamblerCall({ k: 'stock', d: { n: shopStock } });
  if (n < 0) shamblerCall({ k: 'given', d: { id: who, what: buy || 'supplies', n: -n } });
}
function stashOp(what, n) { if (!n) return; if (net.isHost()) applyStash(net.id, what, n); else net.event('stashop', { what, n }); }
function applyStash(who, what, n) {        // the host
  if (n < 0 && stash[what] < -n) return;
  stash[what] += n; shamblerCall({ k: 'stash', d: { ...stash } });
  if (n < 0) shamblerCall({ k: 'given', d: { id: who, what, n: -n } });
}
// packs at the shop: the next size up from yours, handed over for the old one
const PACK_COST = { ruck: 14, frame: 30 }, nextPack = () => ({ satchel: 'ruck', ruck: 'frame' })[me.worn.back] || null, cap = (q) => q[0].toUpperCase() + q.slice(1);
function given(d) {
  if (PACK_COST[d.what]) { if (me.alive && changeBack(me.pack, d.what)) { me.worn.back = d.what; me.onWear(); snd('rummage', 'swing', 0.4); say(`${cap(ITEMS[d.what].name)}: ${ITEMS[d.what].note}`, 3.5); } return; }
  if (d.what === 'bandage') { me.bandages++; say(`A bandage for your pack (${me.bandages}). B to use it.`, 2); }
  else if (d.what === 'kit') { me.stones += 3; add(me.pack, 'bandage'); }
  else if (d.what === 'stones') { me.stones += 3; say('Three stones, for two of the town\'s supplies.'); }
  else { me[d.what] += d.n; say(`You take ${haul(d.n, d.what === 'food')}.`, 1.2); }
}
// bandages: carried (up to 3) and put on with B, anywhere. It takes a couple of seconds standing still.
const BANDAGE = { max: 3, time: 2, heal: 30 };
function bandage() {
  if (!me.alive || me.held || me.clutch || me.atk || me.bandaging) return;
  if (!me.bandages) return say('No bandages. The shop has them.', 1.5);
  if (me.health >= 100) return say('You\'re not hurt.', 1.2);
  me.bandaging = { t: 0 }; say('Bandaging...', 1.2);
}
function bandageStep(dt, moving) {
  const B = me.bandaging; if (!B) return;
  const stop = (msg) => { me.bandaging = null; $('loot').style.opacity = '0'; if (msg) say(msg, 1.2); };
  if (moving || me.atk || me.clutch || me.held || !me.alive || me.hurtT > 0.2) return stop('Interrupted.');
  B.t += dt; $('loot').style.opacity = '1'; $('loot').style.setProperty('--p', Math.min(1, B.t / BANDAGE.time));
  if (B.t >= BANDAGE.time) { me.bandages--; me.health = Math.min(100, me.health + BANDAGE.heal); stop(`Bandaged. (${me.bandages} left)`); }
}
function take() {
  if (!me.alive || me.held) return;
  const near = (p, r) => Math.hypot(me.x - p.x, me.z - p.z) < r;
  const full = (k) => !canFit(me.pack, k);
  if (me.y < -1 && near(W.spots.stash, 1.8)) {
    const what = stash.food > 0 ? 'food' : stash.supplies > 0 ? 'supplies' : null;
    if (!what) return say('The stash is empty.');
    if (full(what)) return say('No room in your pack.');
    return stashOp(what, -1);
  }
  if (me.y > -0.5 && near(W.spots.food, 3)) {
    if (full('food')) return say('No room in your pack.');
    if (townFood < 1) return say('The store is empty.');
    net.food('eat', 1); me.food++; say('You take 1 food from the store.', 1.2); return;
  }
  if (me.y > -0.5 && near(W.spots.shop, 2)) {
    if (full('supplies')) return say('No room in your pack.');
    if (shopStock < 1) return say('The shop\'s stock is empty.');
    stockOp(-1);
  }
}

// ---------- weapons: the pipe you start with; an exceedingly rare cache can hold a fire axe ----------
// V: what's in your hands for the first weapon in your pack
function swapWeapon() {
  if (!me.alive || me.held || me.clutch || me.atk) return; const it = me.pack.items.find((q) => ITEMS[q.k].slot === 'hand'); if (!it) return say('Nothing to swap to.', 1.2);
  const was = me.worn.hand; takeAway(me.pack, it.id); me.worn.hand = it.k; if (!add(me.pack, was)) layDown([was]); me.onWear(); snd('block-hit', 'block', 0.25); say(`${ITEMS[it.k].name[0].toUpperCase()}${ITEMS[it.k].name.slice(1)}.`, 1.2);
}
me.onWear = () => { if (!pipe) return; for (const c of [...pipe.children]) pipe.remove(c); smears.length = 0; const m = weaponModel(me.worn.hand); m.position.y = -0.3 - ({ sledge: 0.2, axe: 0.14, crowbar: 0.08 }[me.worn.hand] || 0); pipe.add(m); onWeaponLayer(pipe); };

// ---------- the weapon in your hands ----------
scene.add(camera);
const weapon = new THREE.Group(); camera.add(weapon);
const onWeaponLayer = (o) => o.traverse((c) => c.layers.set(1));
let pipe = null, sleeveArm = null; const SHOULDER = new THREE.Vector3(0.36, -0.95, -0.12), UP = new THREE.Vector3(0, 1, 0), armV = new THREE.Vector3(), armQ = new THREE.Quaternion();
const smears = [], smearMat = mat({ color: 0x5a0e09 });
// each hit leaves a smear on the business end of the pipe; old ones give way to new
function bloodyPipe(heavy) {
  for (let i = 0; i < (heavy ? 3 : 2); i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03 + Math.random() * 0.03, 0.04 + Math.random() * 0.08, 0.012), smearMat);
    const a = Math.random() * Math.PI * 2;
    const L = wielding().len; m.position.set(Math.cos(a) * 0.024, L - 0.32 - Math.random() * L * 0.36, Math.sin(a) * 0.024); m.rotation.y = -a + Math.PI / 2;
    m.userData.born = performance.now() / 1000; pipe.add(m); onWeaponLayer(m); smears.push(m);
    if (smears.length > 14) pipe.remove(smears.shift());
  }
}
{
  const w = (g, m, x, y, z, into = weapon) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); into.add(o); return o; };
  pipe = new THREE.Group(); pipe.position.set(0, 0.3, 0); weapon.add(pipe);
  // the hand round it, and the sleeve behind
  const glove = mat({ vertexColors: true }), sleeve = mat({ vertexColors: true }), finger = loft([[-0.04, 0.012, 0.014], [0.04, 0.014, 0.016]], { sides: 5, shade: 0 }), parts = [[loft([[-0.055, 0.03, 0.045], [0.05, 0.034, 0.048]], { sides: 7, shade: 0.1 }), 0.03, -0.03, 0.02]];
  for (let i = 0; i < 4; i++) { parts.push([finger, -0.005, 0.02 - i * 0.027, -0.042, 0, 0.2, Math.PI / 2]); parts.push([finger, -0.045, 0.02 - i * 0.027, -0.01, 0, 1.35, Math.PI / 2]); } parts.push([finger, 0.0, 0.04, 0.045, 0.3, -0.5, 1.2]); w(merge(parts), glove, 0, 0, 0);
  const sl = w(loft([[0, 0.05, 0.05], [0.03, 0.058, 0.058], [0.4, 0.075, 0.075]], { sides: 8, shade: 0 }), sleeve, 0.05, -0.07, 0.06); sl.rotation.set(2.0, 0, 0.35); sl.position.set(0.045, -0.03, 0.035); sleeveArm = sl;
  dressHands = () => { for (const [m, c, seed] of [[glove, myLook === 'hood' ? 0x4a3828 : 0x6a6254, 36], [sleeve, colour(mine.look, 'coat'), 33]]) { if (m.map) m.map.dispose(); m.map = paint(32, 32, mottled(c, { seed, amt: 0.35 })); m.needsUpdate = true; } }; dressHands();        // your own sleeve, in your own coat's colour
}
// hold H: your left hand, held out in front of you. How much it shakes is how you are
const checkHand = new THREE.Group(); camera.add(checkHand); let handUp = 0; const handFingers = [];
{
  const skin = mat({ vertexColors: true }), cuff = mat({ vertexColors: true }), add3 = (p, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
  // it lies along -z, back of the hand up
  add3(checkHand, loft([[-0.42, 0.062, 0.058], [-0.12, 0.052, 0.048], [-0.045, 0.05, 0.046]], { sides: 8, shade: 0.2 }), cuff, 0, 0, 0, -Math.PI / 2); add3(checkHand, loft([[-0.07, 0.03, 0.024], [0.0, 0.038, 0.02], [0.06, 0.047, 0.019], [0.085, 0.044, 0.016]], { sides: 8, box: 0.6, shade: 0.12 }), skin, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 5; i++) { const th = i === 4, f = new THREE.Group(), l = th ? 0.045 : [0.05, 0.057, 0.053, 0.042][i]; f.position.set(th ? 0.036 : -(i - 1.5) * 0.0225 * -1 * -1, th ? -0.004 : 0, th ? -0.012 : -0.08); f.userData = { y: th ? -0.85 : (i - 1.5) * 0.09, x: th ? -0.1 : -0.06 }; f.rotation.set(f.userData.x, f.userData.y, 0); checkHand.add(f);
    add3(f, loft([[-0.008, 0.0105, 0.0105], [l * 0.55, 0.0098, 0.0098], [l, 0.0092, 0.0092]], { sides: 6, shade: 0.05 }), skin, 0, 0, 0, -Math.PI / 2); const tip = new THREE.Group(); tip.position.z = -l; tip.rotation.x = -0.18; f.add(tip); add3(tip, loft([[-0.004, 0.0094, 0.0094], [l * 0.6, 0.0085, 0.008], [l * 0.75, 0.005, 0.005]], { sides: 6, shade: 0 }), skin, 0, 0, 0, -Math.PI / 2); handFingers.push(f); }
  onWeaponLayer(checkHand); const was = dressHands; dressHands = () => { was(); for (const [m, c, seed] of [[skin, colour(mine.look, 'skin'), 37], [cuff, colour(mine.look, 'coat'), 33]]) { if (m.map) m.map.dispose(); m.map = paint(32, 32, mottled(c, { seed, amt: m === skin ? 0.16 : 0.35 })); m.needsUpdate = true; } }; dressHands();
}
function handStep(dt, t) {
  const up = keys.has('h') && started && me.alive && !me.held && !me.clutch && !me.atk && !me.block && !packUI.on; handUp += ((up ? 1 : 0) - handUp) * Math.min(1, dt * 7); checkHand.visible = handUp > 0.02; if (!checkHand.visible) return;
  // steady as a rock at the top; a tremor by the middle; at the bottom it's hardly yours. (It comes in waves.)
  const bad = Math.max(0, 1 - me.sanity / 100), k = Math.pow(bad, 1.5) * (0.75 + 0.25 * Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1)), n = (f, p) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 1.73 + p * 2.1) * 0.4, e = handUp * handUp * (3 - 2 * handUp);
  checkHand.position.set(-0.13 + n(47, 0) * 0.02 * k + Math.sin(t * 1.1) * 0.003, -0.5 + 0.375 * e + n(53, 1) * 0.022 * k + Math.sin(t * 1.4) * 0.004, -0.42 + n(39, 2) * 0.008 * k); checkHand.rotation.set(0.42 * e - 0.2 + n(44, 3) * 0.1 * k, -0.22 + n(41, 4) * 0.08 * k, 0.1 + n(58, 5) * 0.16 * k);
  handFingers.forEach((f, i) => { f.rotation.x = f.userData.x + n(61 + i * 7, i * 1.7) * 0.3 * k; f.rotation.y = f.userData.y + n(49 + i * 5, i * 2.3) * 0.09 * k; });
}
weapon.position.set(0.32, -0.32, -0.55);
me.onWear(); onWeaponLayer(weapon);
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
  if (me.guardT > 0) {                                           // guard broken: knocked aside, low and out to the right
    const k = me.guardT / GUARD.broken;
    g = { x: 0.42 + 0.1 * k, y: -0.42 - 0.08 * k, z: -0.5, rx: -0.6 * k, ry: 0, rz: -0.9 * k + Math.sin(k * 30) * 0.05 * k };
  }
  else if (me.block) {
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
  const bob = Math.sin(t * 7.5) * 0.008 * (keys.size ? 1 : 0.2) * bobK();
  const inBlow = me.atk && me.atk.phase === 'swing' && me.atk.t < (me.atk.heavy ? ATK.heavy : ATK.light).hitAt + 0.12;
  const s = Math.min(1, dt * (inBlow || me.blockHitT > 0 ? 40 : 11));
  for (const k of Object.keys(wpn)) wpn[k] += (g[k] - wpn[k]) * s;
  weapon.position.set(wpn.x, wpn.y + bob, wpn.z); weapon.rotation.set(wpn.rx, wpn.ry, wpn.rz);
  // the forearm always runs back to your shoulder, down and to the right, however the weapon's turned
  if (sleeveArm) { armV.copy(sleeveArm.position).applyEuler(weapon.rotation).add(weapon.position); armV.subVectors(SHOULDER, armV).normalize(); armQ.copy(weapon.quaternion).invert(); sleeveArm.quaternion.setFromUnitVectors(UP, armV.applyQuaternion(armQ)); }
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
  'Test raid (Esc menu): the bell rings, you both get below and shut the hatch; they break the gates, rob the stores, leave, and the gates are mended',
  'Leave the hatch open in a raid: they come down the stairs after you',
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
const comfort = (id, key) => { let v = parseFloat(localStorage.getItem(key)); if (!(v >= 0 && v <= 1)) v = 1; $(id).value = v; $(id).addEventListener('input', (e) => { v = +e.target.value; localStorage.setItem(key, v); }); return () => v; };
const bobK = comfort('bob', 'ly.bob'), shakeK = comfort('shake', 'ly.shake');      // how much your head moves as you walk, and how much the view jolts
$('sens').value = sens; $('volume').value = volume; A.volume(volume);
const menuOpen = (on) => {
  $('menu').classList.toggle('gone', !on);
  if (on) { $('mm-lullaby').checked = enabled.lullaby; $('mm-shambler').checked = enabled.shambler; keys.clear(); me.block = false; if (me.atk?.phase === 'charge') me.atk = null; }
};
document.addEventListener('pointerlockchange', () => {
  if (!started) return;
  const locked = document.pointerLockElement === canvas;
  if (!locked && !packUI.on && !$('dead').classList.contains('on') && !$('checks').classList.contains('on')) menuOpen(true); else if (locked) { menuOpen(false); $('checks').classList.remove('on'); }
});
{ // two clicks, so nobody does it by accident
  let sure = 0; const b = $('over'), was = b.textContent; const calm = () => { sure = 0; b.textContent = was; b.classList.remove('on'); };
  b.addEventListener('click', () => { if (!sure) { sure = setTimeout(calm, 5000); b.textContent = 'Sure? For everyone. Click again'; b.classList.add('on'); return; } clearTimeout(sure); calm(); if (net.online) net.reset(); else startOver(); });
  try { if (sessionStorage.getItem('ly.over')) { sessionStorage.removeItem('ly.over'); $('fresh').classList.remove('gone'); } } catch { /* */ }
}
$('raid').addEventListener('click', () => toggleRaid());
$('resume').addEventListener('click', () => { menuOpen(false); canvas.requestPointerLock?.(); });
$('sens').addEventListener('input', (e) => { sens = +e.target.value; localStorage.setItem('ly.sens', sens); });
// ---------- the controls: click one, press what you want instead ----------
let rebinding = null;
function showKeys() {
  const K = (id) => binds.label(id), line = `${K('forward')} ${K('left')} ${K('back')} ${K('right')} walk · ${K('sprint')} sprint (loud) · ${K('crouch')} crouch (quiet) · ${K('stone')} throw a stone · ${K('use')} use (hold to search) · ${K('take')} take from a store or the stash · ${K('bandage')} bandage · ${K('pack')} your pack · ${K('swap')} swap weapon · <b>${K('light')} your light (lantern or torch)</b> · <b>hold ${K('hand')} look at your hand (how shaky are you?)</b> · hold ${K('mend')} mend a gate (supplies) · ${K('peekl')} / ${K('peekr')} peek<br>${K('attack')} attack (hold: heavy) · ${K('block')} block · ${K('jump')} jump · hold ${K('zoom')} zoom<br>${K('rings')} noise rings · ${K('stats')} numbers · ${K('checks')} co-op checklist · Esc menu`;
  for (const e of document.querySelectorAll('.keys')) e.innerHTML = line;
  $('bindlist').replaceChildren(...ACTIONS.map(([id, name]) => { const r = document.createElement('div'), n = document.createElement('span'), b = document.createElement('button'); n.textContent = name; b.type = 'button'; b.textContent = rebinding === id ? 'press a key...' : K(id); b.className = rebinding === id ? 'on' : ''; b.setAttribute('aria-label', `${name}: ${K(id)}. Change`); b.dataset.id = id; b.addEventListener('click', () => { if (performance.now() - boundAt < 250) return; rebinding = id; $('bindnote').textContent = 'Press a key or a mouse button. Esc leaves it as it was.'; showKeys(); }); r.append(n, b); return r; }));
}
let boundAt = 0;
const rebind = (e) => {
  if (!rebinding) return; e.preventDefault(); e.stopImmediatePropagation(); const t = tokenOf(e), id = rebinding; let note = '';
  if (t !== 'escape') { const r = binds.bind(id, t); if (r.why) { $('bindnote').textContent = r.why; return; } if (r.swapped) note = `${ACTIONS.find((a) => a[0] === r.swapped)[1]} was on that: it's now ${binds.label(r.swapped)}.`; try { localStorage.setItem('ly.keys', JSON.stringify(binds.save())); } catch { /* private window */ } }
  rebinding = null; boundAt = performance.now(); keys.clear(); $('bindnote').textContent = note; showKeys(); $('bindlist').querySelector(`[data-id=${id}]`)?.focus({ preventScroll: true });
};
addEventListener('keydown', rebind, true); addEventListener('mousedown', rebind, true); $('binds').addEventListener('contextmenu', (e) => e.preventDefault());
for (const b of document.querySelectorAll('.openbinds')) b.addEventListener('click', () => { $('binds').classList.remove('gone'); showKeys(); });
$('binddone').addEventListener('click', () => { rebinding = null; $('binds').classList.add('gone'); }); $('bindreset').addEventListener('click', () => { rebinding = null; binds.reset(); try { localStorage.removeItem('ly.keys'); } catch { /* */ } $('bindnote').textContent = 'Back as they were.'; showKeys(); });
showKeys();
$('volume').addEventListener('input', (e) => { volume = +e.target.value; A.volume(volume); localStorage.setItem('ly.vol', volume); });
for (const k of ['lullaby', 'shambler']) $('mm-' + k).addEventListener('change', (e) => {
  enabled[k] = e.target.checked; $('m-' + k).checked = enabled[k];
  try { localStorage.setItem('ly.mods', JSON.stringify(enabled)); } catch {}
  if (!net.isHost()) say('The host decides which monsters are out. This applies when you run the town.', 4);
});

// ---------- your light: X. The parka's lantern lights a ring about you, the other's torch a beam. In the dark
// it's how you see, and how she sees you from much further off. ----------
const lantern = air.lamp({ x: 0, y: 0, z: 0, c: 0xffa04a, i: 1.25, d: 10, flick: 1, below: false, stairs: true, on: false }), lantern2 = air.lamp({ x: 0, y: 0, z: 0, c: 0xffa04a, i: 1.25, d: 9, flick: 1, on: false });
lantern.hand = lantern2.hand = true;
const fwdL = new THREE.Vector3(), sideL = new THREE.Vector3();
function lights(dt, t, other) {
  camera.getWorldDirection(fwdL); sideL.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
  const on = me.light && me.alive, hood = myLook === 'hood', T = air.torch;
  lantern.on = on && hood; if (lantern.on) { lantern.x = camera.position.x - sideL.x * 0.45 - Math.sin(me.yaw) * 0.5; lantern.y = camera.position.y - 0.55 + Math.sin(t * 2.1) * 0.02; lantern.z = camera.position.z - sideL.z * 0.45 - Math.cos(me.yaw) * 0.5; }
  T.intensity += ((on && !hood ? 2.5 : 0) - T.intensity) * Math.min(1, dt * 18); T.position.copy(camera.position).addScaledVector(sideL, -0.25); T.position.y -= 0.2; T.target.position.copy(camera.position).addScaledVector(fwdL, 8);
  const T2 = air.torch2, o = other && other.d; lantern2.on = !!o && o.lk === 'hood'; let i2 = 0;
  if (o) {
    const gy = (o.y || 0) + W.groundY(o.x, o.z); if (lantern2.on) { lantern2.x = o.x - Math.sin(o.yaw) * 0.4 - Math.cos(o.yaw) * 0.25; lantern2.y = gy + 1.0; lantern2.z = o.z - Math.cos(o.yaw) * 0.4 + Math.sin(o.yaw) * 0.25; }
    else { i2 = 2.5; T2.position.set(o.x - Math.sin(o.yaw) * 0.5, gy + 1.25, o.z - Math.cos(o.yaw) * 0.5); T2.target.position.set(o.x - Math.sin(o.yaw) * 8, gy + 1.3 + Math.sin(o.pt || 0) * 8, o.z - Math.cos(o.yaw) * 8); }
  }
  T2.intensity += (i2 - T2.intensity) * Math.min(1, dt * 18);
}
let foundFallen = false, gyS = 0; const groundUnder = (dt) => (gyS += (W.groundY(me.x, me.z) - gyS) * Math.min(1, dt * 12));      // the lie of the land, felt in your step

// ---------- your pack (Tab): it's open in front of you, and nothing out there stops for it ----------
// everything lying within reach: put down, dropped by the dead, or left on top in something already searched
const lying = () => caches.filter((c) => !c.taken && (c.known || c.dyn) && Math.hypot(me.x - c.x, me.z - c.z) < 1.7).sort((a, b) => Math.hypot(me.x - a.x, me.z - a.z) - Math.hypot(me.x - b.x, me.z - b.z)).flatMap((c) => c.items.map((_, i) => ({ c, i }))).slice(0, 24);
const packUI = createPackUI($('pack'), {
  me, sound: (k) => snd('rummage', k === 'drop' ? 'block' : 'swing', k === 'move' ? 0.12 : 0.3),
  near: () => { const l = lying(); return l.length ? { name: l[0].c.known && !l[0].c.dyn ? `Left in ${l[0].c.name}` : l[0].c.own?.look === 'pack' ? 'Somebody\'s pack' : 'On the ground', items: l.map((q) => q.c.items[q.i]) } : null; },
  take: (n, straight) => { const q = lying()[n]; if (!q) return; const { c, i } = q, it = c.items[i]; if (!straight) { if (!canFit(me.pack, it)) return; add(me.pack, it, it === 'stones' ? 3 : 1); } const rest = c.items.filter((_, z) => z !== i); leftIn(c, rest); net.event('cachel', { i: c.id, items: rest }); makeNoise(me.x, me.z, LOOT.noiseFrom); snd('rummage', 'swing', 0.3); },
  drop: (k, n) => { if (k !== 'stones' || n >= 3) layDown([k]); }, use: (k) => useItem(k),
});
// under the pack: who you are by now
function lifeLine() { let e = $('lifeline'); if (!e) { e = document.createElement('div'); e.id = 'lifeline'; $('pack').append(e); } const n = (k) => { const l = level(life[k]); return `${SKILLS[k].name} ${'\u25ae'.repeat(l)}${'\u25af'.repeat(3 - l)}`; }; e.textContent = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}, ${Math.floor(life.t / 60)} min on the road.  ${Object.keys(SKILLS).map(n).join('   ')}`; }
function openPack(on) {
  if (on && (!me.alive || me.held || me.clutch)) return;
  packUI.open(on); if (on) { lifeLine(); me.block = false; me.blockHeld = false; if (me.atk?.phase === 'charge') me.atk = null; keys.delete('shift'); document.exitPointerLock?.(); snd('rummage', 'swing', 0.2); } else if (me.alive && started) { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); }
}
// things you use up: true if it's gone
function useItem(k) {
  if (!me.alive || me.held || me.clutch) return false;
  if (k === 'bandage') { bandage(); return false; }                 // (it goes when it's on)
  if (k === 'food') { if (me.hunger >= 95) { say('You\'re not hungry.', 1.2); return false; } me.hunger = Math.min(100, me.hunger + 40); snd('rummage', 'swing', 0.2); say('You eat it cold, out of the tin.', 1.6); return true; }
  if (k === 'flask') { me.sanity = Math.min(100, me.sanity + 35); me.tea = 60; say('Tea. Still warm. Your hands stop shaking.', 2.5); return true; }
  if (k === 'clock') { const d = { x: +me.x.toFixed(2), z: +me.z.toFixed(2) }; net.event('clock', d); startClock(d); say('You wind it and set it down. Go.', 2); return true; }
  return false;
}
// an alarm clock left ticking: 6 s, then 8 s of ringing that everything within 24 m wants to look into
const clocks = [];
function startClock(d) { const m = groundModel('clock', 0); m.position.set(d.x, W.groundY(d.x, d.z) + 0.02, d.z); scene.add(m); clocks.push({ ...d, m, t: 0, tick: 0, ring: 0 }); }
function clockStep(dt) {
  for (let i = clocks.length - 1; i >= 0; i--) {
    const c = clocks[i], was = c.t; c.t += dt; if (c.t < 6) { if ((c.tick -= dt) <= 0) { c.tick = 0.5; A.tick?.(c.x, c.z, me); } continue; }
    if (was < 6 || (c.ring -= dt) <= 0) { c.ring = 1; A.ring?.(c.x, c.z, Math.hypot(me.x - c.x, me.z - c.z)); if (net.isHost()) makeNoise(c.x, c.z, 24, 'clock'); } c.m.rotation.y = Math.sin(c.t * 90) * 0.06; if (c.t > 14) { scene.remove(c.m); clocks.splice(i, 1); }
  }
}

// ---------- what you could do here: a line at the bottom, now that nothing in the world has a label on it ----------
let prompted = '';
function prompt() {
  const near = (p, r) => Math.hypot(me.x - p.x, me.z - p.z) < r, S = W.spots, up = me.y > -0.5; let s = '';
  if (started && me.alive && !me.held && !me.clutch && !me.loot && !me.crank) {
    const c = nearestCache();
    if (c) s = c.dyn && c.own.look !== 'pack' && c.items.length === 1 ? `F: pick up ${c.name}` : c.known ? `Hold F: take ${c.items.length === 1 ? ITEMS[c.items[0]].name : `the ${c.items.length} things left`}` : `Hold F: search ${c.name || ''}`;
    else if (up && near(S.buyStones, 1.2)) s = 'F: three stones, for 2 supplies';
    else if (up && near(S.buyBandage, 1.2)) s = 'F: a bandage, for 1 supply';
    else if (up && near(S.buyPack, 1.2)) { const k = nextPack(); s = k ? `F: ${ITEMS[k].name} (${ITEMS[k].w} by ${ITEMS[k].h}), for ${PACK_COST[k]} supplies` : 'Packs. Yours is the biggest there is.'; }
    else if (up && near(S.upGates, 1.3)) s = `F: stronger gates (${upgNote('gates')})`;
    else if (up && near(S.upBackroom, 1.3)) s = `F: a bigger backroom (${upgNote('backroom')})`;
    else if (up && near(S.upStash, 1.3)) s = `F: a bigger stash (${upgNote('stash')})`;
    else if (up && near(S.shop, 2)) s = `Supplies ${shopStock} of ${backroomCap()}. F: ${me.supplies ? 'put yours in' : 'look'} · T: take one`;
    else if (!up && near(S.stash, 1.8)) s = `Stash: ${stash.food} food, ${stash.supplies} supplies. F: put in · T: take out`;
    else if (up && near(S.food, 3)) s = `Food store ${townFood | 0}. F: ${me.food ? 'put yours in' : 'eat'} · T: take one`;
    else if (up && near(S.plaque, 2.6)) s = 'F: read the names';
    else if (near(W.hatch.top, 1.6) && up || near(W.hatch.below, 1.4) || near(W.hatch.inside, 1.2)) s = !up && raid.on && !hatch.open ? 'The hatch stays shut until the bell stops.' : `F: ${hatch.open ? 'shut' : 'open'} the hatch`;
    else if (Object.values(W.winches).some((w) => near(w, 1.1))) s = 'Hold F: wind the winch';
  }
  if (s !== prompted) { prompted = s; $('prompt').textContent = binds.text(s); $('prompt').classList.toggle('on', !!s); }
}
// the hour, for testing: as it comes, or held at day, night or fog (for everyone in the town)
function setSky(s) { air.override = s; for (const k of ['', 'day', 'night', 'fog']) $('sky-' + (k || 'auto')).classList.toggle('on', (s || '') === k); }
for (const k of ['', 'day', 'night', 'fog']) $('sky-' + (k || 'auto')).addEventListener('click', () => { setSky(k || null); net.event('sky', { s: k || null }); });

// her song: picked by ear in the Esc menu (yours alone; it plays you a little of each)
{ const PICKS = { all: 'All four, at random', ...SONGS }, pick = (k, hear) => { A.song(k); if (hear && k !== 'all') A.sample(k); for (const q in PICKS) $('song-' + q).classList.toggle('on', q === k); try { localStorage.setItem('ly.song2', k); } catch {} };
  for (const k in PICKS) { const b = document.createElement('button'); b.type = 'button'; b.id = 'song-' + k; b.textContent = PICKS[k]; b.addEventListener('click', () => pick(k, true)); $('songs').append(b); }
  let was = 'all'; try { was = localStorage.getItem('ly.song2') || 'all'; } catch {} pick(PICKS[was] ? was : 'all', false); A.clock = air.seconds; }

// ---------- start ----------
let started = false;
$('enter').addEventListener('click', () => {
  me.name = ($('name').value || 'Wanderer').trim().slice(0, 24);
  enabled.lullaby = $('m-lullaby').checked; enabled.shambler = $('m-shambler').checked;
  try { localStorage.setItem('ly.mods', JSON.stringify(enabled)); } catch {}
  net.name = me.name;
  started = true;
  $('title').classList.add('gone');
  if (localStorage.getItem('ly.dead')) setTimeout(() => { if (me.alive && localStorage.getItem('ly.dead')) respawn(); }, 2500);      // closed the page while dead: the next one still has to be fed
  dresser.show(false); A.start(); net.connect(); canvas.requestPointerLock?.();
  say(enabled.lullaby ? 'Gather food and supplies on the road. Keep quiet. Listen for the song.' : 'Gather food and supplies on the road. Keep quiet.', 5);
});

// ---------- the loop ----------
const clock = new THREE.Clock();
const target = new THREE.Vector3(), faceW = new THREE.Vector3();
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
const ringMeshes = [];
let seeThings = false, squeeze = 1;   // at the very bottom of your sanity, your friends look like them
let monsterView = { x: L.x, z: L.z, face: 0, mode: 'drift', victim: null };

function frame() {
  if (net.isHost() !== wasHost) takeOver();
  saveTown();
  { const k = Math.min(24, Math.ceil(shopStock * 24 / backroomCap())); if (k !== stockShown) { stockShown = k; W.setStock(k); } }   // the backroom's crates: how full it is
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
      gait = keys.has('shift') && !packUI.on ? 'sprint' : me.crouch ? 'crouch' : 'walk';
      if (me.block && gait === 'sprint') gait = 'walk';
      const wading = W.wet(me.x, me.z);
      const speed = { crouch: 1.0, walk: 2.0, sprint: 4.0 }[gait] * (me.health < 30 ? 0.7 : 1) * (me.hunger < 15 ? 0.8 : 1) * (me.block || me.atk ? 0.55 : 1) * worn.slow(me.worn) * lifeFx.speed * (wading ? 0.6 : 1) * (1 - 0.3 * coldK);
      const len = Math.hypot(f, s), fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
      [me.x, me.z] = W.collide(me.x + (fx * f + rx * s) / len * speed * dt, me.z + (fz * f + rz * s) / len * speed * dt, 0.35, me.y + (me.jh || 0));
      me.stepT -= dt * { crouch: 1.3, walk: 2.0, sprint: 3.2 }[gait];
      if (me.stepT <= 0) { me.stepT = 1; const ld = worn.loud(me.worn) * lifeFx.loud * (wading ? 1.8 : 1); if (!W.isSafe(me.x, me.z)) learned(stepped(life, gait)); if (wading) A.splash(gait === 'crouch' ? 0.35 : 0.8); makeNoise(me.x, me.z, NOISE[gait] * ld); A.step((gait === 'sprint' ? 1 : gait === 'walk' ? 0.4 : 0.1) * ld); if (ld > 1.4 && Math.random() < 0.6) snd('rummage', 'block', 0.12 * ld); }
    }
  }
  // dodging: 3 m in a quarter of a second
  me.dodgeCd -= dt; jumpStep(dt); guardStep(dt); repairStep(dt, moving); bandageStep(dt, moving);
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
      me.atk.t += dt * (me.atk.phase === 'swing' ? wielding().speed : Math.min(1, wielding().speed));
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
        if (queued && me.alive && !me.held && !me.clutch && !me.block) {
          // still holding the button: it charges like a fresh press (counting how long you've held), so letting go
          // gives the next swing in the chain and holding on gives a heavy. Let go already: the next swing, now.
          me.atk = { phase: 'charge', t: me.lmb ? Math.max(0, performance.now() / 1000 - me.lmbAt) : 0, chain: true };
          if (!me.lmb) release();
        }
      }
    } else if (me.atk.t > 1.5) release();               // held too long: it goes anyway
  }
  me.hurtT = Math.max(0, me.hurtT - dt);
  me.y += (W.floorAt(me.x, me.z, me.y) - me.y) * Math.min(1, dt * 14);   // up and down the shelter steps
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
    me.hunger = Math.max(0, me.hunger - dt * (0.12 + 0.9 * coldK));
    coldT = coldK > 0.5 ? coldT + dt : Math.max(0, coldT - dt * 2); if (coldT > 6) hurt(dt * 2.5, 'cold', 0);
    if (me.hunger <= 0) hurt(dt * 0.5, 'hunger', 0);
    const block = Math.min(4, W.blockAt(me.z));      // (it's a long road now: past the fourth block it gets no worse by itself)
    if (W.isSafe(me.x, me.z)) { const f = Math.min(...FIRES.map(([x, z]) => Math.hypot(me.x - x, me.z - z))), by = me.y > -0.5 ? Math.max(0, Math.min(1, (6 - f) / 2.5)) : 0; me.sanity = Math.min(100, me.sanity + dt * (REST.safe + (REST.fire - REST.safe) * by)); if (by > 0.5 && me.sanity < 60 && !warmed) { warmed = true; say('The fire helps. Stay a while.', 3); } }
    else {
      let drain = 0.06 * block;                                    // the further out, the more it wears on you
      if (block > 0) drain += air.night * (0.05 + (me.light ? 0 : 0.12));      // the dark wears on you, and more with no light
      // zombies on you: each one close and after you
      const close = shView.filter((v) => v.mode !== 'dead' && v.mode !== 'gone' && v.mode !== 'idle' && v.mode !== 'down' && Math.hypot(v.x - me.x, v.z - me.z) < 7).length;
      drain += Math.min(4, close) * 0.3;
      // her: near, worse if you can see her, worse still if she's on to you
      if (monsterView.on !== 0) {
        const d = Math.hypot(monsterView.x - me.x, monsterView.z - me.z);
        if (d < 25) drain += (25 - d) / 25 * 0.8 * (W.canSee(me.x, me.z, monsterView.x, monsterView.z, 2.4, 1.55) ? 1.6 : 1) * (monsterView.mode === 'lock' ? 1.5 : 1);
      }
      if (me.clutch) drain += 1.0;
      drain += hushK * 0.35;                                         // nobody's meant to hear nothing
      if (me.tea > 0) { me.tea -= dt; drain *= 0.5; }
      me.sanity = Math.max(0, me.sanity - dt * drain * lifeFx.drain);
      learned(outside(life, dt, -me.z)); reach(life, me.z); if ((lifeT -= dt) < 0) { lifeT = 5; keepLife(); }
    }
    // low sanity makes you louder: muttering (concept doc, Insanity meter)
    // you hum, in your own voice, and can't help it. They hear it, and so does whoever's with you
    if (me.sanity < 40 && me.y > -1) {
      me.muttT -= dt; const g = 0.3 + (40 - me.sanity) / 40 * 0.45;
      if (me.muttT <= 0) { me.muttT = 9 + me.sanity / 5 + Math.random() * 5; me.humT = 6; me.humN = 0; A.play('hum-' + myVoice, g * 3); if (!An.hushed(me.x, me.z)) net.event('hum', { v: myVoice, x: +me.x.toFixed(1), z: +me.z.toFixed(1), g: +g.toFixed(2) }); if (!hummed) { hummed = true; say('You hear yourself humming.', 3); } }
      if (me.humT > 0) { me.humT -= dt; if ((me.humN -= dt) <= 0) { me.humN = 2.2; makeNoise(me.x, me.z, NOISE.mutter * (1 - me.sanity / 60)); } }
    }
  }

  // ---- stones in the air ----
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i]; f.t += dt / 0.7;
    const k = Math.min(1, f.t);
    f.s.position.set(f.x0 + (f.x - f.x0) * k, W.groundY(f.x, f.z) + 1.5 + Math.sin(k * Math.PI) * 2.5 - k * 1.4, f.z0 + (f.z - f.z0) * k);
    if (k >= 1) { const w = An.reveal(f.x, f.z); if (w) { net.event('odd', { x: +f.x.toFixed(1), z: +f.z.toFixed(1) }); if (w.kind === 'cold') A.crackle(f.x, f.z, me); say(w.kind === 'hush' ? 'It lands without a sound.' : 'Frost runs out from where it lands.', 2.5); } makeNoise(f.x, f.z, NOISE.land); scene.remove(f.s); flying.splice(i, 1); }
  }

  // ---- the Lullaby: the host runs it, everyone else draws it ----
  let players = null;
  if (net.isHost()) {
    players = [{ id: net.id, x: me.x, y: me.y, z: me.z, moving, crouch: me.crouch, lit: me.light && air.dark > 0.4, alive: me.alive && me.held !== 'eaten' && me.held !== 'wood' }];
    for (const r of net.remotes.values()) { const d = net.sample(r); if (d) players.push({ id: r.id, x: d.x, y: d.y || 0, z: d.z, moving: !!d.mv, crouch: !!d.cr, lit: !!d.lt && air.dark > 0.4, alive: d.alive !== false }); }
    const wopts = { isSafe: W.isSafe, canSee: W.canSee, collide: W.collide, path: W.path, bounds: W.bounds };
    if (enabled.lullaby) {
      if (!eerieStep(dt, players, noises, wopts)) for (const e of stepLullaby(L, dt, players, An.hushed(L.x, L.z) ? [] : noises, { ...wopts, ...W.lull, collide: atGate, bounds: { ...W.bounds, z1: -1.8 }, haunt: haunt(players) })) monsterCall(e);
      if (!(raid.eerie && raid.smashT > 0)) monsterView = { x: L.x, z: L.z, face: L.face, mode: L.mode, victim: L.victim, speed: L.speed, lk: L.lockId, tx: L.target?.x, tz: L.target?.z, on: 1 };
    } else monsterView = { x: 0, z: -500, face: 0, mode: 'drift', on: 0 };
    if (enabled.shambler) PACKS.forEach(({ P }, pi) => { const mem = SHS.filter((S) => S.pack === pi); if (!PACKS[pi].stay && !mem.some((S) => S.raid)) stepPack(P, mem, dt, Math.random, PACKS[pi].B || W.near, PACKS[pi].side ? (z) => roadX(z) + PACKS[pi].side * 13 : roadX); });
    if (enabled.shambler) {
      raidStep(dt); gravesStep(dt);
      // the dead come back: after a minute, at their pack, out of anyone's sight (in a raid, quickly, down the road)
      SHS.forEach((S, i) => {
        S.deadT = S.mode === 'dead' ? (S.deadT || 0) + dt : 0; if (i >= ownFrom) return;
        if (S.mode !== 'dead' || S.deadT < (raid.on ? RAID.back : RAID.respawn)) return;
        const P = PACKS[S.pack].P, at = raid.on && !home(S) ? raidSpawn() : PACKS[S.pack].at ? (([x, z]) => ({ x, z }))(PACKS[S.pack].at[Math.random() * PACKS[S.pack].at.length | 0]) : { x: P.x + (Math.random() - 0.5) * 3, z: P.z + (Math.random() - 0.5) * 3 };
        if (nobodyNear(at.x, at.z, 25)) revive(S, i, at.x, at.z);
      });
    }
    if (enabled.shambler) { separate(SHS, W.collide); assignFlanks(SHS); }
    // the townspeople who fight: they step like the monsters do, and the raiders see them as they see you
    if (enabled.shambler) for (const e of stepDefenders(dt, DEFS, SHS, { on: trouble, fear: monsterView.on && raid.eerie ? L : null, path: (a, b, c, d) => W.path(a, b, c, d, 0.35), collide: W.collide, refuge: W.refuge })) {
      if (e.k === 'strike') { applyHit(e.i, e.dmg, e.heavy, 'f' + e.n, e.x, e.z, {}); shamblerCall({ k: 'nswing', d: { x: +e.x.toFixed(1), z: +e.z.toFixed(1) } }); }
      if (e.k === 'fall') shamblerCall({ k: 'nfall', d: { x: +DEFS[e.n].x.toFixed(1), z: +DEFS[e.n].z.toFixed(1), f: 1 } });
    }
    const folkUp = DEFS.filter((D) => D.mode === 'hold' || D.mode === 'fight' || D.mode === 'flee'), folkSeen = folkUp.map((D) => ({ id: 'f' + D.n, x: D.x, y: 0, z: D.z, moving: D.speed > 0, crouch: false, lit: false, alive: true })), folkOut = DEFS.some((D) => D.mode !== 'off') ? DEFS.map((D) => (D.mode === 'off' ? null : { x: +D.x.toFixed(2), z: +D.z.toFixed(2), face: +D.face.toFixed(2), speed: +D.speed.toFixed(1), swings: D.swings, gone: D.mode === 'gone' ? 1 : 0 })) : null;
    W.setFighters(folkOut);
    const shopts = { ...wopts, others: SHS, night: air.night };
    if (enabled.shambler) SHS.forEach((S, i) => {
      if (S.mode === 'gone') { Object.assign(shView[i], { x: S.x, y: 0, z: S.z, mode: 'gone', speed: 0 }); return; }
      // nobody anywhere near: it waits (your own dead don't: they're going home)
      if (!S.raid && (i < ownFrom || S.mode === 'dead') && (S.mode === 'idle' || S.mode === 'dead') && !players.some((p) => Math.hypot(p.x - S.x, p.z - S.z) < 70)) { const v = shView[i]; Object.assign(v, { x: S.x, y: 0, z: S.z, mode: S.mode, hp: S.hp, speed: 0 }); return; }
      const before = S.mode, wasBash = S.bash;
      // raiders: the town isn't safe from them, they head for their goal, and they live at a height (the shelter)
      let pl = players, ns = noises, o = shopts;
      if (S.raid) {
        [pl, ns] = raidView(S, players.concat(folkSeen), noises);
        o = { ...shopts, night: 0, isSafe: () => false, bounds: RAID_B, collide: (x, z, r) => W.collide(x, z, r, S.y || 0), path: (S.y || 0) < -0.3 ? null : W.path,
          goal: (Q) => { const g = raidGoal(Q); return { ...g, speed: Math.hypot(Q.x - g.x, Q.z - g.z) > 25 ? 2.0 : SH.chaseSpeed }; } };
      }
      const yy = +(S.y || 0).toFixed(2);
      const ox = S.x, oz = S.z, wrong = An.at(S.x, S.z); if (wrong.hush > 0) ns = [];
      const evs = stepShambler(S, dt, pl, ns, o); if (wrong.cold > 0) { S.x = ox + (S.x - ox) * (1 - 0.6 * wrong.cold); S.z = oz + (S.z - oz) * (1 - 0.6 * wrong.cold); }      // the cold stiffens the dead
      for (const e of evs) {
        if (e.k === 'slam') { if (S.bash) { bashGate(S.bash, S); S.bash = null; } else { shamblerCall({ k: 'slam', d: { i, x: +e.x.toFixed(2), z: +e.z.toFixed(2), y: yy, face: +e.face.toFixed(3) } }); if (S.raid && yy > -0.6) { const D = folkUp.filter((q) => inSlam(e, q.x, q.z)).sort((p, q) => Math.hypot(p.x - e.x, p.z - e.z) - Math.hypot(q.x - e.x, q.z - e.z))[0]; if (D && hurtDefender(D)) shamblerCall({ k: 'nfall', d: { x: +D.x.toFixed(1), z: +D.z.toFixed(1) } }); } } }
        if (e.k === 'limb') shamblerCall({ k: 'limb', d: { i, limb: e.limb } });
        if (e.k === 'notice') shamblerCall({ k: 'notice', d: { i } });
        if (e.k === 'clutch') shamblerCall({ k: 'clutch', d: { i, x: +e.x.toFixed(2), z: +e.z.toFixed(2), y: yy, face: +e.face.toFixed(3) } });
        // the wail wakes the pack, and carries far enough to bring the Lullaby (to whoever they spotted)
        if (e.k === 'alert') { shamblerCall({ k: 'alert', d: { i } }); alertPack(SHS, S, e.target); makeNoise(S.x, S.z, NOISE.wail, e.target.id); }
      }
      if (S.mode !== 'windup') S.bash = null;   // (a hit broke its swing at the gate)
      if ((S.mode === 'windup' || S.mode === 'grabwind') && before !== S.mode && (!S.bash || Math.random() < 0.25)) shamblerCall({ k: 'roar', d: { i } });
      if (S.raid || S.y) S.y = W.floorAt(S.x, S.z, S.y || 0) * 0.5 + (S.y || 0) * 0.5;   // down the shelter stairs
      const v = shView[i]; if (v.mode !== S.mode) v.t = 0;
      Object.assign(v, { x: S.x, y: S.y || 0, z: S.z, face: S.face, mode: S.mode, t: S.t, hp: S.hp, speed: S.speed });
    });
    net.sendMonsters({ l: enabled.lullaby ? monsterView : null, s: enabled.shambler ? SHS.map((S) => [+S.x.toFixed(2), +S.z.toFixed(2), +S.face.toFixed(2), S.mode, S.hp, +S.speed.toFixed(2), ['foreL', 'foreR', 'armL', 'armR', 'head'].reduce((a, n, b) => a | (S.limbs[n] ? 1 << b : 0), 0), +(S.y || 0).toFixed(2)]) : [], f: folkOut });
  } else {
    W.setFighters(remoteFolk);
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
      v.hp = r[4]; v.speed = r[5]; v.y = r[7] || 0; if (r[6] !== undefined) shModels[i].sync(r[6]);
    });
  }
  shadeN = 0;
  M.group.visible = !!monsterView.on || monsterView.on === undefined;
  shView.forEach((v, i) => {
    v.hitT = Math.max(0, v.hitT - dt);
    const on = net.isHost() ? enabled.shambler : v.mode !== 'gone';
    const seen = on && Math.abs(v.z - me.z) < 110; shModels[i].group.visible = seen;
    if (seen) { shModels[i].update(dt, t, { ...v, y: (v.y || 0) + W.groundY(v.x, v.z) }); shade(v.x, v.z, 1.25, v.y || 0); }
  });
  noises.length = 0;
  const md = Math.hypot(me.x - monsterView.x, me.z - monsterView.z);
  M.update(dt, t, { ...monsterView, y: (monsterView.y || 0) + W.groundY(monsterView.x, monsterView.z), dist: md, look: monsterView.mode === 'listen' && monsterView.tx !== undefined ? { x: monsterView.tx, z: monsterView.tz } : lookTarget() });   // listening, she turns to the noise, not to you
  // in the gatehouse passage she draws herself in, narrow, so she fits between the walls
  squeeze += ((W.inPassage(monsterView.x, monsterView.z) || Math.abs(monsterView.x) < 2 && monsterView.z > -W.PASSAGE - 1.5 && monsterView.z < 0.5 ? 0.6 : 1) - squeeze) * Math.min(1, dt * 3);
  if (M.group.visible) shade(monsterView.x, monsterView.z, 3);
  M.group.scale.set(squeeze, 1, 0.8 + 0.2 * squeeze);
  if (M.attack && M.attack.t > 2.35 && !M.attack.screeched) { M.attack.screeched = true; if (md < 25) A.screech(Math.max(0.2, 1 - md / 25)); }

  // ---- shamblers moan as they roam, more often when they're after someone ----
  shView.forEach((v) => {
    if (v.mode === 'dead' || v.mode === 'gone' || !(net.isHost() ? enabled.shambler : true)) return;
    v.moanT -= dt;
    if (v.moanT <= 0) { v.moanT = (v.mode === 'idle' ? 7 : 3.5) + Math.random() * 7; if (Math.hypot(v.x - me.x, v.z - me.z) < 40) snd('sh-moan', 'groan', v.mode === 'idle' ? 0.6 : 0.9, v); }
  });
  updateDebris(scene, dt); updateGlints(t); stepStores(dt);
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
      $('insane').style.opacity = String(Math.pow(Math.max(0, (insane - 0.08) / 0.92), 0.85));
      canvas.style.filter = insane > 0.3 ? `saturate(${(1 - 0.5 * (insane - 0.3) / 0.7).toFixed(2)}) contrast(${(1 + 0.15 * (insane - 0.3) / 0.7).toFixed(2)})` : '';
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
  let camY = me.crouch ? 1.05 : 1.55, shake = me.hurtT * 0.15 + (me.clutch ? 0.025 : 0) + (wailT > 0 ? 0.07 * wailG * Math.min(1, wailT) : 0), roll = 0; wailT = Math.max(0, wailT - rawDt);
  if (!me.alive && me.cause && me.cause !== 'lullaby' && me.cause !== 'forester') {   // beaten down: you fall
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
    } else if (me.held === 'wood') { camY += me.woodY; shake = forest.taking > 0.3 ? 0.05 : 0.02; } else if (me.held === 'fall') { camY += Math.max(0, 1.2 - me.heldT * 4); if (me.heldT > 0.6) me.held = null; }
  }

  // ---- other players ----
  seeThings = me.alive && (seeThings ? me.sanity <= 10 : me.sanity <= 2);
  let lightD = 40, lightOf = null;
  for (const r of net.remotes.values()) {
    const d = net.sample(r); if (!d) continue;
    const m = remoteMesh(r, d.lk, d.ls), U = m.userData; m.visible = d.alive !== false && !seeThings;
    // how fast they're really going, the swing they've just started, and whether she has them in the air
    const go = Math.hypot(d.x - (U.px ?? d.x), d.z - (U.pz ?? d.z)) / Math.max(dt, 1e-3); U.px = d.x; U.pz = d.z; U.speed += (Math.min(6, go) - U.speed) * Math.min(1, dt * 10);
    if (d.sw !== undefined) { if (U.sw !== null && d.sw !== U.sw) U.swing = { t: 0, kind: d.sk }; U.sw = d.sw; } if (U.swing && (U.swing.t += dt) > 0.5) U.swing = null;
    const mine = M.attack && M.attack.victim === r.id, up = mine ? (M.attack.lift || 0) * 1.05 : 0;
    U.p.update(dt, t, { x: d.x, y: (d.y || 0) + up + W.groundY(d.x, d.z), torch: !!d.lt && d.lk !== 'hood', z: d.z, face: d.yaw + Math.PI, speed: mine ? 0 : U.speed, crouch: !!d.cr, block: !!d.bl, swing: U.swing, weapon: d.wp, marks: typeof d.mk === 'string' ? d.mk.slice(0, 8) : '', wear: d.wr || '', held: up > 0.05 });
    if (m.visible) { shade(d.x, d.z, 1.2, d.y || 0); const near2 = Math.hypot(d.x - me.x, d.z - me.z); U.p.glass.color.setHex(d.lt ? 0xffc070 : 0x3a3228); if (d.lt && near2 < lightD) { lightD = near2; lightOf = { d, U }; } }
    U.low += ((d.cr ? 1 : 0) - U.low) * Math.min(1, dt * 10); U.tag.position.y = 2.2 - 0.4 * U.low;
    // out of your mind: your friends look like them (only to you), shambling and moaning
    if (seeThings && !m.userData.fake) m.userData.fake = worker(40 + remoteMeshes.size);
    const fk = m.userData.fake;
    if (fk) {
      fk.group.visible = seeThings && d.alive !== false;
      if (fk.group.visible) {
        fk.update(dt, t, { x: d.x, y: (d.y || 0) + W.groundY(d.x, d.z), z: d.z, face: d.yaw + Math.PI, mode: 'idle', speed: d.mv ? 1.4 : 0, t: 0, hitT: 0, hp: 55 });
        if ((m.userData.moanT = (m.userData.moanT ?? 3) - dt) <= 0) { m.userData.moanT = 4 + Math.random() * 6; snd('sh-moan', 'groan', 0.8, d); }
      }
    }
    if (m.userData.tagName !== r.name) { m.remove(m.userData.tag); m.userData.tag = nameTag(r.name); m.add(m.userData.tag); m.userData.tagName = r.name; }
  }
  for (let i = shadeN; i < shades.length; i++) shades[i].visible = false;
  net.sendState({ x: +me.x.toFixed(2), y: +(me.y + (me.jh || 0) + me.woodY).toFixed(2), fs: me.wood > 0.3 ? +me.wood.toFixed(2) : 0, z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), mv: moving ? 1 : 0, cr: me.crouch ? 1 : 0, alive: me.alive && me.held !== 'eaten', lk: myLook, ls: myDress, vc: myVoice, bl: me.block ? 1 : 0, sw: me.swings || 0, sk: me.swingKind, wp: me.weapon, mk: marks(life), wr: [me.worn.body, me.worn.back, me.worn.feet].map((q) => q || '').join(), lt: me.light && me.alive ? 1 : 0, pt: +me.pitch.toFixed(2) });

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
  shake *= shakeK(); roll -= lean * 0.16;
  const gy = groundUnder(rawDt);
  camera.position.set(me.x + lx + (Math.random() - 0.5) * shake, gy + me.y + (me.jh || 0) + camY + (moving ? Math.sin(t * { crouch: 6, walk: 8.4, sprint: 11 }[gait]) * { crouch: 0.006, walk: 0.01, sprint: 0.018 }[gait] * bobK() : 0) + (Math.random() - 0.5) * shake, me.z + lz);
  target.set(me.x + lx - Math.sin(me.yaw) * Math.cos(me.pitch), gy + me.y + (me.jh || 0) + camY + Math.sin(me.pitch), me.z + lz - Math.cos(me.yaw) * Math.cos(me.pitch));
  if (me.held === 'lift' || me.held === 'eaten') { M.faceWorld(faceW); target.lerp(faceW, Math.min(1, me.heldT / 0.4)); }
  if (me.held === 'wood') { forest.face(faceF); target.lerp(faceF, Math.min(1, forest.taking / 0.3)); }
  camera.lookAt(target);
  camKick.pitch *= Math.exp(-rawDt * 14); camKick.roll *= Math.exp(-rawDt * 10);
  camKick.yaw *= Math.exp(-rawDt * 7);
  { const k = shakeK(); camera.rotateY(camKick.yaw * k); camera.rotateX(camKick.pitch * k); roll += camKick.roll * k; }
  if (me.sanity < 25 && me.alive) roll += Math.sin(t * 0.7) * 0.035 * bobK() * (25 - me.sanity) / 25;   // the world sways
  if (roll) camera.rotateZ(roll);
  // zoom: hold V
  const fov = keys.has('v') && me.alive && !me.held ? 30 : 62;
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
  updateWeapon(dt, t); handStep(rawDt, t);
  lights(dt, t, lightOf);
  { const a = me.alive && me.y > -1 ? An.at(me.x, me.z) : { hush: 0, cold: 0 }, q = Math.min(1, dt * 5); hushK += (a.hush - hushK) * q; coldK += (a.cold - coldK) * q; A.hush(hushK); An.update(dt, t, Math.floor(air.seconds() / DAY), me); An.breathe(dt, camera, started ? coldK : 0);
    if (a.hush > 0.6 && !metHush) { metHush = true; say('No sound at all. Not even your own feet.', 4); } if (a.cold > 0.6 && !metCold) { metCold = true; say('The cold comes up through your boots.', 4); } }
  if (me.light) litHint = true; else if (!litHint && started && me.alive && me.y > -1 && air.dark > 0.45) { litHint = true; say(`Too dark to see. X: your ${myLook === 'hood' ? 'lantern' : 'torch'}. (It shows them where you are, too.)`, 6); }
  if (air.night < 0.2) nightSaid = false; else if (air.night > 0.6 && !nightSaid && started && me.alive && me.z < -11) { nightSaid = true; say('Night. They\'re quicker in the dark, and she\'ll be closer.', 4); }
  foresterStep(dt, t); troubled(rawTown()); knowThem(); waiting();
  if (me.alive) for (const p of PLACES) if (!p.seen && Math.abs(me.z - p.z) < 5 && me.z < 0) { p.seen = true; say(p.say, 5); }
  if (!foundFallen && me.alive && Math.hypot(me.x - W.spots.fallen.x, me.z - W.spots.fallen.z) < 13) { foundFallen = true; say('There were people here once. Nobody answers.', 4); }
  W.update(dt, t, me); W.setFood(townFood); W.setStash(stash); prompt(); packUI.step(); clockStep(dt);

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
    m.visible = true; m.position.set(r.x, W.groundY(r.x, r.z) + 0.05, r.z); m.scale.setScalar(Math.max(0.1, r.r * Math.min(1, r.t * 3)));
  });
  $('debug').style.display = debug ? 'block' : 'none';
  let nearSh = null, nsd = Infinity;
  shView.forEach((v) => { const d = Math.hypot(v.x - me.x, v.z - me.z); if (v.mode !== 'gone' && v.mode !== 'dead' && d < nsd) { nsd = d; nearSh = v; } });
  if (debug) $('debug').textContent = (enabled.shambler && nearSh ? `Shambler: ${nearSh.mode}  ${nsd.toFixed(1)} m  hp ${nearSh.hp | 0}\n` : '') + (monsterView.on === 0 ? 'Lullaby: off' : `Lullaby: ${monsterView.mode}  ${md.toFixed(1)} m  ${W.canSee(monsterView.x, monsterView.z, me.x, me.z, me.crouch ? RULES.headCrouch : RULES.headStand, RULES.eye) ? 'in sight' : 'hidden'}`) + `  ${net.isHost() ? '(you run them)' : ''}\nblock ${W.blockAt(me.z)}  ${me.crouch ? 'crouching' : ''}  ${net.online ? 'online, ' + (net.remotes.size + 1) + ' here' : 'offline'}`;
  if (stats) $('stats').textContent = `${me.name}${generation > 1 ? ' ' + roman(generation) : ''}\nhealth ${me.health | 0}  hunger ${me.hunger | 0}  sanity ${me.sanity | 0}\nfood ${me.food}  supplies ${me.supplies}  (pack ${me.pack.w} by ${me.pack.h})  stones ${me.stones}  bandages ${me.bandages || 0}\ntown food store ${townFood | 0}  town supplies ${shopStock}/${backroomCap()}  shelter stash ${stash.food} food, ${stash.supplies} supplies (of ${stashCap()})\nouter gate ${gateNote('outer')}  town gate ${gateNote('inner')}${raid.on ? '\nRAID' + (net.isHost() ? ` ${Math.max(0, RAID.len - raid.t) | 0}s left` : '') : ''}`;
  // the air: the hour, the weather, the place; then the picture
  air.update(rawDt, t, { x: camera.position.x, y: me.y, z: camera.position.z }, { place: Math.max(W.fogAt(me.x, me.z), me.wood * 0.85), cold: coldK, inside: inK += (W.indoors(me.x, me.y, me.z) - inK) * Math.min(1, dt * 3) });
  air.render();
}
frame();

// for automated tests only: ?debug exposes the state
if (new URLSearchParams(location.search).has('debug')) window.__ly = { graves, risen, wake, buried, riseAs, tolled, ownFrom, get life() { return life; }, set life(v) { life = v; lifeFx = effect(v); }, forest, An, noise: makeNoise, addItem: add, layDown, hurt, packUI, startClock, dresser, A, air, camera, DEFS, scene, setSky, me, L, M, W, SHS, shView, enabled, caches, wpn, raid, hatch, toggleRaid, useHatch, gate, inner, get food() { return townFood; }, get stock() { return shopStock; }, net, town, upgrade, die, shModels, remoteMeshes, info: renderer.info };
