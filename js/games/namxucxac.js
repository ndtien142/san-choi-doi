import { esc, die, ri } from '../core.js';

// Năm Xúc Xắc: five dice, up to three rolls a turn, keep any dice between rolls,
// then fill one of 13 boxes. Upper boxes worth 63+ give a 35 bonus. Most points wins.
export const CATS = [
  ['c1', 'Mặt 1'], ['c2', 'Mặt 2'], ['c3', 'Mặt 3'], ['c4', 'Mặt 4'], ['c5', 'Mặt 5'], ['c6', 'Mặt 6'],
  ['k3', 'Ba giống'], ['k4', 'Bốn giống'], ['fh', 'Cù lũ'], ['ss', 'Sảnh nhỏ'], ['ls', 'Sảnh lớn'], ['y', 'Năm giống'], ['td', 'Tự do'],
];
const UPPER = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

const counts = (d) => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const v of d) c[v]++; return c; };
const has = (d, run) => run.every((v) => d.includes(v));

export function score(id, d) {
  const c = counts(d), sum = d.reduce((a, b) => a + b, 0), max = Math.max(...c);
  if (id[0] === 'c') return +id[1] * c[+id[1]];
  if (id === 'k3') return max >= 3 ? sum : 0;
  if (id === 'k4') return max >= 4 ? sum : 0;
  if (id === 'fh') return c.includes(3) && c.includes(2) ? 25 : 0;
  if (id === 'ss') return has(d, [1, 2, 3, 4]) || has(d, [2, 3, 4, 5]) || has(d, [3, 4, 5, 6]) ? 30 : 0;
  if (id === 'ls') return has(d, [1, 2, 3, 4, 5]) || has(d, [2, 3, 4, 5, 6]) ? 40 : 0;
  if (id === 'y') return max === 5 ? 50 : 0;
  if (id === 'td') return sum;
  return 0;
}

export function totals(sheet) {
  const up = UPPER.reduce((s, k) => s + (sheet[k] ?? 0), 0);
  const bonus = up >= 63 ? 35 : 0;
  const all = CATS.reduce((s, [k]) => s + (sheet[k] ?? 0), 0) + bonus;
  return { up, bonus, all };
}

// ---- bot -------------------------------------------------------------
export function botHold(d, sheet) {
  const open = (k) => sheet[k] == null;
  const c = counts(d), max = Math.max(...c);
  if ((open('y') && max === 5) || (open('ls') && score('ls', d)) || (open('fh') && score('fh', d) && max < 4)) return null; // keep all, stop
  if ((open('ls') || open('ss')) && max < 3) {
    for (const run of [[2, 3, 4, 5], [3, 4, 5, 6], [1, 2, 3, 4], [2, 3, 4], [3, 4, 5], [4, 5, 6], [1, 2, 3]]) {
      if (has(d, run)) { const want = new Set(run); return d.map((v) => (want.has(v) ? (want.delete(v), true) : false)); }
    }
  }
  let v = 6;
  for (let f = 6; f >= 1; f--) if (c[f] > c[v] || (c[f] === c[v] && open('c' + f) && !open('c' + v))) v = f;
  if (c[v] === 1) return d.map((x) => x >= 5);
  return d.map((x) => x === v);
}

export function botPick(d, sheet) {
  const worth = (id) => {
    const s = score(id, d);
    if (id[0] === 'c') { const n = +id[1]; return s - 3 * n + (s >= 3 * n ? 6 : 0); }
    if (id === 'td') return s - 23;
    if (id === 'y') return s ? 60 : -14;
    if (id === 'ls') return s ? 42 : -9;
    if (id === 'ss') return s ? 30 : -6;
    if (id === 'fh') return s ? 26 : -6;
    if (id === 'k4') return s ? s - 6 : -5;
    if (id === 'k3') return s ? s - 14 : -4;
    return s;
  };
  let best = null, bv = -Infinity;
  for (const [id] of CATS) if (sheet[id] == null) { const w = worth(id); if (w > bv) { bv = w; best = id; } }
  return best;
}

