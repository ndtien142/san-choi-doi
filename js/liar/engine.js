// Xúc Xắc Nói Dối: pure rules. No DOM, no network: the host runs these, tests import them.
// Public state G is plain JSON so it can travel in room presence.

export const MAX_PLAYERS = 6;

export const alive = (G) => G.pl.filter((p) => p.d > 0);
export const totalDice = (G) => G.pl.reduce((s, p) => s + p.d, 0);
export const seatOf = (G, u) => G.pl.findIndex((p) => p.u === u);

// Next seat after i that still has dice.
export function nextAlive(G, i) {
  for (let k = 1; k <= G.pl.length; k++) {
    const j = (i + k) % G.pl.length;
    if (G.pl[j].d > 0) return j;
  }
  return -1;
}

// With wild ones, face 1 cannot be bid (it already counts as every face).
export function legalBid(bid, prev, total, wild) {
  if (!bid || !Number.isInteger(bid.q) || !Number.isInteger(bid.f)) return false;
  if (bid.f < 1 || bid.f > 6 || bid.q < 1 || bid.q > total) return false;
  if (wild && bid.f === 1) return false;
  if (!prev) return true;
  return bid.q > prev.q || (bid.q === prev.q && bid.f > prev.f);
}

// Smallest legal quantity for face f after prev.
export const minQty = (prev, f) => (!prev ? 1 : f > prev.f ? prev.q : prev.q + 1);

export function countFace(hands, f, wild) {
  let n = 0;
  for (const d of hands) for (const v of d) if (v === f || (wild && v === 1 && f !== 1)) n++;
  return n;
}

export function newGame(players, opt, starter = 0) {
  const start = Math.min(5, Math.max(1, opt.start | 0 || 5));
  return {
    e: 0, ph: 'roll', r: 1,
    opt: { wild: !!opt.wild, start },
    pl: players.map((p) => ({ u: p.u, n: String(p.n).slice(0, 20), d: start, b: p.b ? 1 : 0 })),
    t: starter % players.length, bid: null, by: null, cm: {}, k: {}, res: null, win: null, log: [],
  };
}

// New round: everyone rolls again, starter opens the bidding.
export function startRound(G, starter) {
  const t = G.pl[starter]?.d > 0 ? starter : nextAlive(G, starter);
  return { ...G, ph: 'roll', r: G.r + 1, t, bid: null, by: null, cm: {}, res: null, log: [] };
}

// Host saw every live seat commit: bidding opens.
export const openBidding = (G, commits) => ({ ...G, ph: 'bid', cm: { ...commits } });

// One player action. Returns the new state, or null when it is not allowed.
export function act(G, u, a) {
  if (G.ph !== 'bid') return null;
  const i = seatOf(G, u);
  if (i < 0 || i !== G.t || G.pl[i].d <= 0) return null;
  if (a.liar) {
    if (!G.bid) return null;
    return { ...G, ph: 'reveal', caller: u, log: [...G.log, { u, liar: 1 }] };
  }
  const bid = { q: a.q, f: a.f };
  if (!legalBid(bid, G.bid, totalDice(G), G.opt.wild)) return null;
  return { ...G, bid, by: u, t: nextAlive(G, i), log: [...G.log, { u, q: a.q, f: a.f }].slice(-12) };
}

// hands: {u: dice[]} of the seats that revealed and passed the commit check.
// cheats: seats that did not reveal in time or whose dice do not match their commit.
export function resolve(G, hands, cheats = []) {
  const all = Object.values(hands);
  const actual = countFace(all, G.bid.f, G.opt.wild);
  const loser = actual >= G.bid.q ? G.caller : G.by;
  const lose = new Set([loser, ...cheats]);
  const pl = G.pl.map((p) => (lose.has(p.u) ? { ...p, d: Math.max(0, p.d - 1) } : p));
  const res = { bid: G.bid, by: G.by, caller: G.caller, actual, loser, cheats, hands };
  const left = pl.filter((p) => p.d > 0);
  const next = { ...G, pl, ph: 'res', res };
  if (left.length <= 1) return { ...next, ph: 'over', win: left[0]?.u ?? null };
  return next;
}

// After the result: loser starts, or the next live seat if they are out.
export function nextRound(G) {
  const i = seatOf(G, G.res.loser);
  return startRound(G, i < 0 ? G.t : i);
}

// A seat left the room for good: drop it. Mid-round, the round restarts.
export function dropSeat(G, u) {
  const i = seatOf(G, u);
  if (i < 0) return G;
  const pl = G.pl.filter((p) => p.u !== u);
  const H = { ...G, pl };
  if (pl.filter((p) => p.d > 0).length <= 1) return { ...H, ph: 'over', win: pl.find((p) => p.d > 0)?.u ?? null };
  if (G.ph === 'over') return H;
  return startRound({ ...H, r: G.r }, Math.min(i, pl.length - 1));
}

// ---- bot --------------------------------------------------------------
// Estimates the count of each face from its own dice plus the odds for the rest.
export function botDecide(G, myDice, rnd) {
  const total = totalDice(G);
  const unknown = total - myDice.length;
  const wild = G.opt.wild;
  const expect = (f) => countFace([myDice], f, wild) + unknown * (wild && f !== 1 ? 1 / 3 : 1 / 6);
  const prev = G.bid;
  if (prev && prev.q > expect(prev.f) + 0.6 + rnd() * 0.8) return { liar: 1 };
  let best = null;
  for (let f = wild ? 2 : 1; f <= 6; f++) {
    const q = minQty(prev, f);
    if (q > total) continue;
    const slack = expect(f) - q + rnd() * 0.6;
    if (!best || slack > best.slack) best = { q, f, slack };
  }
  if (!best || (prev && best.slack < -0.8)) return prev ? { liar: 1 } : { q: 1, f: 6 };
  // Sometimes push the quantity when it is still believable.
  const q = best.slack > 1.5 && best.q + 1 <= total && rnd() < 0.4 ? best.q + 1 : best.q;
  return { q, f: best.f };
}
