import test from 'node:test';
import assert from 'node:assert/strict';
import tienlen, { classify, beats, combos } from '../js/games/tienlen.js';
import bacay, { strength } from '../js/games/bacay.js';
import nxx, { score, totals } from '../js/games/namxucxac.js';
import baucua, { payout } from '../js/games/baucua.js';
import caro, { botMove as caroBot, N } from '../js/games/caro.js';
import bonlien, { botMove as c4Bot } from '../js/games/bonlien.js';

// card id from rank index and suit: rank 0 = 3 ... 12 = 2, suit 0..3 = ♠ ♣ ♦ ♥
const C = (r, s) => r * 4 + s;

test('Tiến Lên combos', () => {
  assert.equal(classify([C(0, 0), C(1, 2), C(2, 1)]).type, 'straight');
  assert.equal(classify([C(10, 0), C(11, 0), C(12, 0)]), null, 'no 2 in a straight');
  assert.equal(classify([C(3, 0), C(3, 1), C(4, 0), C(4, 2), C(5, 1), C(5, 3)]).type, 'dthong');
  assert.equal(classify([C(3, 0), C(3, 1), C(5, 0), C(5, 2), C(6, 1), C(6, 3)]), null);
  assert.equal(classify([C(7, 0), C(7, 1), C(7, 2), C(7, 3)]).type, 'quad');
  assert.equal(classify([C(7, 0), C(8, 1)]), null);
});

test('Tiến Lên beating and chopping', () => {
  const k = (...cs) => classify(cs);
  assert.ok(beats(k(C(5, 3)), k(C(5, 2))), 'same rank, higher suit');
  assert.ok(!beats(k(C(5, 0)), k(C(5, 2))));
  assert.ok(!beats(k(C(5, 0), C(5, 1)), k(C(6, 0))), 'pair does not beat a single');
  const two = k(C(12, 0));
  const dt3 = k(C(3, 0), C(3, 1), C(4, 0), C(4, 1), C(5, 0), C(5, 1));
  const quad = k(C(2, 0), C(2, 1), C(2, 2), C(2, 3));
  const dt4 = k(C(3, 0), C(3, 1), C(4, 0), C(4, 1), C(5, 0), C(5, 1), C(6, 0), C(6, 1));
  const pair2 = k(C(12, 0), C(12, 3));
  assert.ok(beats(dt3, two));
  assert.ok(!beats(dt3, pair2));
  assert.ok(beats(quad, two) && beats(quad, pair2) && beats(quad, dt3));
  assert.ok(beats(dt4, quad) && beats(dt4, pair2) && beats(dt4, dt3));
  assert.ok(!beats(quad, k(C(6, 0))), 'tứ quý does not chop a plain single');
});

test('Tiến Lên combo search finds straights and đôi thông', () => {
  const hand = [C(0, 0), C(1, 0), C(2, 0), C(2, 1), C(3, 0), C(3, 1), C(4, 0), C(4, 1)];
  const types = new Set(combos(hand).map((cs) => classify(cs)?.type));
  for (const t of ['single', 'pair', 'straight', 'dthong']) assert.ok(types.has(t), t);
});

test('Ba Cây scoring', () => {
  assert.equal(strength([C(11, 0), C(6, 0), C(7, 0)]), 0, 'A + 9 + 10 = 10 -> 0');
  assert.equal(strength([C(4, 0), C(5, 0), C(1, 0)]), 9, '7 + 8 + 4 = 19');
  assert.equal(strength([C(8, 0), C(9, 1), C(10, 2)]), 10, 'ba tây');
  assert.equal(strength([C(12, 0), C(11, 1), C(4, 0)]), 0, '2 + 1 + 7 = 10');
});

test('Năm Xúc Xắc scoring', () => {
  assert.equal(score('fh', [2, 2, 3, 3, 3]), 25);
  assert.equal(score('fh', [3, 3, 3, 3, 3]), 0);
  assert.equal(score('ss', [1, 3, 2, 4, 6]), 30);
  assert.equal(score('ls', [2, 3, 4, 5, 6]), 40);
  assert.equal(score('k4', [5, 5, 5, 5, 1]), 21);
  assert.equal(score('c6', [6, 6, 1, 6, 2]), 18);
  assert.equal(score('y', [4, 4, 4, 4, 4]), 50);
  assert.equal(score('td', [1, 2, 3, 4, 6]), 16);
  assert.equal(totals({ c1: 3, c2: 6, c3: 9, c4: 12, c5: 15, c6: 18 }).all, 63 + 35);
});

test('Bầu Cua payout', () => {
  // symbols: 0 bầu, 1 cua, 2 tôm, 3 cá, 4 gà, 5 nai
  assert.equal(payout([2, 0, 0, 0, 0, 0], [0, 0, 3]), 4, 'two bầu pay twice');
  assert.equal(payout([0, 3, 0, 0, 0, 1], [0, 2, 4]), -4);
  assert.equal(payout([1, 1, 0, 0, 0, 0], [1, 5, 5]), 0);
});

test('Bốn Liền bot takes a win and blocks a loss', () => {
  const b = Array(42).fill(-1);
  for (const c of [0, 1, 2]) b[35 + c] = 1; // bottom row, seat 1 threatens column 3
  assert.equal(c4Bot(b, 1), 3, 'wins');
  assert.equal(c4Bot(b, 0), 3, 'blocks');
});

test('Caro bot completes five and blocks an open four', () => {
  const b = Array(N * N).fill(-1);
  for (let c = 3; c < 7; c++) b[7 * N + c] = 0;
  assert.ok([7 * N + 2, 7 * N + 7].includes(caroBot(b, 0)));
  assert.ok([7 * N + 2, 7 * N + 7].includes(caroBot(b, 1)));
});

// Bot against bot: every action legal, every game ends.
for (const G of [tienlen, bacay, nxx, baucua, caro, bonlien]) {
  test(`${G.name}: bots finish 60 games with only legal moves`, () => {
    for (let g = 0; g < 60; g++) {
      let st = G.init(1000 + g * 7919);
      for (let step = 0; step < 5000 && !st.over; step++) {
        const a = st.pause ? 'next' : G.bot(st);
        const n = G.act(st, a);
        assert.ok(n, `${G.id} game ${g} step ${step}: illegal ${a}`);
        st = n;
      }
      assert.ok(st.over, `${G.id} game ${g} did not end`);
      assert.ok([-1, 0, 1].includes(st.over.win));
      G.view(st, { me: 0, mode: 'bot', names: ['A', 'B'], canAct: true }); // renders without throwing
    }
  });
}

test('illegal actions are refused', () => {
  const st = tienlen.init(5);
  assert.equal(tienlen.act(st, 'pass'), null, 'cannot pass on an empty table');
  assert.equal(tienlen.act(st, 'P' + st.hands[1 - st.turn][0]), null, 'cannot play the other hand');
  const y = nxx.init(3);
  assert.equal(nxx.act(y, 'k:c1'), null, 'must roll first');
  const bc = baucua.init(2);
  assert.equal(baucua.act(bc, 'roll'), null, 'house waits for bets');
  const c = caro.act(caro.init(1), 'p0');
  assert.equal(caro.act(c, 'p0'), null, 'occupied cell');
});
