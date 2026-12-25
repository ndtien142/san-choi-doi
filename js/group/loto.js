// Lô Tô: numbers 1–90 are called one by one; a ticket has 9 rows of 5 numbers, and the
// first player with a whole row called shouts "Kinh!". Three ways to play: one phone calls
// the numbers (paper or phone tickets around it), each phone keeps its own ticket, or online.
import { esc, ls, rand, paint } from '../core.js';
import { mountMultiOnline } from '../net/online-ui.js';
import { rnd32 } from '../net/hostnet.js';

const ROWS = 9, COLS = 9, PER_ROW = 5;
const colRange = (c) => (c === 0 ? [1, 9] : c === 8 ? [80, 90] : [c * 10, c * 10 + 9]);
export const hash32 = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// A ticket from a seed: rows[r][c] is the number in that cell, or 0 for a blank.
// Each row has 5 numbers; a column's numbers come from its tens and go down in order.
export function ticket(seed) {
  const st = { seed: seed | 0 };
  const rows = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  for (const row of rows) {
    const cols = [...Array(COLS).keys()];
    for (let k = 0; k < PER_ROW; k++) { const i = k + Math.floor(rand(st) * (COLS - k)); [cols[k], cols[i]] = [cols[i], cols[k]]; row[cols[k]] = -1; }
  }
  for (let c = 0; c < COLS; c++) {
    const [lo, hi] = colRange(c), pool = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    const need = rows.filter((r) => r[c] < 0).length;
    for (let k = 0; k < need; k++) { const i = k + Math.floor(rand(st) * (pool.length - k)); [pool[k], pool[i]] = [pool[i], pool[k]]; }
    const picked = pool.slice(0, need).sort((a, b) => a - b);
    let j = 0;
    for (const r of rows) if (r[c] < 0) r[c] = picked[j++];
  }
  return rows;
}
export const fullRow = (rows, has) => rows.findIndex((r) => r.every((v) => !v || has(v)));

// ---- voice -------------------------------------------------------------
function say(n) {
  try {
    const v = speechSynthesis.getVoices().find((x) => /^vi/i.test(x.lang));
    const u = new SpeechSynthesisUtterance(`Số ${n}`);
    u.lang = 'vi-VN'; if (v) u.voice = v; u.rate = 0.95;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch {}
}
const pickLeft = (called) => { const left = []; for (let i = 1; i <= 90; i++) if (!called.includes(i)) left.push(i); return left.length ? left[rnd32() % left.length] : 0; };

const board = (called) => `<div class="lt-board" aria-label="Bảng số đã gọi">${Array.from({ length: 90 }, (_, i) => `<span class="${called.includes(i + 1) ? 'on' : ''}${called.at(-1) === i + 1 ? ' last' : ''}">${i + 1}</span>`).join('')}</div>`;
const ball = (n, recent) => `<div class="lt-ball-wrap"><div class="lt-ball" aria-live="polite">${n ? `<span>${n}</span>` : '<small>Chưa gọi</small>'}</div>
  <p class="lt-recent">${recent.map((x) => `<b>${x}</b>`).join('')}</p></div>`;
const ticketHtml = (rows, marked, win, tap) => `<div class="lt-ticket${win >= 0 ? ' won' : ''}" role="grid" aria-label="Vé lô tô">${rows.map((r, ri) => `<div class="lt-row${ri === win ? ' kinh' : ''}" role="row">${r.map((v) => (v
  ? `<button class="lt-cell${marked(v) ? ' on' : ''}" role="gridcell" ${tap ? `data-a="m${v}" data-k="m${v}"` : 'tabindex="-1"'} aria-pressed="${marked(v)}">${v}</button>`
  : '<span class="lt-cell blank" role="gridcell"></span>')).join('')}</div>`).join('')}</div>`;
const AUTO = [0, 5, 8, 12];
const autoChips = (cur, prefix) => `<span class="note">Tự gọi:</span>${AUTO.map((s) => `<button class="chip${cur === s ? ' on' : ''}" data-a="${prefix}${s}" aria-pressed="${cur === s}">${s ? s + ' giây' : 'Tắt'}</button>`).join('')}`;

// ---- one phone calls the numbers ---------------------------------------
function mountCaller(el) {
  const S = ls.get('loto:call') || { called: [], auto: 0, voice: true };
  let timer = null;
  const save = () => ls.set('loto:call', S);
  function call() {
    const n = pickLeft(S.called);
    if (!n) return;
    S.called = [...S.called, n]; save();
    if (S.voice) say(n);
    draw();
  }
  function arm() { clearInterval(timer); timer = S.auto ? setInterval(call, S.auto * 1000) : null; }
  function draw() {
    const c = S.called;
    paint(el, `<section class="loto">${ball(c.at(-1), c.slice(-6, -1).reverse())}
      <div class="row center"><button class="btn gold big-btn" data-a="call" data-k="call" ${c.length < 90 ? '' : 'disabled'}>Gọi số</button></div>
      <div class="row center">${autoChips(S.auto, 'auto')}<button class="chip${S.voice ? ' on' : ''}" data-a="voice" aria-pressed="${S.voice}">Đọc số</button></div>
      <p class="note center-text">Đã gọi ${c.length}/90. Ai kinh thì đọc lại hàng số, đối chiếu với bảng dưới.</p>
      ${board(c)}
      <div class="row center"><button class="btn ghost" data-a="new" data-k="new">Ván mới</button></div></section>`);
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'call') call();
    else if (a.startsWith('auto')) { S.auto = +a.slice(4); save(); arm(); draw(); }
    else if (a === 'voice') { S.voice = !S.voice; save(); draw(); }
    else if (a === 'new' && (!S.called.length || confirm('Bắt đầu ván mới và xoá các số đã gọi?'))) { S.called = []; save(); draw(); }
  });
  arm(); draw();
  return { destroy() { clearInterval(timer); } };
}

