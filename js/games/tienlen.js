import { esc, card, cardBack, deck, shuffle, rankOf } from '../core.js';

// Tiến Lên miền Nam for two: 13 cards each. Order 3 < 4 < ... < A < 2, suits ♠ < ♣ < ♦ < ♥,
// so a higher card id is a higher card. Combos: single, pair, triple, four of a kind (tứ quý),
// straight of 3+ (no 2), and 3+ consecutive pairs (đôi thông, no 2).
// Beat the table with the same combo and length and a higher top card, or chop:
//   3 đôi thông beats one 2; tứ quý beats one 2, a pair of 2s and 3 đôi thông;
//   4+ đôi thông beats one 2, a pair of 2s, tứ quý and shorter đôi thông.
// With two players a pass clears the table and the other player leads. First to empty wins.
const TWO = 12;
export const NAMES = { single: 'Một lá', pair: 'Đôi', triple: 'Sám', quad: 'Tứ quý', straight: 'Sảnh', dthong: 'đôi thông' };

export function classify(cs) {
  const a = [...cs].sort((x, y) => x - y), n = a.length;
  if (!n) return null;
  const r = a.map(rankOf), top = a[n - 1];
  if (n === 1) return { type: 'single', len: 1, top };
  if (r.every((x) => x === r[0]) && n <= 4) return { type: ['', '', 'pair', 'triple', 'quad'][n], len: n, top };
  if (n >= 3 && r[n - 1] < TWO && r.every((x, i) => i === 0 || x === r[i - 1] + 1)) return { type: 'straight', len: n, top };
  if (n >= 6 && n % 2 === 0 && r[n - 1] < TWO) {
    for (let i = 0; i < n; i += 2) if (r[i] !== r[i + 1] || (i && r[i] !== r[i - 2] + 1)) return null;
    return { type: 'dthong', len: n / 2, top };
  }
  return null;
}

export function beats(p, c) {
  if (!p) return false;
  if (!c) return true;
  if (p.type === c.type && p.len === c.len) return p.top > c.top;
  const two = c.type === 'single' && rankOf(c.top) === TWO;
  const pair2 = c.type === 'pair' && rankOf(c.top) === TWO;
  if (p.type === 'quad') return two || pair2 || (c.type === 'dthong' && c.len === 3);
  if (p.type === 'dthong' && p.len === 3) return two;
  if (p.type === 'dthong' && p.len >= 4) return two || pair2 || c.type === 'quad' || (c.type === 'dthong' && c.len < p.len);
  return false;
}

const subsets = (xs, k) => (k === 0 ? [[]] : xs.flatMap((x, i) => subsets(xs.slice(i + 1), k - 1).map((s) => [x, ...s])));

// Every combo a hand can make (straights and đôi thông use the lowest cards below the top rank).
export function combos(hand) {
  const h = [...hand].sort((a, b) => a - b), by = new Map();
  for (const c of h) { const r = rankOf(c); if (!by.has(r)) by.set(r, []); by.get(r).push(c); }
  const out = h.map((c) => [c]);
  for (const cs of by.values()) for (let k = 2; k <= cs.length; k++) out.push(...subsets(cs, k));
  const ranks = [...by.keys()].filter((r) => r < TWO).sort((a, b) => a - b);
  const runs = (rs, take) => {
    for (let s = 0; s < rs.length; s++) {
      for (let e = s + 1; e < rs.length && rs[e] === rs[e - 1] + 1; e++) {
        if (e - s + 1 < 3) continue;
        const base = rs.slice(s, e).flatMap((r) => by.get(r).slice(0, take));
        for (const t of subsets(by.get(rs[e]), take)) out.push([...base, ...t]);
      }
    }
  };
  runs(ranks, 1);
  runs(ranks.filter((r) => by.get(r).length >= 2), 2);
  return out;
}

export function botPlay(hand, table, oppCount) {
  const all = combos(hand).map((cs) => ({ cs, k: classify(cs) })).filter((x) => x.k && beats(x.k, table));
  if (!all.length) return null;
  const out = all.find((x) => x.cs.length === hand.length);
  if (out) return out.cs;
  const costly = (x) => x.cs.some((c) => rankOf(c) === TWO) || x.k.type === 'quad' || x.k.type === 'dthong';
  if (!table) {
    let pool = all.filter((x) => !costly(x));
    if (!pool.length) pool = all;
    if (oppCount === 1) {
      const multi = pool.filter((x) => x.cs.length > 1);
      if (multi.length) pool = multi;
      else return [Math.max(...hand)];
    }
    const low = Math.min(...hand);
    const withLow = pool.filter((x) => x.cs.includes(low));
    const p = withLow.length ? withLow : pool;
    p.sort((a, b) => b.cs.length - a.cs.length || a.k.top - b.k.top);
    return p[0].cs;
  }
  let pool = all.filter((x) => !costly(x));
  if (!pool.length && (oppCount <= 4 || rankOf(table.top) === TWO)) pool = all;
  if (!pool.length) return null;
  if (oppCount === 1 && table.type === 'single') return pool.sort((a, b) => b.k.top - a.k.top)[0].cs;
  return pool.sort((a, b) => a.k.top - b.k.top)[0].cs;
}

