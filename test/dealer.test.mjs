import test from 'node:test';
import assert from 'node:assert/strict';
import { keygen, layer1, layer2, strip, open, verify } from '../js/net/dealer.js';
import { pack, unpack, modpow, P } from '../js/net/sra.js';

test('pack round-trips and stays 27 characters', () => {
  for (const x of [1n, 2n ** 80n + 7n, P - 1n]) {
    assert.equal(pack(x).length, 27);
    assert.equal(unpack(pack(x)), x);
  }
  assert.equal(unpack('bad'), null);
});

test('encryption commutes', () => {
  const a = keygen(), b = keygen(), m = 12345n;
  assert.equal(modpow(modpow(m, a.e), b.e), modpow(modpow(m, b.e), a.e));
  assert.equal(modpow(modpow(m, a.e), a.d), m);
});

test('a deal gives each player distinct cards only they can read, and verifies after keys', () => {
  const A = keygen(), B = keygen();
  const s1 = layer1(A), s2 = layer2(s1, B);
  const posA = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], posB = posA.map((j) => j + 13);
  const forA = strip(s2, posA, B), forB = strip(s2, posB, A); // each strips the other's positions
  const handA = open(forA, posA, A), handB = open(forB, posB, B);
  assert.equal(handA.length, 13);
  const all = new Set([...handA, ...handB].map((x) => x.c));
  assert.equal(all.size, 26, 'no card dealt twice');
  assert.equal(open(forA, posA, B), null, 'the wrong key reads garbage');
  assert.ok(verify(s2, handA, A.e, B.e));
  const lie = [{ j: handA[0].j, c: handB[0].c }];
  assert.ok(!verify(s2, lie, A.e, B.e), 'a claimed card that was not dealt there fails');
  assert.equal(layer2(s1.slice(0, 51), B), null);
});