// ---- each phone keeps its own ticket ------------------------------------
function mountTicket(el) {
  const S = ls.get('loto:ticket') || { seed: rnd32(), marks: [] };
  const save = () => ls.set('loto:ticket', S);
  function draw() {
    const rows = ticket(S.seed), has = (v) => S.marks.includes(v), win = fullRow(rows, has);
    paint(el, `<section class="loto">
      ${win >= 0 ? `<div class="over lt-kinh" role="status"><p class="win">KINH!</p><p>Đọc lại hàng: <b>${rows[win].filter(Boolean).join(' · ')}</b></p></div>` : '<p class="note center-text">Nghe gọi số trúng thì bấm vào ô để đánh dấu. Đủ 5 số một hàng là kinh.</p>'}
      ${ticketHtml(rows, has, win, true)}
      <div class="row center"><button class="btn ghost" data-a="clear" data-k="clear" ${S.marks.length ? '' : 'disabled'}>Xoá dấu</button><button class="btn ghost" data-a="swap" data-k="swap">Đổi vé khác</button></div></section>`);
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a[0] === 'm') { const v = +a.slice(1); S.marks = S.marks.includes(v) ? S.marks.filter((x) => x !== v) : [...S.marks, v]; }
    else if (a === 'clear') S.marks = [];
    else if (a === 'swap' && (!S.marks.length || confirm('Đổi sang vé khác? Các dấu đã đánh sẽ mất.'))) { S.seed = rnd32(); S.marks = []; }
    save(); draw();
  });
  draw();
  return { destroy() {} };
}

