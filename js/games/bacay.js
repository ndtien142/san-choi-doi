import { esc, card, cardBack, deck, shuffle, rankOf, rand } from '../core.js';

// Ba Cây: three cards each, score = sum mod 10 (A = 1, 10/J/Q/K = 0). Three face cards
// (ba tây) beats everything. Each round both put in 1 point; one raise of 2 is allowed,
// the other calls or folds. Same score splits the pot. 12 rounds, most points wins.
const START = 20, ROUNDS = 12, RAISE = 2;

export const value = (c) => { const r = rankOf(c); return r <= 6 ? r + 3 : r === 11 ? 1 : r === 12 ? 2 : 0; };
export const baTay = (h) => h.every((c) => rankOf(c) >= 8 && rankOf(c) <= 10);
export const strength = (h) => (baTay(h) ? 10 : h.reduce((s, c) => s + value(c), 0) % 10);
export const label = (h) => (baTay(h) ? 'Ba tây' : `${strength(h)} nút`);

function deal(st) {
  const d = shuffle(deck(), st);
  st.hands = [d.slice(0, 3), d.slice(3, 6)];
  st.pts = st.pts.map((p) => p - 1);
  st.pot = 2; st.raised = -1; st.checks = 0; st.turn = st.first; st.pause = false; st.res = null;
  return st;
}

function showdown(st, folder = -1) {
  const [a, b] = st.hands.map(strength);
  const win = folder >= 0 ? 1 - folder : a === b ? -1 : a > b ? 0 : 1;
  if (win < 0) { st.pts[0] += st.pot / 2; st.pts[1] += st.pot / 2; } else st.pts[win] += st.pot;
  st.res = { win, folder, pot: st.pot };
  st.pot = 0; st.pause = true;
  return st;
}

export default {
  id: 'ba-cay', name: 'Ba Cây', hidden: true, botDelay: 900,
  init: (seed) => deal({ seed, pts: [START, START], first: seed & 1, round: 1, over: null }),
  act(st, a) {
    if (st.over) return null;
    const s = { ...st, pts: st.pts.slice(), hands: st.hands.map((h) => h.slice()) };
    const me = s.turn, op = 1 - me;
    if (s.pause) {
      if (a !== 'next') return null;
      if (s.round >= ROUNDS || s.pts.some((p) => p < 1)) {
        const [x, y] = s.pts;
        return { ...s, over: { win: x === y ? -1 : x > y ? 0 : 1, text: x === y ? `Hoà ${x} – ${y}` : undefined } };
      }
      s.round++; s.first = 1 - s.first;
      return deal(s);
    }
    const facing = s.raised >= 0 && s.raised !== me;
    if (a === 'check' && s.raised < 0) {
      s.checks++;
      if (s.checks >= 2) return showdown(s);
      s.turn = op; return s;
    }
    if (a === 'raise' && s.raised < 0 && s.pts[me] >= RAISE && s.pts[op] >= RAISE) {
      s.pts[me] -= RAISE; s.pot += RAISE; s.raised = me; s.turn = op; return s;
    }
    if (a === 'call' && facing) { s.pts[me] -= RAISE; s.pot += RAISE; return showdown(s); }
    if (a === 'fold' && facing) return showdown(s, me);
    return null;
  },
  bot(st) {
    const me = st.turn, h = st.hands[me], v = strength(h);
    const r = rand({ seed: st.seed ^ (st.round * 104729 + me) });
    if (st.raised >= 0 && st.raised !== me) return v >= 5 || (v >= 3 && r < 0.25) ? 'call' : 'fold';
    const canRaise = st.pts[me] >= RAISE && st.pts[1 - me] >= RAISE;
    return canRaise && (v >= 8 || (v >= 6 && r < 0.35) || r < 0.08) ? 'raise' : 'check';
  },
  view(st, { names, canAct, me }) {
    const op = 1 - me, open = st.pause && !st.waitReveal; // waitReveal: online, the other hand is still on its way
    const hand = (p, show) => `<div class="hand3">${st.hands[p].map((c) => (show ? card(c) : cardBack())).join('')}</div>`;
    const facing = st.raised >= 0 && st.raised !== st.turn;
    let msg;
    if (st.waitReveal) msg = 'Đang lật bài của đối thủ…';
    else if (st.res) {
      const r = st.res;
      msg = r.folder >= 0 ? `${esc(names[r.folder])} úp bài. ${esc(names[1 - r.folder])} ăn ${r.pot} điểm.`
        : r.win < 0 ? `Bằng điểm, chia đôi ${r.pot} điểm.` : `${esc(names[r.win])} thắng ${r.pot} điểm.`;
    } else if (facing) msg = `${esc(names[st.raised])} tố thêm ${RAISE}. ${esc(names[st.turn])} theo hay úp?`;
    else msg = `Lượt của ${esc(names[st.turn])}. Pot ${st.pot} điểm.`;
    const myTurn = canAct && !st.pause && st.turn === me;
    const btns = st.pause
      ? `<button class="btn gold" data-a="next" data-k="next" ${st.waitReveal ? 'disabled' : ''}>${st.round >= ROUNDS ? 'Xem kết quả' : 'Ván tiếp'}</button>`
      : facing
        ? `<button class="btn" data-a="fold" data-k="fold" ${myTurn ? '' : 'disabled'}>Úp bỏ</button><button class="btn gold" data-a="call" data-k="call" ${myTurn ? '' : 'disabled'}>Theo ${RAISE}</button>`
        : `<button class="btn" data-a="check" data-k="check" ${myTurn ? '' : 'disabled'}>Xem tiếp</button><button class="btn gold" data-a="raise" data-k="raise" ${myTurn && st.raised < 0 && st.pts[st.turn] >= RAISE && st.pts[1 - st.turn] >= RAISE ? '' : 'disabled'}>Tố ${RAISE}</button>`;
    return `<div class="bacay">
      <div class="seatline"><b>${esc(names[op])}</b><span>${st.pts[op]} điểm</span>${open ? `<em>${label(st.hands[op])}</em>` : ''}</div>
      ${hand(op, open)}
      <div class="pot"><span>Ván ${st.round}/${ROUNDS}</span><b>Pot ${st.pot || st.res?.pot || 0}</b></div>
      <p class="turnline">${msg}</p>
      ${hand(me, true)}
      <div class="seatline"><b>${esc(names[me])}</b><span>${st.pts[me]} điểm</span><em>${label(st.hands[me])}</em></div>
      <div class="row center">${btns}</div></div>`;
  },
};
