import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, winner, PAIRS } from '../js/group/undercover.js';

test('deal: spy and blank counts, two different words', () => {
  for (let n = 3; n <= 16; n++) for (const blank of [false, true]) {
    const { roles, words } = deal(n, blank);
    assert.equal(roles.filter((r) => r === 'gian').length, n >= 7 ? 2 : 1);
    assert.equal(roles.filter((r) => r === 'trang').length, blank && n >= 5 ? 1 : 0);
    assert.notEqual(words.dan, words.gian);
  }
  assert.ok(PAIRS.every(([a, b]) => a !== b));
});

test('winner: dân when spies are out, spies when they match dân', () => {
  const r = ['dan', 'dan', 'dan', 'gian'];
  assert.equal(winner(r, [true, true, true, true]), null);
  assert.equal(winner(r, [true, true, true, false]), 'dan');
  assert.equal(winner(r, [true, false, false, true]), 'gian');
});
