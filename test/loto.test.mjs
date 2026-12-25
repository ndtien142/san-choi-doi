import test from 'node:test';
import assert from 'node:assert/strict';
import { ticket, fullRow, lotoMulti, hash32 } from '../js/group/loto.js';

test('tickets: 9 rows of 5, numbers from their column, no repeats, sorted down', () => {
  for (let s = 1; s < 200; s++) {
    const t = ticket(s), all = t.flat().filter(Boolean);
    assert.ok(t.every((r) => r.filter(Boolean).length === 5));
    assert.equal(new Set(all).size, 45);
    for (let c = 0; c < 9; c++) {
      const col = t.map((r) => r[c]).filter(Boolean);
      assert.ok(col.every((v) => (c === 8 ? v >= 80 && v <= 90 : c === 0 ? v >= 1 && v <= 9 : Math.floor(v / 10) === c)));
      assert.deepEqual(col, [...col].sort((a, b) => a - b));
    }
  }
});

test('online: only a real full row wins, host-only calls', () => {
  let st = lotoMulti.start();
  assert.equal(lotoMulti.act(st, -1, 'call', false), null);
  assert.equal(lotoMulti.act(st, -1, 'kinh', false, { u: 'a', n: 'A' }), null);
  const row = ticket(hash32(st.seed + ':a')).find(Boolean).filter(Boolean);
  st = { ...st, called: row.slice() };
  st = lotoMulti.act(st, -1, 'kinh', false, { u: 'a', n: 'A' });
  assert.ok(st.over && st.winners[0].u === 'a');
  for (let i = 0; i < 90; i++) st = lotoMulti.act({ ...st, over: null }, -1, 'call', true) || st;
  assert.equal(new Set(st.called).size, 90);
  assert.equal(fullRow([[1, 0, 2]], (v) => v === 1), -1);
});
