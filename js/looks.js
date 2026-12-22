// What a survivor can look like: the choices, and a short code for one of them ('hood:0.2.1.0.3.1.1.0.0') that is
// kept in the browser and sent to the others. Muted on purpose: people are told apart by their outline first.
// No drawing in here (people.js does that).
export const CHOICES = {
  coat:  [['Olive', 0x4b4d3a], ['Faded blue', 0x3d4a58], ['Brown', 0x4e3f30], ['Grey', 0x4c4c4a], ['Rust', 0x5e3a2a], ['Bottle green', 0x2f4238], ['Plum', 0x4a3444], ['Sand', 0x6e6248]],
  scarf: [['Brick', 0x7a3d30], ['Straw', 0x8c8468], ['Mustard', 0x86692c], ['Slate', 0x46566a], ['Moss', 0x50603c], ['Bone', 0xa49c88], ['Heather', 0x6c5068], ['Black', 0x2a2826]],
  legs:  [['Dun', 0x3a352e], ['Grey', 0x45403a], ['Navy', 0x2c3440], ['Moss', 0x3a4030], ['Tan', 0x5c4c36]],
  head:  [['Hood up'], ['Fur hat'], ['Knitted hat'], ['Flat cap'], ['Headscarf'], ['Bare head']],
  hat:   [['Brick', 0x7a3d30], ['Straw', 0x8c8468], ['Mustard', 0x86692c], ['Slate', 0x46566a], ['Moss', 0x50603c], ['Bone', 0xa49c88], ['Heather', 0x6c5068], ['Black', 0x2a2826]],
  skin:  [['', 0xc09a80], ['', 0xb08f76], ['', 0xa5866c], ['', 0x8c6a4e], ['', 0x6a4c38], ['', 0x4a3428]],
  hair:  [['Black', 0x1c1816], ['Dark brown', 0x3e2c1e], ['Brown', 0x5e432c], ['Red', 0x6e3a20], ['Fair', 0x94784c], ['Grey', 0x8a867e]],
  style: [['Cropped'], ['Long'], ['Tied back']],
  beard: [['None'], ['Stubble'], ['Beard']],
};
export const PARTS = Object.keys(CHOICES);
export const DEFAULTS = { hood: { coat: 0, scarf: 0, legs: 0, head: 0, hat: 3, skin: 2, hair: 0, style: 0, beard: 1 }, cap: { coat: 1, scarf: 1, legs: 1, head: 1, hat: 0, skin: 1, hair: 1, style: 0, beard: 0 } };
// only the parka has a hood to put up
export const allowed = (kind, part, i) => !(part === 'head' && i === 0 && kind !== 'hood');
export const encode = (kind, L) => `${kind}:${PARTS.map((p) => L[p]).join('.')}`;
export function decode(code, fallback = 'cap') {               // anything odd in it (it comes over the network) becomes the default
  const [k, rest = ''] = String(code || '').slice(0, 60).split(':'), kind = DEFAULTS[k] ? k : fallback, L = { ...DEFAULTS[kind] }, v = rest.split('.');
  PARTS.forEach((p, i) => { const n = Number(v[i]); if (v[i] !== undefined && v[i] !== '' && Number.isInteger(n) && n >= 0 && n < CHOICES[p].length && allowed(kind, p, n)) L[p] = n; });
  return { kind, look: L };
}
export function anyone(rand = Math.random) {
  const kind = rand() < 0.5 ? 'hood' : 'cap', L = {}; for (const p of PARTS) { let i; do i = Math.floor(rand() * CHOICES[p].length); while (!allowed(kind, p, i)); L[p] = i; } if (kind === 'hood' && rand() < 0.4) L.head = 0; if (L.beard === 2 && rand() < 0.4) L.beard = 0;
  return { kind, look: L };
}
export const colour = (L, part) => CHOICES[part][L[part]][1];
