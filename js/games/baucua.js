import { esc, ri } from '../core.js';

// Bầu Cua: one player is the house, the other bets virtual points on six animals,
// the house rolls three dice. Each die showing a bet animal pays the bet once;
// a bet whose animal shows on no die goes to the house. Roles swap every round.
export const SYM = ['bau', 'cua', 'tom', 'ca', 'ga', 'nai'];
export const SYM_NAME = ['Bầu', 'Cua', 'Tôm', 'Cá', 'Gà', 'Nai'];
const START = 30, ROUNDS = 10, MAX_BET = 10;

// Net points the bettor wins (negative: pays the house).
export function payout(bets, dice) {
  let net = 0;
  bets.forEach((b, s) => {
    if (!b) return;
    const k = dice.filter((d) => d === s).length;
    net += k ? b * k : -b;
  });
  return net;
}

const betTotal = (bets) => bets.reduce((a, b) => a + b, 0);
const bettor = (st) => 1 - st.house;
const limit = (st) => Math.min(MAX_BET, st.pts[bettor(st)], Math.floor(st.pts[st.house] / 3) || 1);

function finish(st) {
  const [a, b] = st.pts;
  return { ...st, over: { win: a === b ? -1 : a > b ? 0 : 1, text: a === b ? `Hoà ${a} – ${b}` : undefined } };
}

export default {
  id: 'bau-cua', name: 'Bầu Cua', hidden: false, botDelay: 900,
  init: (seed) => {
    const house = seed & 1;
    return { seed, pts: [START, START], house, turn: 1 - house, bets: [0, 0, 0, 0, 0, 0], dice: null, round: 1, pause: false, last: null, over: null };
  },
  act(st, a) {
    if (st.over) return null;
    const s = { ...st, bets: st.bets.slice(), pts: st.pts.slice() };
    if (st.pause) {
      if (a !== 'next') return null;
      if (s.round >= ROUNDS || s.pts.some((p) => p <= 0)) return finish(s);
      s.round++; s.house = 1 - s.house; s.turn = 1 - s.house; s.bets = [0, 0, 0, 0, 0, 0]; s.dice = null; s.pause = false;
      return s;
    }
    const isBet = s.turn === bettor(s);
    let m = /^b(\d)$/.exec(a);
    if (m && isBet) { if (betTotal(s.bets) >= limit(s)) return null; s.bets[+m[1]]++; return s; }
    m = /^B([\d,]+)$/.exec(a);
    if (m && isBet) {
      const b = m[1].split(',').map(Number);
      if (b.length !== 6 || b.some((x) => !Number.isInteger(x) || x < 0) || !betTotal(b) || betTotal(b) > limit(s)) return null;
      s.bets = b; s.turn = s.house; return s;
    }
    if (a === 'clr' && isBet) { s.bets = [0, 0, 0, 0, 0, 0]; return s; }
    if (a === 'done' && isBet) { if (!betTotal(s.bets)) return null; s.turn = s.house; return s; }
    if (a === 'roll' && s.turn === s.house) {
      s.dice = [ri(s, 6), ri(s, 6), ri(s, 6)];
      const net = Math.max(-s.pts[bettor(s)], Math.min(s.pts[s.house], payout(s.bets, s.dice)));
      s.pts[bettor(s)] += net; s.pts[s.house] -= net;
      s.last = net; s.pause = true;
      return s;
    }
    return null;
  },
  bot(st) {
    if (st.turn === st.house) return 'roll';
    const s = { seed: st.seed ^ (st.round * 7919) }; // its own draw, so the house dice stay unaffected
    const b = [0, 0, 0, 0, 0, 0], n = Math.min(limit(st), 1 + ri(s, 4));
    for (let i = 0; i < n; i++) b[ri(s, 6)]++;
    return 'B' + b.join(',');
  },
  view(st, { names, canAct, me }) {
    const bt = bettor(st), tot = betTotal(st.bets), lim = limit(st);
    const betting = !st.pause && st.turn === bt;
    const tiles = SYM.map((k, i) => {
      const hits = st.dice ? st.dice.filter((d) => d === i).length : 0;
      return `<button class="sym${hits ? ' hit' : ''}" data-a="b${i}" data-k="b${i}" aria-label="${SYM_NAME[i]}${st.bets[i] ? ', cược ' + st.bets[i] : ''}" ${canAct && betting && tot < lim ? '' : 'disabled'}>
        ${art(k)}<span>${SYM_NAME[i]}</span>${st.bets[i] ? `<b class="chipct">${st.bets[i]}</b>` : ''}${hits ? `<i class="hitct">×${hits}</i>` : ''}</button>`;
    }).join('');
    const plate = st.dice
      ? st.dice.map((d) => `<span class="bdie">${art(SYM[d])}</span>`).join('')
      : '<span class="bowl" aria-hidden="true"></span>';
    let line;
    if (st.pause) line = st.last > 0 ? `${esc(names[bt])} thắng ${st.last} điểm.` : st.last < 0 ? `Nhà cái ${esc(names[st.house])} ăn ${-st.last} điểm.` : 'Hoà vốn.';
    else if (betting) line = `${esc(names[bt])} đặt cược (${tot}/${lim} điểm), nhà cái là ${esc(names[st.house])}.`;
    else line = `Nhà cái ${esc(names[st.house])} lắc bát.`;
    const btns = st.pause
      ? `<button class="btn gold" data-a="next" data-k="next">${st.round >= ROUNDS ? 'Xem kết quả' : 'Ván tiếp, đổi nhà cái'}</button>`
      : betting
        ? `<button class="btn" data-a="clr" data-k="clr" ${canAct && tot ? '' : 'disabled'}>Xoá cược</button><button class="btn gold" data-a="done" data-k="done" ${canAct && tot ? '' : 'disabled'}>Đặt xong</button>`
        : `<button class="btn gold" data-a="roll" data-k="roll" ${canAct ? '' : 'disabled'}>Lắc bát</button>`;
    return `<div class="bc">
      <div class="bc-score">${[0, 1].map((p) => `<div class="pp${p === st.house ? ' house' : ''}"><b>${esc(names[p])}</b><span>${st.pts[p]} điểm</span><small>${p === st.house ? 'nhà cái' : 'người cược'}</small></div>`).join('')}
        <div class="pp round"><b>Ván ${st.round}/${ROUNDS}</b></div></div>
      <div class="plate">${plate}</div>
      <p class="turnline">${line}</p>
      <div class="board">${tiles}</div>
      <div class="row center">${btns}</div></div>`;
  },
};

