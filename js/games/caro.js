import { esc } from '../core.js';

// Caro: 15×15, five or more in a row wins. Bot scores each empty cell near the stones
// for attack (its own lines) and defence (the opponent's lines) and takes the best.
export const N = 15;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

export function lineAt(b, i) {
  const p = b[i], r0 = Math.floor(i / N), c0 = i % N;
  for (const [dr, dc] of DIRS) {
    const cells = [i];
    for (const s of [1, -1]) {
      let r = r0 + dr * s, c = c0 + dc * s;
      while (inside(r, c) && b[r * N + c] === p) { cells.push(r * N + c); r += dr * s; c += dc * s; }
    }
    if (cells.length >= 5) return cells;
  }
  return null;
}

// Pattern value of putting p at empty cell i.
function value(b, i, p) {
  const r0 = Math.floor(i / N), c0 = i % N;
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let n = 1, open = 0;
    for (const s of [1, -1]) {
      let r = r0 + dr * s, c = c0 + dc * s;
      while (inside(r, c) && b[r * N + c] === p) { n++; r += dr * s; c += dc * s; }
      if (inside(r, c) && b[r * N + c] < 0) open++;
    }
    if (n >= 5) total += 1e7;
    else if (open === 0) continue;
    else if (n === 4) total += open === 2 ? 1e5 : 1.2e4;
    else if (n === 3) total += open === 2 ? 6e3 : 500;
    else if (n === 2) total += open === 2 ? 300 : 40;
    else total += open === 2 ? 10 : 2;
  }
  return total;
}

export function botMove(b, p) {
  if (b.every((v) => v < 0)) return Math.floor(N / 2) * N + Math.floor(N / 2);
  let best = -1, bs = -Infinity;
  for (let i = 0; i < N * N; i++) {
    if (b[i] >= 0) continue;
    const r = Math.floor(i / N), c = i % N;
    let near = false;
    for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2; dc++) if (inside(r + dr, c + dc) && b[(r + dr) * N + c + dc] >= 0) { near = true; break; }
    if (!near) continue;
    const s = value(b, i, p) + 0.9 * value(b, i, 1 - p) - (Math.abs(r - 7) + Math.abs(c - 7)) * 0.01;
    if (s > bs) { bs = s; best = i; }
  }
  return best;
}

export default {
  id: 'caro', name: 'Caro', hidden: false, botDelay: 450,
  init: (seed) => ({ seed, b: Array(N * N).fill(-1), turn: seed & 1, last: -1, line: null, over: null }),
  act(st, a) {
    const m = /^p(\d+)$/.exec(a);
    if (!m || st.over) return null;
    const i = +m[1];
    if (i >= N * N || st.b[i] >= 0) return null;
    const b = st.b.slice();
    b[i] = st.turn;
    const line = lineAt(b, i);
    return { ...st, b, last: i, line, turn: 1 - st.turn, over: line ? { win: st.turn } : b.every((v) => v >= 0) ? { win: -1 } : null };
  },
  bot: (st) => 'p' + botMove(st.b, st.turn),
  view(st, { names, canAct }) {
    const ln = new Set(st.line || []);
    const cells = st.b.map((v, i) => `<button class="cell${v >= 0 ? ' p' + v : ''}${i === st.last ? ' last' : ''}${ln.has(i) ? ' win' : ''}" data-a="p${i}" data-k="p${i}"
      aria-label="Hàng ${Math.floor(i / N) + 1} cột ${(i % N) + 1}${v >= 0 ? (v ? ', O' : ', X') : ''}" ${canAct && v < 0 ? '' : 'disabled'}>${v === 0 ? 'X' : v === 1 ? 'O' : ''}</button>`).join('');
    const who = st.over ? '' : `<p class="turnline"><b class="mark p${st.turn}">${st.turn ? 'O' : 'X'}</b> Lượt của ${esc(names[st.turn])}</p>`;
    return `${who}<div class="caro">${cells}</div>`;
  },
};
