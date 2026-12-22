// Which key does what, and changing it. The rest of the game only knows each action by its first key ('f' is "use"
// whatever you've bound it to): what you press is translated here on the way in.
//   const B = createBindings(saved)        saved: { action: token } or null
//   B.canon(token) → the game's own token for it, or '' if that key does nothing now
//   B.bind(id, token) → { ok, swapped? } or { why }     B.reset()     B.save()     B.label(id)     B.text(s)  keys named in a line, as bound
//   tokenOf(event)      nameOf(token)
export const ACTIONS = [
  ['forward', 'Walk forward', 'w'], ['back', 'Walk back', 's'], ['left', 'Step left', 'a'], ['right', 'Step right', 'd'], ['sprint', 'Sprint (loud)', 'shift'], ['crouch', 'Crouch (quiet)', 'c'], ['jump', 'Jump', ' '],
  ['peekl', 'Peek left', 'q'], ['peekr', 'Peek right', 'e'], ['attack', 'Attack (hold: heavy)', 'mouse0'], ['block', 'Block', 'mouse2'], ['swap', 'Swap weapon', 'z'], ['stone', 'Throw a stone', 'g'],
  ['use', 'Use, search, wind', 'f'], ['take', 'Take one from a store', 't'], ['mend', 'Mend a gate; turn in pack', 'r'], ['bandage', 'Bandage', 'b'], ['pack', 'Your pack', 'tab'], ['light', 'Lantern or torch', 'x'], ['hand', 'Look at your hand', 'h'], ['zoom', 'Look closer', 'v'],
  ['rings', 'Noise rings', 'n'], ['stats', 'Numbers', 'o'], ['checks', 'Co-op checklist', 'l'],
];
const NAMES = { ' ': 'Space', mouse0: 'Left click', mouse1: 'Middle click', mouse2: 'Right click', mouse3: 'Mouse 4', mouse4: 'Mouse 5', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', shift: 'Shift', tab: 'Tab', enter: 'Enter', capslock: 'Caps' };
export const nameOf = (t) => (t ? NAMES[t] || (t.length === 1 ? t.toUpperCase() : t[0].toUpperCase() + t.slice(1)) : 'none');
export const tokenOf = (e) => (e.type.startsWith('mouse') ? 'mouse' + e.button : /^Digit\d$/.test(e.code) ? e.code[5] : e.key.toLowerCase());
const NO = { escape: 'Esc is always the menu.', control: 'Not Ctrl: with W it would close the page.', meta: 'That one belongs to your computer.', alt: 'That one belongs to your browser.', altgraph: 'That one belongs to your browser.' };

export function createBindings(saved) {
  const own = Object.fromEntries(ACTIONS.map(([id, , t]) => [id, t])), B = { ...own }; let from;
  if (saved) for (const id in own) if (typeof saved[id] === 'string') B[id] = saved[id];
  const index = () => { from = new Map(); for (const id in B) if (B[id]) from.set(B[id], own[id]); }; index();
  const firsts = new Map(ACTIONS.map(([id, , t]) => [t, id]));
  return {
    get: (id) => B[id], label: (id) => nameOf(B[id]),
    canon: (t) => (from.has(t) ? from.get(t) : firsts.has(t) ? '' : t),
    bind(id, t) { const k = t.toLowerCase(); if (NO[k] || /^f\d+$/.test(k)) return { why: NO[k] || 'The function keys belong to your browser.' }; const other = Object.keys(B).find((q) => q !== id && B[q] === k); if (other) B[other] = B[id]; B[id] = k; index(); return { ok: true, swapped: other || null }; },
    reset() { Object.assign(B, own); index(); },
    save: () => { const o = {}; for (const id in B) if (B[id] !== own[id]) o[id] = B[id]; return o; },
    text: (s) => (typeof s !== 'string' || /wakes in|^Fallen/.test(s) ? s : s.replace(/(?<![\w'.])(F|T|G|B|X|H|Z|R|V|C|N|O|L|Tab|Shift)(?![\w'])/g, (m) => { const id = firsts.get(m.toLowerCase()); return id && B[id] !== own[id] ? nameOf(B[id]) : m; })),
  };
}
