// One mental-poker deal, as pure steps over packed strings (see sra.js for the idea).
import { keygen, encode, decode, enc, pack, unpack, secretShuffle } from './sra.js';

export { keygen };

// Seat 0: encrypt every card with its key and shuffle.
export const layer1 = (k) => secretShuffle(Array.from({ length: 52 }, (_, i) => pack(enc(encode(i), k.e))));

// Seat 1: encrypt seat 0's list again and shuffle. Returns null if the list is malformed.
export function layer2(list1, k) {
  const xs = readList(list1, 52);
  if (!xs || new Set(list1).size !== 52) return null;
  return secretShuffle(xs.map((x) => pack(enc(x, k.e))));
}

// Strip this player's layer from the cards at the other player's positions (published).
export function strip(list2, positions, k) {
  const xs = readList(list2, 52);
  return xs ? positions.map((j) => pack(enc(xs[j], k.d))) : null;
}

// Strip the last layer from what the other player published for my positions (kept private).
export function open(partial, positions, k) {
  const xs = readList(partial, positions.length);
  if (!xs) return null;
  const cards = xs.map((x) => decode(enc(x, k.d)));
  return cards.every((c) => c >= 0) && new Set(cards).size === cards.length ? positions.map((j, i) => ({ j, c: cards[i] })) : null;
}

// After both keys are public: does each claimed card sit at its claimed position?
export function verify(list2, claims, e0, e1) {
  const xs = readList(list2, 52);
  if (!xs) return false;
  return claims.every(({ j, c }) => Number.isInteger(j) && j >= 0 && j < 52 && c >= 0 && c < 52 && enc(enc(encode(c), e0), e1) === xs[j]);
}

function readList(list, n) {
  if (!Array.isArray(list) || list.length !== n) return null;
  const xs = list.map(unpack);
  return xs.every(Boolean) ? xs : null;
}

export const packKey = (k) => pack(k.e);
export const readKey = (s) => unpack(s);
