// Mental-poker dealing for two players with commutative (SRA / Pohlig-Hellman) encryption.
// E_k(m) = m^e mod P. Encrypting with A then B equals B then A, so:
//   1. seat 0 encrypts all 52 cards and shuffles them in secret;
//   2. seat 1 encrypts that list again and shuffles it in secret;
//   3. to give a card at position j to one player, the OTHER player strips its own layer
//      publicly; the owner strips the last layer privately.
// Neither device ever knows the other's cards. When a deal ends both publish their keys,
// and every card claimed during the deal is checked against the double-encrypted deck.
// shortcut: a 160-bit safe prime keeps the deck inside the 4 KiB presence limit; it stops casual
// peeking, not a determined attacker with hours of compute. Use a real server for stakes.
export const P = 0x81e9f8b5d04ef9adc831082abc9882f2ed524367n; // safe prime, P = 2Q + 1
const Q = (P - 1n) / 2n;
const BYTES = 20;

export function modpow(b, e, m = P) {
  let r = 1n;
  b %= m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}

function egcdInv(a, m) {
  let [r0, r1, s0, s1] = [a % m, m, 1n, 0n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  if (r0 !== 1n) return null;
  return ((s0 % m) + m) % m;
}

const randBig = () => {
  const b = new Uint8Array(BYTES + 4);
  crypto.getRandomValues(b);
  return b.reduce((x, v) => (x << 8n) | BigInt(v), 0n);
};

// Key: e odd and not a multiple of Q, so it is invertible mod P - 1 = 2Q.
export function keygen() {
  for (;;) {
    const e = (randBig() % (P - 3n)) + 2n;
    if (e % 2n === 0n || e % Q === 0n) continue;
    const d = egcdInv(e, P - 1n);
    if (d) return { e, d };
  }
}

// Cards are squares, so every value stays in the quadratic-residue subgroup and leaks no bit.
export const encode = (i) => modpow(BigInt(i + 2), 2n);
const DECODE = new Map(Array.from({ length: 52 }, (_, i) => [encode(i), i]));
export const decode = (m) => DECODE.get(m) ?? -1;

export const enc = (m, e) => modpow(m, e);

// Fixed-width base64url, 27 characters for 20 bytes.
export function pack(x) {
  let s = '';
  const b = new Uint8Array(BYTES);
  for (let i = BYTES - 1; i >= 0; i--) { b[i] = Number(x & 255n); x >>= 8n; }
  for (const v of b) s += String.fromCharCode(v);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unpack(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]{27}$/.test(s)) return null;
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '=');
  let x = 0n;
  for (let i = 0; i < bin.length; i++) x = (x << 8n) | BigInt(bin.charCodeAt(i));
  return x > 0n && x < P ? x : null;
}

export function secretShuffle(a) {
  const buf = new Uint32Array(1);
  for (let i = a.length - 1; i > 0; i--) {
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
