import { esc } from '../core.js';

// Bốn Liền: drop discs into a 7×6 frame, four in a row wins. Bot: alpha-beta negamax.
export const W = 7, H = 6;
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

export function drop(b, c) {
  for (let r = H - 1; r >= 0; r--) if (b[r * W + c] < 0) return r * W + c;
  return -1;
}

export function lineAt(b, i) {
  const p = b[i], r0 = Math.floor(i / W), c0 = i % W;
  for (const [dr, dc] of DIRS) {
    const cells = [i];
    for (const s of [1, -1]) {
      let r = r0 + dr * s, c = c0 + dc * s;
      while (r >= 0 && r < H && c >= 0 && c < W && b[r * W + c] === p) { cells.push(r * W + c); r += dr * s; c += dc * s; }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}

function evalBoard(b, p) {
  let s = 0;
  for (let r = 0; r < H; r++) if (b[r * W + 3] === p) s += 3; else if (b[r * W + 3] === 1 - p) s -= 3;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) for (const [dr, dc] of DIRS) {
    const er = r + dr * 3, ec = c + dc * 3;
    if (er < 0 || er >= H || ec < 0 || ec >= W) continue;
    let mine = 0, theirs = 0;
    for (let k = 0; k < 4; k++) { const v = b[(r + dr * k) * W + c + dc * k]; if (v === p) mine++; else if (v === 1 - p) theirs++; }
    if (mine && theirs) continue;
    if (mine === 3) s += 8; else if (mine === 2) s += 2;
    if (theirs === 3) s -= 9; else if (theirs === 2) s -= 2;
  }
  return s;
}

// Value of the position for p, who is about to move.
function search(b, p, d, al, be) {
  let best = -Infinity, any = false;
  for (const c of ORDER) {
    const i = drop(b, c);
    if (i < 0) continue;
    any = true;
    b[i] = p;
    const v = lineAt(b, i) ? 100000 + d : d === 0 ? evalBoard(b, p) : -search(b, 1 - p, d - 1, -be, -al);
    b[i] = -1;
    if (v > best) best = v;
    if (best > al) al = best;
    if (al >= be) break;
  }
  return any ? best : 0;
}

export function botMove(b, p, depth = 6) {
  const bb = b.slice();
  let best = -1, bv = -Infinity;
  for (const c of ORDER) {
    const i = drop(bb, c);
    if (i < 0) continue;
    bb[i] = p;
    const v = lineAt(bb, i) ? 1e9 : -search(bb, 1 - p, depth - 1, -Infinity, Infinity);
    bb[i] = -1;
    if (v > bv) { bv = v; best = c; }
  }
  return best;
}

export default {
  id: 'bon-lien', name: 'Bốn Liền', hidden: false, botDelay: 450,
  init: (seed) => ({ seed, b: Array(W * H).fill(-1), turn: seed & 1, last: -1, line: null, over: null }),
  act(st, a) {
    const m = /^c(\d)$/.exec(a);
    if (!m || st.over) return null;
    const i = drop(st.b, +m[1]);
    if (i < 0) return null;
    const b = st.b.slice();
    b[i] = st.turn;
    const line = lineAt(b, i);
    const full = b.every((v) => v >= 0);
    return { ...st, b, last: i, line, turn: 1 - st.turn, over: line ? { win: st.turn } : full ? { win: -1 } : null };
  },
  bot: (st) => 'c' + botMove(st.b, st.turn),
  view(st, { names, canAct }) {
    const ln = new Set(st.line || []);
    const cols = Array.from({ length: W }, (_, c) => {
      const cells = Array.from({ length: H }, (_, r) => {
        const i = r * W + c, v = st.b[i];
        return `<span class="hole${v >= 0 ? ' p' + v : ''}${i === st.last ? ' last' : ''}${ln.has(i) ? ' win' : ''}"></span>`;
      }).join('');
      return `<button class="col" data-a="c${c}" data-k="c${c}" aria-label="Thả vào cột ${c + 1}" ${canAct && drop(st.b, c) >= 0 ? '' : 'disabled'}>${cells}</button>`;
    }).join('');
    const who = st.over ? '' : `<p class="turnline"><span class="disc p${st.turn}"></span> Lượt của ${esc(names[st.turn])}</p>`;
    return `${who}<div class="frame">${cols}</div>`;
  },
};