// Six animals, drawn plainly so they read at 40px.
export function art(k) {
  const A = {
    bau: '<ellipse cx="32" cy="42" rx="17" ry="16" fill="#c9b23a"/><circle cx="32" cy="22" r="10" fill="#d8c24a"/><rect x="30" y="7" width="4" height="8" rx="2" fill="#6b4a1e"/><path d="M34 10q8-6 12 0q-6 4-12 0z" fill="#3fa05a"/><ellipse cx="26" cy="38" rx="5" ry="8" fill="#efe28a" opacity=".6"/>',
    cua: '<ellipse cx="32" cy="38" rx="17" ry="12" fill="#d8402f"/><circle cx="12" cy="22" r="6" fill="#d8402f"/><circle cx="52" cy="22" r="6" fill="#d8402f"/><path d="M15 27l6 6M49 27l-6 6M15 40l-8 4M15 46l-7 7M49 40l8 4M49 46l7 7" stroke="#a82a1f" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="32" r="2.5" fill="#2b1a14"/><circle cx="37" cy="32" r="2.5" fill="#2b1a14"/>',
    tom: '<path d="M14 18q30-8 36 16q4 16-14 22" stroke="#f08a4b" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M36 56l-8 4l2-8z" fill="#f08a4b"/><path d="M14 18l-8-6M16 16l-4-10" stroke="#c85a24" stroke-width="2"/><circle cx="18" cy="20" r="2" fill="#2b1a14"/><path d="M28 18v8M38 24l-4 6M44 34h-8" stroke="#c85a24" stroke-width="2"/>',
    ca: '<ellipse cx="30" cy="32" rx="19" ry="12" fill="#3f8fd0"/><path d="M47 32l12-10v20z" fill="#2f6fa8"/><circle cx="20" cy="29" r="2.5" fill="#fff"/><circle cx="20" cy="29" r="1.2" fill="#2b1a14"/><path d="M26 24q6 8 0 16M33 23q6 9 0 18" stroke="#2f6fa8" stroke-width="2" fill="none"/>',
    ga: '<ellipse cx="30" cy="40" rx="15" ry="13" fill="#f1e3c6"/><circle cx="24" cy="22" r="9" fill="#f1e3c6"/><path d="M18 14q3-7 6 0q3-7 6 0" fill="#d8402f"/><path d="M15 23l-6 2l6 2z" fill="#e9b44c"/><path d="M22 29q-3 5 1 7" fill="#d8402f"/><circle cx="22" cy="21" r="1.6" fill="#2b1a14"/><path d="M44 34q12-10 10 6q-2 8-10 6" fill="#3a6a4a"/><path d="M26 52v6M34 52v6" stroke="#e9b44c" stroke-width="2.5"/>',
    nai: '<ellipse cx="32" cy="38" rx="12" ry="15" fill="#b07a46"/><ellipse cx="32" cy="48" rx="7" ry="5" fill="#e7cfa8"/><path d="M24 26q-6-10-12-12M22 22q-2-6-6-8M40 26q6-10 12-12M42 22q2-6 6-8" stroke="#6b4a1e" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="19" cy="30" rx="5" ry="3" fill="#b07a46"/><ellipse cx="45" cy="30" rx="5" ry="3" fill="#b07a46"/><circle cx="27" cy="36" r="2" fill="#2b1a14"/><circle cx="37" cy="36" r="2" fill="#2b1a14"/><circle cx="32" cy="48" r="2.5" fill="#2b1a14"/>',
  };
  return `<svg viewBox="0 0 64 64" class="art" aria-hidden="true">${A[k]}</svg>`;
}
