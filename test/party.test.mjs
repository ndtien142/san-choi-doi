import test from 'node:test';
import assert from 'node:assert/strict';
import { DECKS, PENALTY, fill } from '../js/party/decks.js';
import { draw, pool } from '../js/party/ui.js';

test('every card fills to plain text with no placeholder left', () => {
  for (const [id, D] of Object.entries(DECKS)) {
    for (const [k, kind] of Object.entries(D.kinds)) {
      assert.ok(kind.cards.length >= 20, `${id}/${k} has enough cards`);
      for (const [lvl, text] of kind.cards) {
        assert.ok(lvl >= 1 && lvl <= D.levels.length, `${id}: level ${lvl}`);
        for (const p of Object.values(PENALTY)) {
          const out = fill(text, { A: 'An', B: 'Bình', pen: p.x });
          assert.ok(!/[{}]/.test(out), `${id}: ${out}`);
        }
      }
    }
  }
});

test('a pile deals every card once before repeating', () => {
  const D = DECKS.party;
  const st = { seed: 42, level: 3, custom: {}, piles: {} };
  const n = pool(D, 't', 3).length;
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const r = draw(st, D, 't');
    st.piles = r.piles;
    assert.ok(!seen.has(r.text), 'no repeat inside one pass');
    seen.add(r.text);
  }
  assert.equal(seen.size, n);
  assert.ok(draw(st, D, 't').text, 'refills after the pile runs out');
});

test('levels filter cards and custom cards join the pile', () => {
  const D = DECKS.couple;
  const l1 = pool(D, 'd', 1), l3 = pool(D, 'd', 3);
  assert.ok(l1.length < l3.length);
  assert.ok(!l1.some((t) => t.includes('nụ hôn đầu')), 'level 3 cards stay out of level 1');
  assert.equal(pool(D, 'd', 1, ['Lá riêng']).length, l1.length + 1);
});
