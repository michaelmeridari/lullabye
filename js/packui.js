// Your pack, open in front of you while the world goes on. Drag to arrange, R (or the wheel) turns what you're
// holding, drop it outside to put it down, double-click to use or wear it.
//   const ui = createPackUI(root, { me, near, take, drop, use, sound })   ui.open(on)   ui.on   ui.refresh()   ui.turn()
//   near() → null | { name, items: [kind] }  what's within reach; take(index); drop(kind, n); use(kind) → true if used up
import { ITEMS, shapeOf, fits, place, remove, tidy, canFit, add, changeBack, worn, count } from './items.js';
import { icon } from './gear.js';

const SLOTS = [['hand', 'In your hands'], ['body', 'Over your coat'], ['back', 'On your back'], ['feet', 'On your feet']];
const el = (c, t, into) => { const e = document.createElement('div'); e.className = c; if (t) e.textContent = t; if (into) into.append(e); return e; };

export function createPackUI(root, { me, near, take, drop, use, sound = () => {} }) {
  root.innerHTML = '<div class="pk"><div class="side"><h2>Worn</h2><div class="slots"></div></div><div class="mid"><h2><span class="nm"></span><button type="button" class="tidy">Tidy</button></h2><div class="grid"></div><p class="tip"></p></div><div class="reach"><h2>Within reach</h2><div class="list"></div></div></div>';
  const $ = (q) => root.querySelector(q), grid = $('.grid'), slots = $('.slots'), tip = $('.tip'), list = $('.list'); let C = 46, held = null, on = false, seen = '', tap = { id: 0, at: 0 };
  const say = (t) => { tip.textContent = t || 'Drag to arrange. R turns it. Double-click to use or wear. Drop it outside to put it down.'; };
  const pictured = (k, r, n) => { const S = shapeOf(k, r), e = el('it'); e.style.width = S.w * C + 'px'; e.style.height = S.h * C + 'px'; e.style.backgroundImage = `url(${icon(k, r, n)})`; e.setAttribute('aria-label', ITEMS[k].name); return e; };
  const describe = (k) => { const I = ITEMS[k], bits = []; if (I.slot === 'hand') bits.push(`hits ${Math.round(I.dmg * 100)}%`, `speed ${Math.round(I.speed * 100)}%`, `noise ${Math.round(I.noise * 100)}%`); return `${I.name[0].toUpperCase()}${I.name.slice(1)}. ${I.note}${bits.length ? ` (${bits.join(', ')} of a pipe)` : ''}`; };

  // putting something on: whatever was there goes in the pack, or at your feet if there's no room
  function wear(it) {
    const I = ITEMS[it.k], was = me.worn[I.slot];
    if (I.slot === 'back') {
      const got = remove(me.pack, it.id); if (!changeBack(me.pack, it.k)) { me.pack.items.push(got); say('What you\'re carrying won\'t go in that.'); return; }
    } else remove(me.pack, it.id);
    me.worn[I.slot] = it.k; if (was && !add(me.pack, was)) drop(was, 1);
    sound('wear'); me.onWear?.(); say(describe(it.k)); draw();
  }
  // straight on from the ground, without having to fit it in the pack first
  function wearFrom(i, k) {
    const I = ITEMS[k], was = me.worn[I.slot]; if (I.slot === 'back' && !changeBack(me.pack, k)) { say('What you\'re carrying won\'t go in that.'); return; }
    take(i, true); me.worn[I.slot] = k; if (was && !add(me.pack, was)) drop(was, 1); sound('wear'); me.onWear?.(); say(describe(k)); draw();
  }
  function off(slot) {
    const k = me.worn[slot]; if (!k) return; if (slot === 'back' || slot === 'hand') { say(slot === 'back' ? 'You need something to carry it all in.' : 'Not out here with empty hands. Swap it for something else.'); return; }
    if (!add(me.pack, k)) { say('There\'s no room to put it.'); return; } me.worn[slot] = null; sound('wear'); me.onWear?.(); draw();
  }
  function act(it) { const I = ITEMS[it.k]; if (I.slot) wear(it); else if (I.use) { if (use(it.k)) { it.n--; if (it.n <= 0) remove(me.pack, it.id); } draw(); } else say(describe(it.k)); }

  function draw() {
    if (!on) return; C = Math.max(30, Math.min(48, Math.floor((innerWidth - 40) / Math.max(7, me.pack.w)), Math.floor((innerHeight - 190) / me.pack.h))); root.style.setProperty('--c', C + 'px');
    $('.nm').textContent = ITEMS[me.worn.back].name.replace(/^an? /, '').replace(/^./, (q) => q.toUpperCase()); grid.style.width = me.pack.w * C + 'px'; grid.style.height = me.pack.h * C + 'px'; grid.innerHTML = '';
    for (const it of me.pack.items) {
      if (held && held.it.id === it.id) continue; const e = pictured(it.k, it.r, it.n); e.style.left = it.x * C + 'px'; e.style.top = it.y * C + 'px'; grid.append(e);
      e.addEventListener('pointerenter', () => { if (!held) say(describe(it.k)); }); e.addEventListener('pointerdown', (ev) => grab(ev, it));
    }
    slots.innerHTML = ''; for (const [s, label] of SLOTS) { const k = me.worn[s], b = el('slot', '', slots); b.dataset.slot = s; el('sl', label, b); if (k) { const S = shapeOf(k), m = Math.min(1, 2.5 / S.w, 1.3 / S.h); const e = pictured(k, 0, 1); e.style.width = S.w * C * m + 'px'; e.style.height = S.h * C * m + 'px'; b.append(e); b.addEventListener('pointerenter', () => { if (!held) say(describe(k)); }); b.addEventListener('dblclick', () => off(s)); } else el('none', 'Nothing', b); }
    const loud = Math.round(worn.loud(me.worn) * 100), hurt = Math.round(worn.take(me.worn) * 100); el('sum', `Your steps: ${loud}% as loud. Blows hurt ${hurt}%.`, slots);
    reach(true);
  }
  function reach(force) {
    const n = near(), key = n ? n.name + n.items.join() + n.items.length : ''; if (!force && key === seen) return; seen = key; list.innerHTML = '';
    if (!n) { el('none', 'Nothing lying here.', list); return; }
    el('none', n.name, list); n.items.forEach((k, i) => { const b = document.createElement('button'); b.type = 'button'; const p = pictured(k, 0, 3), S = shapeOf(k), m = Math.min(1, 40 / (Math.max(S.w, S.h) * C)); p.style.width = S.w * C * m + 'px'; p.style.height = S.h * C * m + 'px'; const h = el('pic', '', b); h.append(p); b.append(ITEMS[k].name.replace(/^an? /, '')); b.classList.toggle('no', !canFit(me.pack, k)); b.addEventListener('click', () => { if (!canFit(me.pack, k)) { say('No room for that as things are. Shift something, or tidy.'); return; } take(i); draw(); }); b.addEventListener('pointerenter', () => { if (!held) say(describe(k)); }); const row = el('row', '', list); row.append(b); if (ITEMS[k].slot) { const w = document.createElement('button'); w.type = 'button'; w.className = 'wear'; w.textContent = ITEMS[k].slot === 'hand' ? 'Hold' : 'Wear'; w.setAttribute('aria-label', `${w.textContent} the ${ITEMS[k].name.replace(/^an? /, '')}`); w.addEventListener('click', () => wearFrom(i, k)); row.append(w); } });
  }

  // ---------- picking up and putting down ----------
  function grab(ev, it) {
    if (ev.button) return; ev.preventDefault();
    const b = grid.getBoundingClientRect(); held = { it, r: it.r, gx: Math.floor((ev.clientX - b.left) / C) - it.x, gy: Math.floor((ev.clientY - b.top) / C) - it.y, x: ev.clientX, y: ev.clientY, ghost: null, moved: false }; ghost(); draw(); hover();
  }
  const ghost = () => { held.ghost?.remove(); held.ghost = pictured(held.it.k, held.r, held.it.n); held.ghost.classList.add('held'); root.append(held.ghost); };
  const cell = () => { const b = grid.getBoundingClientRect(); return [Math.floor((held.x - b.left) / C) - held.gx, Math.floor((held.y - b.top) / C) - held.gy]; };
  const over = (q) => { const b = q.getBoundingClientRect(); return held.x >= b.left && held.x <= b.right && held.y >= b.top && held.y <= b.bottom; };
  function hover() {
    held.ghost.style.left = held.x - (held.gx + 0.5) * C + 'px'; held.ghost.style.top = held.y - (held.gy + 0.5) * C + 'px'; grid.querySelectorAll('.can').forEach((e) => e.remove()); if (!over(grid)) return;
    const [x, y] = cell(), ok = fits(me.pack, held.it.k, x, y, held.r, held.it.id); for (const [a, b] of shapeOf(held.it.k, held.r).cells) if (x + a >= 0 && y + b >= 0 && x + a < me.pack.w && y + b < me.pack.h) { const e = el('can' + (ok ? '' : ' bad'), '', grid); e.style.left = (x + a) * C + 'px'; e.style.top = (y + b) * C + 'px'; }
  }
  const cancel = () => { if (!held) return; held.ghost?.remove(); held = null; draw(); };
  function turn() { if (!held) return; const S = shapeOf(held.it.k, held.r); held.r = (held.r + 1) & 3; [held.gx, held.gy] = [Math.max(0, S.h - 1 - held.gy), held.gx]; ghost(); hover(); sound('move'); }
  root.addEventListener('pointermove', (ev) => { if (!held) return; if (Math.hypot(ev.clientX - held.x, ev.clientY - held.y) > 2) { held.moved = true; } held.x = ev.clientX; held.y = ev.clientY; hover(); });
  root.addEventListener('wheel', () => turn(), { passive: true });
  root.addEventListener('pointerup', (ev) => {
    if (!held) return; const h = held; let said = null;
    // two quick taps without dragging wears it or uses it
    if (!h.moved) { const now = ev.timeStamp, twice = tap.id === h.it.id && now - tap.at < 400; tap = twice ? { id: 0, at: 0 } : { id: h.it.id, at: now }; h.ghost.remove(); held = null; if (twice) act(h.it); else draw(); return; }
    if (over(grid)) { const [x, y] = cell(); if (place(me.pack, h.it.id, x, y, h.r)) sound('move'); else said = 'It doesn\'t go there.'; }
    else { const s = [...slots.querySelectorAll('.slot')].find(over); if (s) { if (ITEMS[h.it.k].slot === s.dataset.slot) { h.ghost.remove(); held = null; wear(h.it); return; } said = 'That doesn\'t go there.'; } else if (!over($('.pk'))) { remove(me.pack, h.it.id); drop(h.it.k, h.it.n); sound('drop'); } }
    h.ghost.remove(); held = null; draw(); if (said) say(said);
  });
  root.addEventListener('pointercancel', cancel);
  $('.tidy').addEventListener('click', () => { say(tidy(me.pack) ? '' : 'It\'s as tidy as it gets.'); sound('move'); draw(); });
  addEventListener('resize', draw);
  return { get on() { return on; }, open(v) { on = v; root.classList.toggle('on', v); if (v) { say(''); draw(); } else if (held) { held.ghost?.remove(); held = null; } }, refresh: draw, turn, step() { if (on && !held) reach(false); } };
}
