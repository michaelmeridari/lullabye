// What a survivor gains by staying alive, and everything a death takes with it. Nobody spends points: you get better
// at what you do out there. It belongs to this one person, and the next starts with none of it.
//   newLife() → L       L.t seconds alive outside, L.at place reached, L.nerve / feet / legs / hands 0..1
//   outside(L, dt, dist)   stepped(L, gait)   searched(L)      each returns something to say, or null
//   reach(L, z)            a place seen for the first time (a patch on the coat), or null
//   effect(L) → { drain, loud, speed, search }     marks(L) → short code others draw on your coat     load(s)
//   epitaph(L) → what goes under your name
export const SKILLS = {
  nerve: { full: 1800, name: 'Nerves', says: ['Your hands are steadier than they were.', 'It takes more to rattle you now.', 'You\'ve seen all of it. You keep walking.'], end: 'steady nerves' },
  feet: { full: 1100, name: 'Feet', says: ['You\'re learning where to put your feet.', 'You make less noise than you used to.', 'You move like you were never there.'], end: 'quiet feet' },
  legs: { full: 700, name: 'Legs', says: ['Your legs are getting used to running.', 'You\'re quicker than you were.', 'Not much out here can catch you now.'], end: 'quick legs' },
  hands: { full: 32, name: 'Hands', says: ['You know what a drawer sounds like when it\'s empty.', 'You search faster than you did.', 'Your hands find things before you do.'], end: 'clever hands' },
};
export const PLACES = [['o', -105, 'the checkpoint'], ['w', -186, 'the far side of the woods'], ['f', -246, 'the works'], ['m', -330, 'the marsh'], ['g', -386, 'the second town\'s gate']];
const DAY = 1440, num = (x, hi) => (Number.isFinite(x) ? Math.max(0, Math.min(hi, x)) : 0);
export const newLife = () => ({ t: 0, at: 0, nerve: 0, feet: 0, legs: 0, hands: 0 });
export function load(s) { let q; try { q = JSON.parse(s); } catch { q = null; } const L = newLife(); if (q && typeof q === 'object') { L.t = num(q.t, 1e7); L.at = Math.floor(num(q.at, PLACES.length)); for (const k in SKILLS) L[k] = num(q[k], 1); } return L; }
export const level = (x) => (x >= 1 ? 3 : x >= 0.66 ? 2 : x >= 0.33 ? 1 : 0);
function gain(L, k, n) { const was = level(L[k]); L[k] = Math.min(1, L[k] + n / SKILLS[k].full); const now = level(L[k]); return now > was ? SKILLS[k].says[now - 1] : null; }
export function outside(L, dt, dist) { L.t += dt; return gain(L, 'nerve', dt * (1 + Math.min(1, dist / 300))); }      // (further out teaches you faster)
export const stepped = (L, gait) => (gait === 'sprint' ? gain(L, 'legs', 1) : gain(L, 'feet', gait === 'crouch' ? 1 : 0.4));
export const searched = (L) => gain(L, 'hands', 1);
export function reach(L, z) { const p = PLACES[L.at]; if (!p || z > p[1]) return null; L.at++; return p[2]; }
export const effect = (L) => ({ drain: 1 - 0.35 * L.nerve, loud: 1 - 0.35 * L.feet, speed: 1 + 0.12 * L.legs, search: 1 + 0.5 * L.hands });
export const days = (L) => Math.min(9, Math.floor(L.t / DAY));
export const marks = (L) => PLACES.slice(0, L.at).map((p) => p[0]).join('') + days(L);
export function epitaph(L) {
  const m = Math.floor(L.t / 60), h = Math.floor(m / 60), long = m < 1 ? 'hardly a minute' : h ? `${h} hour${h > 1 ? 's' : ''}${m % 60 ? ` and ${m % 60} minutes` : ''}` : `${m} minute${m > 1 ? 's' : ''}`;
  const had = Object.keys(SKILLS).filter((k) => level(L[k]) > 0).map((k) => SKILLS[k].end), list = had.length > 1 ? `${had.slice(0, -1).join(', ')} and ${had[had.length - 1]}` : had[0];
  return `Lasted ${long} out there.${L.at ? ` Got as far as ${PLACES[L.at - 1][2]}.` : ''}${list ? ` Had ${list}. All gone now.` : ''}`;
}

// ---------- what a death costs everyone else ----------
export const DEATH = { wait: 75, alone: 20, bellEvery: 20, bellCarries: 150, meal: 4, kit: 2, rises: 0.6, riseAfter: [85, 150], pickEvery: 360, pickShare: 0.2 };
// the newcomer: fed and fitted out from the stores, if there's anything in them
export function arrival(food, stock) { const ate = Math.min(DEATH.meal, Math.floor(Math.max(0, food))), kit = stock >= DEATH.kit; return { ate, kit, hunger: 30 + ate * 11, sanity: 60, health: 85 }; }
// what's left of a pack that's been lying out: every so often something has been at it
export function picked(items, rand = Math.random) { const l = [...items]; for (let n = Math.ceil(l.length * DEATH.pickShare); n > 0 && l.length; n--) l.splice(Math.floor(rand() * l.length), 1); return l; }
