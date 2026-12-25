import test from 'node:test';
import assert from 'node:assert/strict';
import { dealRoles, dawn, winner, wolvesFor } from '../js/group/werewolf.js';

test('roles: wolf count by size, extras only when big enough', () => {
  const all = { tientri: true, baove: true, phuthuy: true, thosan: true };
  for (let n = 5; n <= 18; n++) {
    const r = dealRoles(n, all);
    assert.equal(r.length, n); assert.equal(r.filter((x) => x === 'soi').length, wolvesFor(n));
    assert.equal(r.includes('thosan'), n >= 9); assert.equal(r.includes('phuthuy'), n >= 8);
  }
});

test('dawn and winner', () => {
  assert.deepEqual(dawn({ bite: 2, guard: 2, heal: false, poison: -1 }), []);
  assert.deepEqual(dawn({ bite: 2, guard: 1, heal: true, poison: 3 }), [3]);
  assert.deepEqual(dawn({ bite: 2, guard: 1, heal: false, poison: 2 }), [2]);
  const r = ['soi', 'dan', 'dan', 'soi', 'dan'];
  assert.equal(winner(r, [true, true, true, true, true]), null);
  assert.equal(winner(r, [true, true, false, true, false]), 'soi');
  assert.equal(winner(r, [false, true, true, false, true]), 'dan');
});
