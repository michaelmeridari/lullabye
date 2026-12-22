// Everything you can carry, its shape in a pack, and packs themselves: a grid you fit things into, turning them as
// you need. No drawing in here (packui.js does the screen, gear.js the models).
//   ITEMS[kind]: { name, shape, slot?, stack?, use?, note, ... }
//   const p = createPack('satchel')          { back, w, h, items: [{ id, k, x, y, r, n }] }
//   add(p, kind, n) → how many went in       count(p, kind)     take(p, kind, n) → how many came out
//   canFit(p, kind)   fits(p, kind, x, y, r, ignoreId)   place(p, id, x, y, r)   tidy(p)   changeBack(p, kind)
export const ITEMS = {
  // what the town lives on
  food:     { name: 'food', shape: ['#'], note: 'For you, or the town\'s store. Eat it when you\'re hungry.', use: 'eat' },
  supplies: { name: 'supplies', shape: ['##'], note: 'What the town buys, builds and mends with.' },
  bandage:  { name: 'a bandage', shape: ['#'], note: 'Two seconds standing still: 30 health. (B)', use: 'bandage' },
  stones:   { name: 'throwing stones', shape: ['#'], stack: 3, note: 'A noise somewhere else. (G)' },
  // weapons. dmg, speed: share of the pipe's; reach likewise; noise: how loud your blows are; guard: how much a block costs you
  pipe:     { name: 'a length of pipe', shape: ['###'], slot: 'hand', dmg: 1, speed: 1, reach: 1, noise: 1, guard: 1, len: 0.675, note: 'Does everything, nothing best.' },
  knife:    { name: 'a kitchen knife', shape: ['##'], slot: 'hand', dmg: 0.6, speed: 1.4, reach: 0.8, noise: 0.45, guard: 1.5, back: 5, len: 0.32, note: 'Quick and quiet. From behind, on one that hasn\'t noticed you, it only takes one.' },
  crowbar:  { name: 'a crowbar', shape: ['###', '#..'], slot: 'hand', dmg: 1.1, speed: 0.95, reach: 1, noise: 1, guard: 0.7, pry: 1.5, len: 0.7, note: 'Blocks well, and gets into things half as fast again.' },
  axe:      { name: 'a fire axe', shape: ['###', '##.'], slot: 'hand', dmg: 1.45, speed: 0.9, reach: 1.05, noise: 1.15, guard: 1, len: 0.68, note: 'Takes things off them.' },
  sledge:   { name: 'a sledgehammer', shape: ['###', '.#.', '.#.'], slot: 'hand', dmg: 2.1, speed: 0.62, reach: 1.15, noise: 1.6, guard: 0.85, len: 0.88, note: 'Slow, and they\'ll hear it in the next field. Not much gets up again.' },
  // worn. take: share of a shambler's damage you still feel; loud: how much louder your steps are; slow: your pace
  quilt:    { name: 'a quilted jacket', shape: ['##', '##'], slot: 'body', take: 0.85, loud: 1, slow: 1, note: 'A sixth less hurt, and it makes no sound.' },
  vest:     { name: 'an army vest', shape: ['##', '##', '##'], slot: 'body', take: 0.65, loud: 1.2, slow: 1, note: 'A third less hurt. It creaks.' },
  plate:    { name: 'scrap plates', shape: ['###', '###', '.#.'], slot: 'body', take: 0.45, loud: 1.55, slow: 0.93, note: 'Less than half the hurt. She\'ll hear you coming.' },
  felt:     { name: 'felt overboots', shape: ['##'], slot: 'feet', loud: 0.7, note: 'Your steps carry a third less far.' },
  // on your back
  satchel:  { name: 'a satchel', shape: ['##', '##'], slot: 'back', w: 5, h: 4, loud: 1, note: '5 by 4.' },
  ruck:     { name: 'a rucksack', shape: ['###', '###'], slot: 'back', w: 6, h: 5, loud: 1.05, note: '6 by 5.' },
  frame:    { name: 'a frame pack', shape: ['###', '###', '###'], slot: 'back', w: 7, h: 6, loud: 1.18, note: '7 by 6. Things in it rattle.' },
  // to use
  clock:    { name: 'an alarm clock', shape: ['#'], use: 'clock', note: 'Wind it, put it down, walk away. It rings after 6 seconds.' },
  flask:    { name: 'a flask of tea', shape: ['#', '#'], use: 'flask', note: 'Still warm. 35 sanity, and steadier nerves for a minute.' },
};
export const START = { hand: 'pipe', body: null, back: 'satchel', feet: null };

