import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, anyone, DEFAULTS, CHOICES, PARTS } from '../js/looks.js';
test('a look survives being sent and read back', () => { for (let i = 0; i < 200; i++) { const a = anyone(), b = decode(encode(a.kind, a.look)); assert.deepEqual(b, a); } });
test('an old choice, or nonsense from the network, gives a proper look', () => {
  assert.deepEqual(decode('hood'), { kind: 'hood', look: DEFAULTS.hood });
  for (const bad of [undefined, null, '', 'x:1.2', 'cap:99.-1.a..1e9', 'cap:' + '9'.repeat(500), { a: 1 }]) { const d = decode(bad); for (const p of PARTS) assert.ok(CHOICES[p][d.look[p]]); }
  assert.notEqual(decode('cap:0.0.0.0').look.head, 0, 'the jacket has no hood');
});