const kindName = (k) => (k.type === 'straight' ? `Sảnh ${k.len}` : k.type === 'dthong' ? `${k.len} đôi thông` : NAMES[k.type]);

export default {
  id: 'tien-len', name: 'Tiến Lên', hidden: true, botDelay: 800,
  init(seed) {
    const st = { seed };
    const d = shuffle(deck(), st);
    const hands = [d.slice(0, 13).sort((a, b) => a - b), d.slice(13, 26).sort((a, b) => a - b)];
    const turn = Math.min(...hands[0]) < Math.min(...hands[1]) ? 0 : 1; // lowest card leads
    return { seed: st.seed, hands, table: null, turn, sel: [], msg: 'Ai có lá nhỏ nhất đánh trước.', over: null };
  },
  act(st, a) {
    if (st.over) return null;
    const me = st.turn, s = { ...st, hands: st.hands.map((h) => h.slice()), sel: st.sel.slice() };
    let m = /^c(\d+)$/.exec(a);
    if (m) {
      const c = +m[1];
      if (!s.hands[me].includes(c)) return null;
      s.sel = s.sel.includes(c) ? s.sel.filter((x) => x !== c) : [...s.sel, c];
      return s;
    }
    if (a === 'clear') { s.sel = []; return s; }
    if (a === 'pass') {
      if (!s.table) return null;
      return { ...s, table: null, turn: 1 - me, sel: [], msg: 'Bỏ lượt. Bàn trống, người kia đánh tự do.' };
    }
    let cs = null;
    if (a === 'play') cs = s.sel;
    m = /^P([\d,]+)$/.exec(a);
    if (m) cs = m[1].split(',').map(Number);
    if (!cs) return null;
    if (!cs.length || new Set(cs).size !== cs.length || !cs.every((c) => s.hands[me].includes(c))) return null;
    const k = classify(cs);
    if (!k || !beats(k, s.table?.k)) return null;
    const chop = s.table && k.type !== s.table.k.type;
    s.hands[me] = s.hands[me].filter((c) => !cs.includes(c));
    s.table = { cs: [...cs].sort((x, y) => x - y), k, by: me };
    s.sel = [];
    s.msg = `${kindName(k)}${chop ? ' — chặt!' : ''}`;
    if (!s.hands[me].length) { s.over = { win: me }; return s; }
    s.turn = 1 - me;
    return s;
  },
  bot(st) {
    const cs = botPlay(st.hands[st.turn], st.table?.k || null, st.hands[1 - st.turn].length);
    return cs ? 'P' + cs.join(',') : 'pass';
  },
  view(st, { names, canAct, me }) {
    const op = 1 - me;
    const mineTurn = canAct && st.turn === me;
    const k = st.sel.length ? classify(st.sel) : null;
    const ok = mineTurn && k && beats(k, st.table?.k);
    const table = st.table
      ? `<div class="played">${st.table.cs.map((c) => card(c)).join('')}</div><p class="small">${esc(names[st.table.by])} đánh: ${esc(st.msg)}</p>`
      : `<p class="small">${esc(st.msg)}</p>`;
    return `<div class="tl">
      <div class="seatline"><b>${esc(names[op])}</b><span>${st.hands[op].length} lá</span></div>
      <div class="backs">${st.hands[op].map(() => cardBack('xs')).join('')}</div>
      <div class="tablebox">${table}</div>
      <p class="turnline">${st.over ? '' : `Lượt của ${esc(names[st.turn])}${st.table ? '' : ' (đánh tự do)'}`}</p>
      <div class="fan">${st.hands[me].map((c) => card(c, mineTurn ? { a: 'c' + c, on: st.sel.includes(c) } : {})).join('')}</div>
      <div class="seatline"><b>${esc(names[me])}</b><span>${st.hands[me].length} lá</span>${k ? `<em>${kindName(k)}</em>` : st.sel.length ? '<em>Không thành bộ</em>' : ''}</div>
      <div class="row center">
        <button class="btn" data-a="clear" data-k="clear" ${mineTurn && st.sel.length ? '' : 'disabled'}>Bỏ chọn</button>
        <button class="btn" data-a="pass" data-k="pass" ${mineTurn && st.table ? '' : 'disabled'}>Bỏ lượt</button>
        <button class="btn gold" data-a="play" data-k="play" ${ok ? '' : 'disabled'}>Đánh</button>
      </div></div>`;
  },
};
