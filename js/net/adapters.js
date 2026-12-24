// Online adapters: turn the two move logs of a deal into a game state for this page.
// The opponent's hand is unknown (-1) until they play or reveal cards; a played card is
// put into their hand just before the move is applied, and checked when the deal ends.
import tienlen from '../games/tienlen.js';
import bacay from '../games/bacay.js';
import caro from '../games/caro.js';
import bonlien from '../games/bonlien.js';
import { replayTurns } from './duonet.js';

const range = (a, n) => Array.from({ length: n }, (_, i) => a + i);
const sortNum = (xs) => [...xs].sort((a, b) => a - b);

// "P12.40@3.17": cards 12 and 40 from deal positions 3 and 17. "X": pass.
export function parsePlay(e) {
  const m = /^P([\d.]+)@([\d.]+)$/.exec(e);
  if (!m) return null;
  const cs = m[1].split('.').map(Number), js = m[2].split('.').map(Number);
  if (cs.length !== js.length || cs.some((c) => c < 0 || c > 51) || js.some((j) => j < 0 || j > 51)) return null;
  return cs.map((c, i) => ({ c, j: js[i] }));
}

export const tienlenOnline = {
  id: 'tien-len',
  layout: () => [range(0, 13), range(13, 13)],
  initialCarry: () => ({ score: [0, 0], lead: 1 }),
  replay({ seat, carry, mine, logs }) {
    const hands = [Array(13).fill(-1), Array(13).fill(-1)];
    hands[seat] = sortNum(mine.map((x) => x.c));
    let st = { seed: 0, hands, table: null, turn: carry.lead, sel: [], msg: 'Ván mới, mời đánh.', over: null };
    const myPos = new Map(mine.map(({ j, c }) => [c, j]));
    const R = replayTurns(st, logs, (s, who, e) => {
      if (e === 'X') return tienlen.act(s, 'pass');
      const p = parsePlay(e);
      if (!p) return null;
      if (who === seat) { if (!p.every(({ c, j }) => myPos.get(c) === j)) return null; }
      else {
        const known = s.hands[who].filter((c) => c >= 0);
        if (p.some(({ c }) => known.includes(c) || s.hands[seat].includes(c))) return null;
        const unknown = s.hands[who].filter((c) => c < 0);
        if (unknown.length < p.length) return null;
        s = { ...s, hands: s.hands.map((h, i) => (i === who ? [...p.map((x) => x.c), ...unknown.slice(p.length)] : h)) };
      }
      return tienlen.act(s, 'P' + p.map((x) => x.c).join(','));
    }, (s) => s.over);
    return { st: R.st, closed: !!R.st.over, revealNow: false, err: R.err };
  },
  claims: (log) => log.flatMap((e) => parsePlay(e) || []),
  next: (carry, st) => {
    const score = carry.score.slice();
    if (st.over.win >= 0) score[st.over.win]++;
    return { carry: { score, lead: st.over.win >= 0 ? st.over.win : carry.lead } };
  },
  // A page action to a public log entry, or null when it stays local.
  entry(a, st, seat, mine) {
    if (a === 'pass') return 'X';
    if (a !== 'play' || !st.sel.length) return null;
    const pos = new Map(mine.map(({ j, c }) => [c, j]));
    const cs = sortNum(st.sel);
    return `P${cs.join('.')}@${cs.map((c) => pos.get(c)).join('.')}`;
  },
  local: (a) => /^c\d+$/.test(a) || a === 'clear',
};

const BC_ROUNDS = 12;
export const bacayOnline = {
  id: 'ba-cay',
  layout: () => [range(0, 3), range(3, 3)],
  initialCarry: () => ({ pts: [20, 20], round: 1, first: 0 }),
  replay({ seat, carry, mine, oppReveal, logs }) {
    const op = 1 - seat;
    const hands = [[-1, -1, -1], [-1, -1, -1]];
    hands[seat] = mine.map((x) => x.c);
    const known = !!oppReveal && oppReveal.length === 3;
    if (known) hands[op] = oppReveal.map((x) => x.c);
    let st = { seed: 0, pts: carry.pts.map((p) => p - 1), hands, pot: 2, raised: -1, checks: 0, turn: carry.first, first: carry.first, pause: false, res: null, round: carry.round, over: null };
    const R = replayTurns(st, logs, (s, who, e) => (['check', 'raise', 'call', 'fold'].includes(e) ? bacay.act(s, e) : null));
    st = R.st;
    const folded = st.res?.folder >= 0;
    // Showdown needs the other hand; until it arrives the result is not final.
    const closed = st.pause && (folded || known);
    if (st.pause && !closed) st = { ...st, waitReveal: true };
    return { st, closed, revealNow: st.pause, err: R.err };
  },
  claims: (log, rv) => rv || [],
  next(carry, st) {
    if (st.round >= BC_ROUNDS || st.pts.some((p) => p < 1)) return { final: bacay.act(st, 'next') };
    return { carry: { pts: st.pts, round: st.round + 1, first: 1 - carry.first } };
  },
  entry: (a) => (['check', 'raise', 'call', 'fold'].includes(a) ? a : null),
  local: () => false,
};

// Board games: no hidden cards, each move is a cell ("p112") or a column ("c3"). The loser of a game starts the next.
export const boardOnline = (G) => ({
  id: G.id,
  noDeal: true,
  layout: () => [[], []],
  initialCarry: () => ({ score: [0, 0], first: 0 }),
  replay({ carry, logs }) {
    const R = replayTurns({ ...G.init(0), turn: carry.first }, logs, (s, who, e) => (/^[pc]\d+$/.test(e) ? G.act(s, e) : null), (s) => s.over);
    return { st: R.st, closed: !!R.st.over, revealNow: false, err: R.err };
  },
  claims: () => [],
  next(carry, st) {
    const score = carry.score.slice();
    if (st.over.win >= 0) score[st.over.win]++;
    return { carry: { score, first: st.over.win >= 0 ? 1 - st.over.win : 1 - carry.first } };
  },
  entry: (a) => (/^[pc]\d+$/.test(a) ? a : null),
  local: () => false,
});

export const ONLINE = { 'tien-len': tienlenOnline, 'ba-cay': bacayOnline, caro: boardOnline(caro), 'bon-lien': boardOnline(bonlien) };