// ---- online: the host calls, every ticket marks itself -------------------
export const lotoMulti = {
  id: 'lo-to', min: 1, max: 30, anyone: true,
  start: () => ({ order: [], names: [], seed: rnd32(), called: [], auto: 0, at: 0, winners: [], over: null }),
  act(st, pi, a, byHost, who) {
    if (byHost && a === 'call' && !st.over) { const n = pickLeft(st.called); return n ? { ...st, called: [...st.called, n], at: Date.now() } : null; }
    if (byHost && /^auto\d+$/.test(a)) return { ...st, auto: Math.min(30, +a.slice(4)), at: Date.now() };
    if (a === 'kinh' && who && !st.winners.some((w) => w.u === who.u)) {
      // Several players may kinh on the same number; later numbers do not count once it is over.
      if (st.over && st.over.at !== st.called.length) return null;
      const rows = ticket(hash32(st.seed + ':' + who.u)), r = fullRow(rows, (v) => st.called.includes(v));
      if (r < 0) return null;
      const winners = [...st.winners, { u: who.u, n: who.n, row: rows[r].filter(Boolean) }];
      return { ...st, winners, names: winners.map((w) => w.n), over: { win: 0, at: st.called.length } };
    }
    return null;
  },
  tick: (st, now) => (st.auto && !st.over && st.called.length < 90 && now - st.at >= st.auto * 1000 ? { ...st, called: [...st.called, pickLeft(st.called)], at: now } : st),
  drop: (st) => st,
  view(st, { u, host }) {
    const rows = ticket(hash32(st.seed + ':' + u)), has = (v) => st.called.includes(v), win = fullRow(rows, has);
    const mine = st.winners.some((w) => w.u === u);
    return `<section class="loto">${ball(st.called.at(-1), st.called.slice(-6, -1).reverse())}
      ${host ? `<div class="row center"><button class="btn gold" data-a="call" data-k="call" ${st.over || st.called.length >= 90 ? 'disabled' : ''}>Gọi số</button>${autoChips(st.auto, 'auto')}</div>` : ''}
      <div class="row center"><button class="btn gold big-btn lt-kbtn" data-a="kinh" data-k="kinh" ${win >= 0 && !mine ? '' : 'disabled'}>KINH!</button>
        <button class="chip${ls.get('loto:voice') !== false ? ' on' : ''}" data-a="@voice">Đọc số</button></div>
      <p class="note center-text">Số được gọi tự đánh dấu trên vé của bạn. Đã gọi ${st.called.length}/90.</p>
      ${ticketHtml(rows, has, win, false)}
      <details><summary>Bảng số đã gọi</summary>${board(st.called)}</details></section>`;
  },
  result: (st) => st.winners.map((w) => `${w.n} kinh: ${w.row.join(' · ')}`),
  // Read each new number aloud on this phone (players can turn it off).
  effect(st) {
    const n = st.called.length;
    if (n > (lotoMulti._heard ?? n - 1) && ls.get('loto:voice') !== false) say(st.called.at(-1));
    lotoMulti._heard = n;
  },
};

export const loto = {
  id: 'lo-to', name: 'Lô Tô', line: 'Gọi số, dò vé, đủ năm số một hàng là kinh. Một máy gọi số, mỗi người một vé, hoặc online.', who: '2–30 người · ngồi cùng nhau hoặc online',
  rules: [
    'Mỗi vé có 9 hàng, mỗi hàng 5 số từ 1 đến 90.',
    'Người gọi bốc ngẫu nhiên từng số và đọc to. Ai có số đó trên vé thì đánh dấu.',
    'Ai đủ 5 số trong một hàng trước thì hô "Kinh!" và đọc lại hàng số để mọi người kiểm.',
    'Một máy gọi số: đặt máy giữa bàn, bấm Gọi số hoặc cho tự gọi, máy đọc số thành tiếng.',
    'Vé của tôi: mỗi người mở vé trên máy mình, nghe gọi số rồi tự đánh dấu.',
    'Online: chủ phòng gọi số, vé của mọi người tự dò; bấm KINH! thì chủ phòng kiểm vé ngay.',
    'Chỉ chơi vui, không cược tiền.'],
  modes: [['call', 'Một máy gọi số'], ['ticket', 'Vé của tôi'], ['online', 'Online']],
  mount(el, mode, roomP) {
    if (mode === 'call') return mountCaller(el);
    if (mode === 'ticket') return mountTicket(el);
    const m = mountMultiOnline(el, { id: 'lo-to' }, lotoMulti, roomP);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a="@voice"]')) { ls.set('loto:voice', ls.get('loto:voice') === false); e.target.closest('button').classList.toggle('on'); } }, true);
    return m;
  },
};
