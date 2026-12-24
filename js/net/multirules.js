// Rules for the multi-player online dice tables (hostnet.js). Each set has start(players),
// act(st, pi, action, byHost) that returns the new state or null, drop(st, pi) for a player
// who left, and view(st, {me, names, canAct, sel}) where sel is this page's local choice.
import nx, { CATS, totals } from '../games/namxucxac.js';
import { SYM, SYM_NAME, payout, art } from '../games/baucua.js';
import { esc } from '../core.js';
import { rnd32, rnd6 } from './hostnet.js';

const cut = (a, i) => a.filter((_, k) => k !== i);
const ranking = (names, pts) => names.map((n, i) => ({ n, p: pts[i] })).sort((a, b) => b.p - a.p);
function finish(st, pts) {
  const top = Math.max(...pts);
  return { ...st, over: { win: pts.filter((x) => x === top).length > 1 ? -1 : pts.indexOf(top), pts } };
}

// ---- Năm Xúc Xắc: everyone fills their own sheet, in turn --------------
export const yatzyMulti = {
  id: 'nam-xuc-xac', min: 2, max: 8,
  start: (players) => {
    const { seed, ...s } = nx.init(0);
    return { ...s, turn: 0, order: players.map((p) => p.u), names: players.map((p) => p.n), sheets: players.map(() => ({})) };
  },
  // "R01010": keep dice 2 and 4, roll the rest. "k:fh": score the full house box.
  act(st, pi, a) {
    if (pi !== st.turn) return null;
    let s = st;
    const m = /^R([01]{5})$/.exec(a);
    if (m) {
      if (s.rolls) s = nx.act(s, 'H' + m[1]);
      s = s && nx.act({ ...s, seed: rnd32() }, 'roll');
    } else if (/^k:\w+$/.test(a)) s = nx.act(s, a);
    else return null;
    if (!s) return null;
    const { seed, ...out } = s;
    return out;
  },
  drop(st, pi) {
    let s = { ...st, order: cut(st.order, pi), names: cut(st.names, pi), sheets: cut(st.sheets, pi) };
    if (pi === st.turn) s = { ...s, rolls: 0, held: [false, false, false, false, false] };
    s.turn = (pi < st.turn ? st.turn - 1 : st.turn) % s.order.length;
    return s.sheets.every((x) => Object.keys(x).length === CATS.length) ? finish(s, s.sheets.map((x) => totals(x).all)) : s;
  },
  view: (st, { names, canAct, sel }) => nx.view({ ...st, held: st.rolls && st.rolls < 3 && sel ? sel : st.held }, { names, canAct }),
  result: (st) => ranking(st.names, st.over.pts).map((r) => `${r.n}: ${r.p} điểm`),
};

// ---- Bầu Cua: one house per round, everyone else bets at the same time --
const BC_START = 30, BC_MAX = 10;
const alive = (st) => st.pts.filter((p) => p > 0).length;
const nextHouse = (st, from) => { for (let k = 1; k <= st.pts.length; k++) { const h = (from + k) % st.pts.length; if (st.pts[h] > 0) return h; } return from; };
const freshRound = (st) => ({ ...st, bets: st.pts.map(() => null), dice: null, pause: false, last: null });
export const bcLimit = (st, pi) => Math.min(BC_MAX, st.pts[pi], Math.max(1, Math.floor(st.pts[st.house] / (3 * Math.max(1, alive(st) - 1)))));

