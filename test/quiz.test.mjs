import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK } from '../js/group/quiz-bank.js';
import { quizMulti, optOrder } from '../js/group/quiz.js';

test('bank: 4 distinct options per question, stable shuffled order', () => {
  for (const [i, q] of BANK.entries()) {
    assert.equal(q.length, 6); assert.equal(new Set(q.slice(2)).size, 4, q[1]);
    assert.deepEqual([...optOrder(i)].sort(), [0, 1, 2, 3]); assert.deepEqual(optOrder(i), optOrder(i));
  }
});

test('online: one answer each, right answers score, host moves on, game ends', () => {
  let st = quizMulti.start();
  st = quizMulti.act(st, -1, 'a0', false, { u: 'a', n: 'A' });
  st = quizMulti.act(st, -1, 'a2', false, { u: 'b', n: 'B' });
  assert.equal(quizMulti.act(st, -1, 'a1', false, { u: 'a', n: 'A' }), null, 'no second answer');
  assert.equal(quizMulti.act(st, -1, 'next', false), null, 'only the host moves on');
  st = quizMulti.act(st, -1, 'next', true);
  assert.ok(st.score.a >= 500 && !st.score.b);
  while (!st.over) st = quizMulti.act(st, -1, 'next', true);
  assert.equal(st.names[0], 'A');
});