const turned = new Map();
// the squares a thing covers, turned r quarter turns: [[x, y], ...], and its size
export function shapeOf(k, r = 0) {
  const key = k + (r & 3); if (turned.has(key)) return turned.get(key);
  let rows = ITEMS[k].shape; for (let i = 0; i < (r & 3); i++) rows = Array.from({ length: rows[0].length }, (_, x) => rows.map((q) => q[x]).reverse().join(''));
  const cells = []; rows.forEach((q, y) => [...q].forEach((c, x) => { if (c === '#') cells.push([x, y]); })); const o = { cells, w: rows[0].length, h: rows.length }; turned.set(key, o); return o;
}
export const createPack = (back = 'satchel') => ({ back, w: ITEMS[back].w, h: ITEMS[back].h, items: [], next: 1 });

export function fits(p, k, x, y, r = 0, ignore = 0) {
  const S = shapeOf(k, r); if (x < 0 || y < 0 || x + S.w > p.w || y + S.h > p.h) return false;
  const full = new Set(); for (const it of p.items) if (it.id !== ignore) for (const [a, b] of shapeOf(it.k, it.r).cells) full.add((it.x + a) + (it.y + b) * 64);
  return S.cells.every(([a, b]) => !full.has((x + a) + (y + b) * 64));
}
// the first place it goes, trying it as it lies and then turned
function space(p, k, ignore = 0) {
  for (const r of [0, 1, 2, 3]) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (fits(p, k, x, y, r, ignore)) return { x, y, r };
  return null;
}
export const canFit = (p, k) => !!(ITEMS[k].stack && p.items.some((i) => i.k === k && i.n < ITEMS[k].stack)) || !!space(p, k);
export function add(p, k, n = 1) {
  let done = 0; const max = ITEMS[k].stack || 1;
  for (const it of p.items) while (done < n && it.k === k && it.n < max) { it.n++; done++; }
  while (done < n) { const s = space(p, k); if (!s) break; const m = Math.min(max, n - done); p.items.push({ id: p.next++, k, ...s, n: m }); done += m; }
  return done;
}
export const count = (p, k) => p.items.reduce((a, i) => a + (i.k === k ? i.n : 0), 0);
export function take(p, k, n = 1) {
  let left = n; for (let i = p.items.length - 1; i >= 0 && left > 0; i--) { const it = p.items[i]; if (it.k !== k) continue; const m = Math.min(left, it.n); it.n -= m; left -= m; if (!it.n) p.items.splice(i, 1); }
  return n - left;
}
export function place(p, id, x, y, r) { const it = p.items.find((i) => i.id === id); if (!it || !fits(p, it.k, x, y, r, id)) return false; Object.assign(it, { x, y, r: r & 3 }); return true; }
export const remove = (p, id) => { const i = p.items.findIndex((q) => q.id === id); return i < 0 ? null : p.items.splice(i, 1)[0]; };
// everything out and back in, biggest first. Returns false (and changes nothing) if it won't all go.
export function tidy(p, w = p.w, h = p.h) {
  const q = { w, h, items: [], next: p.next }, size = (i) => shapeOf(i.k).cells.length;
  for (const it of [...p.items].sort((a, b) => size(b) - size(a) || (a.k < b.k ? -1 : 1))) { const s = space(q, it.k); if (!s) return false; q.items.push({ ...it, ...s }); }
  p.items = q.items; p.w = w; p.h = h; return true;
}
// another pack on your back: what's in the old one goes across as it lies if it can, else repacked
export function changeBack(p, back) {
  const { w, h } = ITEMS[back]; if (p.items.every((i) => { const S = shapeOf(i.k, i.r); return i.x + S.w <= w && i.y + S.h <= h; })) { p.w = w; p.h = h; } else if (!tidy(p, w, h)) return false;
  p.back = back; return true;
}
// everything you had on you, as a plain list (it lies where you fall). Stones count in threes.
export const spill = (p, worn) => [...p.items.flatMap((i) => (i.k === 'stones' ? ['stones'] : [i.k])), ...Object.values(worn).filter((k) => k && k !== 'pipe' && k !== 'satchel')];
// how loud your steps are, how much a blow hurts, how fast you go, with what you have on
export const worn = {
  loud: (w) => ['body', 'back', 'feet'].reduce((a, s) => a * ((w[s] && ITEMS[w[s]].loud) || 1), 1),
  take: (w) => (w.body && ITEMS[w.body].take) || 1,
  slow: (w) => (w.body && ITEMS[w.body].slow) || 1,
};