export const baucuaMulti = {
  id: 'bau-cua', min: 2, max: 8,
  start: (players) => {
    const n = players.length;
    // Everyone is the house the same number of times, about 10 rounds in all.
    return freshRound({ order: players.map((p) => p.u), names: players.map((p) => p.n), pts: players.map(() => BC_START), house: 0, round: 1, rounds: n * Math.ceil(10 / n), over: null });
  },
  act(st, pi, a, byHost) {
    if (st.over) return null;
    if (st.pause) return a === 'next' && (pi === st.house || byHost) ? advance(st) : null;
    const m = /^B([\d,]+)$/.exec(a);
    if (m) {
      const b = m[1].split(',').map(Number), tot = b.reduce((x, y) => x + y, 0);
      if (pi === st.house || st.bets[pi] || b.length !== 6 || b.some((x) => !Number.isInteger(x) || x < 0) || !tot || tot > bcLimit(st, pi)) return null;
      return { ...st, bets: st.bets.map((x, i) => (i === pi ? b : x)) };
    }
    if (a === 'roll' && pi === st.house && st.bets.some(Boolean)) {
      const dice = [rnd6(), rnd6(), rnd6()], pts = st.pts.slice();
      const last = st.bets.map((b, i) => {
        if (!b) return null;
        const net = Math.max(-pts[i], Math.min(pts[st.house], payout(b, dice)));
        pts[i] += net; pts[st.house] -= net;
        return net;
      });
      return { ...st, dice, pts, last, pause: true };
    }
    return null;
  },
  drop(st, pi) {
    const s = { ...st, order: cut(st.order, pi), names: cut(st.names, pi), pts: cut(st.pts, pi), bets: cut(st.bets, pi), last: st.last && cut(st.last, pi) };
    if (pi === st.house) { s.house = nextHouse(s, (pi - 1 + s.pts.length) % s.pts.length); return alive(s) < 2 ? finish(s, s.pts) : freshRound(s); }
    if (pi < st.house) s.house--;
    return alive(s) < 2 ? finish(s, s.pts) : s;
  },
  view(st, { me, names, canAct, sel }) {
    const isHouse = me === st.house, mineDone = me >= 0 && st.bets[me];
    const betting = canAct && !st.pause && !isHouse && !mineDone && st.pts[me] > 0;
    const shown = betting ? sel : me >= 0 && st.bets[me] ? st.bets[me] : [0, 0, 0, 0, 0, 0];
    const tot = shown.reduce((x, y) => x + y, 0), lim = me >= 0 ? bcLimit(st, me) : 0;
    const tiles = SYM.map((k, i) => {
      const hits = st.dice ? st.dice.filter((d) => d === i).length : 0;
      return `<button class="sym${hits ? ' hit' : ''}" data-a="b${i}" data-k="b${i}" aria-label="${SYM_NAME[i]}${shown[i] ? ', cược ' + shown[i] : ''}" ${betting && tot < lim ? '' : 'disabled'}>
        ${art(k)}<span>${SYM_NAME[i]}</span>${shown[i] ? `<b class="chipct">${shown[i]}</b>` : ''}${hits ? `<i class="hitct">×${hits}</i>` : ''}</button>`;
    }).join('');
    const plate = st.dice ? st.dice.map((d) => `<span class="bdie">${art(SYM[d])}</span>`).join('') : '<span class="bowl" aria-hidden="true"></span>';
    const tag = (i) => {
      if (i === st.house) return 'nhà cái';
      if (st.pause && st.last[i] != null) return st.last[i] > 0 ? `thắng ${st.last[i]}` : st.last[i] < 0 ? `thua ${-st.last[i]}` : 'hoà vốn';
      if (st.pts[i] <= 0) return 'hết điểm';
      return st.bets[i] ? `đã đặt ${st.bets[i].reduce((x, y) => x + y, 0)}` : 'đang đặt…';
    };
    const score = st.pts.map((p, i) => `<div class="pp${i === st.house ? ' house' : ''}"><b>${esc(names[i])}${i === me ? ' (bạn)' : ''}</b><span>${p} điểm</span><small>${tag(i)}</small></div>`).join('');
    const hn = esc(names[st.house]), placed = st.bets.filter(Boolean).length;
    let line, btns = '';
    if (st.pause) {
      line = 'Đã mở bát.';
      if (canAct) btns = `<button class="btn gold" data-a="next" data-k="next">${st.round >= st.rounds ? 'Xem kết quả' : 'Ván tiếp, đổi nhà cái'}</button>`;
    } else if (isHouse) {
      line = placed ? `${placed} người đã đặt. Lắc khi mọi người xong.` : 'Bạn là nhà cái. Chờ mọi người đặt cược.';
      btns = `<button class="btn gold" data-a="roll" data-k="roll" ${placed ? '' : 'disabled'}>Lắc bát</button>`;
    } else if (betting) {
      line = `Đặt cược (${tot}/${lim} điểm), nhà cái là ${hn}.`;
      btns = `<button class="btn" data-a="clr" data-k="clr" ${tot ? '' : 'disabled'}>Xoá cược</button><button class="btn gold" data-a="done" data-k="done" ${tot ? '' : 'disabled'}>Đặt xong</button>`;
    } else line = me < 0 ? `Bạn đang xem. Nhà cái là ${hn}.` : st.pts[me] <= 0 ? 'Bạn hết điểm, xem mọi người chơi tiếp.' : `Chờ nhà cái ${hn} lắc bát.`;
    return `<div class="bc"><div class="bc-score">${score}<div class="pp round"><b>Ván ${st.round}/${st.rounds}</b></div></div>
      <div class="plate">${plate}</div><p class="turnline">${line}</p><div class="board">${tiles}</div><div class="row center">${btns}</div></div>`;
  },
  result: (st) => ranking(st.names, st.pts).map((r) => `${r.n}: ${r.p} điểm`),
};

function advance(st) {
  if (st.round >= st.rounds || alive(st) < 2) return finish(st, st.pts);
  return freshRound({ ...st, round: st.round + 1, house: nextHouse(st, st.house) });
}

export const MULTI = { 'nam-xuc-xac': yatzyMulti, 'bau-cua': baucuaMulti };