export default {
  id: 'nam-xuc-xac', name: 'Năm Xúc Xắc', hidden: false, botDelay: 650,
  init: (seed) => ({ seed, dice: [1, 2, 3, 4, 5], held: [false, false, false, false, false], rolls: 0, turn: seed & 1, sheets: [{}, {}], over: null }),
  act(st, a) {
    if (st.over) return null;
    const s = { ...st, held: st.held.slice(), dice: st.dice.slice(), sheets: st.sheets.map((x) => ({ ...x })) };
    if (a === 'roll') {
      if (s.rolls >= 3) return null;
      s.dice = s.dice.map((v, i) => (s.rolls && s.held[i] ? v : 1 + ri(s, 6)));
      s.rolls++;
      return s;
    }
    let m = /^h(\d)$/.exec(a);
    if (m) { if (!s.rolls || s.rolls >= 3) return null; s.held[+m[1]] = !s.held[+m[1]]; return s; }
    m = /^H([01]{5})$/.exec(a);
    if (m) { if (!s.rolls) return null; s.held = [...m[1]].map((x) => x === '1'); return s; }
    m = /^k:(\w+)$/.exec(a);
    if (m) {
      const id = m[1], sh = s.sheets[s.turn];
      if (!s.rolls || !CATS.some(([k]) => k === id) || sh[id] != null) return null;
      sh[id] = score(id, s.dice);
      s.rolls = 0; s.held = [false, false, false, false, false]; s.turn = (s.turn + 1) % s.sheets.length;
      if (s.sheets.every((x) => Object.keys(x).length === CATS.length)) {
        const pts = s.sheets.map((x) => totals(x).all), top = Math.max(...pts);
        s.over = { win: pts.filter((x) => x === top).length > 1 ? -1 : pts.indexOf(top), pts };
      }
      return s;
    }
    return null;
  },
  bot(st) {
    const sheet = st.sheets[st.turn];
    if (!st.rolls) return 'roll';
    if (st.rolls < 3) {
      const h = botHold(st.dice, sheet);
      if (h) {
        const code = 'H' + h.map((x) => (x ? 1 : 0)).join('');
        if (code !== 'H' + st.held.map((x) => (x ? 1 : 0)).join('')) return code;
        if (!h.every(Boolean)) return 'roll';
      }
    }
    return 'k:' + botPick(st.dice, sheet);
  },
  view(st, { names, canAct }) {
    const t = st.turn;
    const tt = st.sheets.map(totals);
    const rows = CATS.map(([id, label]) => `<tr><th scope="row">${label}</th>${st.sheets.map((_, p) => {
      const v = st.sheets[p][id];
      if (v != null) return `<td class="done">${v}</td>`;
      if (p === t && st.rolls && !st.over) return `<td><button class="pick" data-a="k:${id}" data-k="k:${id}" ${canAct ? '' : 'disabled'}>${score(id, st.dice)}</button></td>`;
      return '<td></td>';
    }).join('')}</tr>${id === 'c6' ? `<tr class="sub"><th scope="row">Thưởng (≥63)</th>${tt.map((x) => `<td>${x.up}/63${x.bonus ? ' +35' : ''}</td>`).join('')}</tr>` : ''}`).join('');
    const dice = st.dice.map((v, i) => `<button class="hold${st.held[i] ? ' on' : ''}" data-a="h${i}" data-k="h${i}" aria-pressed="${st.held[i]}" aria-label="Giữ viên ${i + 1}" ${canAct && st.rolls && st.rolls < 3 ? '' : 'disabled'}>${st.rolls ? die(v) : die(v, 'ghost')}<small>${st.held[i] ? 'giữ' : ''}</small></button>`).join('');
    return `<div class="yz">
      <div class="yz-play">
        ${st.over ? '' : `<p class="turnline">Lượt của ${esc(names[t])} · lần tung ${st.rolls}/3</p>`}
        <div class="dice">${dice}</div>
        <button class="btn gold" data-a="roll" data-k="roll" ${canAct && st.rolls < 3 && !st.over ? '' : 'disabled'}>${st.rolls ? `Tung lại (còn ${3 - st.rolls})` : 'Tung xúc xắc'}</button>
        <p class="note">${st.rolls ? 'Bấm xúc xắc để giữ, rồi tung lại hoặc chọn ô điểm.' : 'Mỗi lượt tung tối đa 3 lần.'}</p>
      </div>
      <table class="sheet"><thead><tr><th></th>${st.sheets.map((_, p) => `<th scope="col">${esc(names[p])}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><th scope="row">Tổng</th>${tt.map((x) => `<td>${x.all}</td>`).join('')}</tr></tfoot></table>
    </div>`;
  },
};
