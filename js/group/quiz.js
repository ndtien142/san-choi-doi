// Đố Vui Nhóm: multiple-choice questions for a group. One phone: the reader shows the
// question and taps who got it right. Online: everyone answers on their own phone, and a
// right answer scores more the faster it comes.
import { esc, ls, paint, shuffle } from '../core.js';
import { BANK } from './quiz-bank.js';
import { mountMultiOnline } from '../net/online-ui.js';
import { rnd32 } from '../net/hostnet.js';
import { hash32 } from './loto.js';

const TIME = 20, LETTERS = ['A', 'B', 'C', 'D'], COLORS = ['qa', 'qb', 'qc', 'qd'];
// Options in a fixed shuffled order per question, the same on every page. 0 is the right one.
export const optOrder = (qi) => shuffle([0, 1, 2, 3], { seed: hash32(BANK[qi][1]) | 0 });
const opt = (qi, k) => BANK[qi][2 + k];
const pickQs = (n) => { const all = BANK.map((_, i) => i); for (let i = all.length - 1; i > 0; i--) { const j = rnd32() % (i + 1); [all[i], all[j]] = [all[j], all[i]]; } return all.slice(0, n); };
const COUNTS = [10, 15, 20];
const qHead = (qi, i, n) => `<p class="q-meta">Câu ${i + 1}/${n} · ${esc(BANK[qi][0])}</p><h3 class="q-text">${esc(BANK[qi][1])}</h3>`;

// ---- one phone ----------------------------------------------------------
function mountLocal(el) {
  let S = ls.get('quiz:local') || { ph: 'setup', names: [], n: 10 };
  const save = () => ls.set('quiz:local', S);
  function draw() {
    if (S.ph === 'setup') {
      return paint(el, `<section class="party setup quiz"><h3>Người chơi</h3>
        <ul class="pchips">${S.names.map((n, i) => `<li class="pchip">${esc(n)} <button class="link" data-a="rm${i}" aria-label="Bỏ ${esc(n)}">✕</button></li>`).join('')}</ul>
        <div class="row"><input id="q-name" maxlength="20" placeholder="Tên người chơi"><button class="btn" data-a="add">Thêm</button></div>
        <h3>Số câu</h3><div class="row">${COUNTS.map((c) => `<button class="chip${S.n === c ? ' on' : ''}" data-a="n${c}" aria-pressed="${S.n === c}">${c} câu</button>`).join('')}</div>
        <button class="btn gold" data-a="start" ${S.names.length >= 1 ? '' : 'disabled'}>Bắt đầu</button>
        <p class="note">Một người cầm máy đọc câu hỏi, mọi người trả lời to. Lật đáp án rồi chạm tên những ai đúng.</p></section>`);
    }
    if (S.ph === 'end') {
      const rank = S.names.map((n, i) => ({ n, p: S.score[i] })).sort((a, b) => b.p - a.p);
      return paint(el, `<section class="quiz"><div class="over" role="status"><p class="win">${esc(rank[0].n)} dẫn đầu!</p>
        <ol class="rank">${rank.map((r) => `<li>${esc(r.n)}: ${r.p} câu đúng</li>`).join('')}</ol>
        <div class="row center"><button class="btn gold" data-a="again">Chơi lại</button><button class="btn ghost" data-a="setup">Đổi người chơi</button></div></div></section>`);
    }
    const qi = S.qs[S.i], order = optOrder(qi), open = S.ph === 'reveal';
    paint(el, `<section class="quiz">${qHead(qi, S.i, S.qs.length)}
      <div class="q-opts">${order.map((k, j) => `<div class="q-opt ${COLORS[j]}${open ? (k === 0 ? ' right' : ' dim') : ''}"><b>${LETTERS[j]}</b>${esc(opt(qi, k))}</div>`).join('')}</div>
      ${open ? `<h3>Ai trả lời đúng?</h3><div class="row">${S.names.map((n, i) => `<button class="chip${S.got.includes(i) ? ' on' : ''}" data-a="g${i}" aria-pressed="${S.got.includes(i)}">${esc(n)}</button>`).join('')}</div>
        <div class="row center"><button class="btn gold" data-a="next">${S.i + 1 < S.qs.length ? 'Câu tiếp' : 'Xem kết quả'}</button></div>`
        : '<div class="row center"><button class="btn gold big-btn" data-a="reveal">Lật đáp án</button></div>'}
      <ul class="tally">${S.names.map((n, i) => `<li><b>${esc(n)}</b><span>${S.score[i]} đúng</span></li>`).join('')}</ul></section>`);
  }
  const begin = () => { S = { ...S, ph: 'q', qs: pickQs(S.n), i: 0, score: S.names.map(() => 0), got: [] }; };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'add') { const v = el.querySelector('#q-name').value.trim().slice(0, 20); if (v && S.names.length < 30) S.names = [...S.names, v]; }
    else if (a.startsWith('rm')) S.names = S.names.filter((_, i) => i !== +a.slice(2));
    else if (/^n\d+$/.test(a)) S.n = +a.slice(1);
    else if (a === 'start' || a === 'again') begin();
    else if (a === 'setup') S = { ph: 'setup', names: S.names, n: S.n };
    else if (a === 'reveal') S.ph = 'reveal';
    else if (/^g\d+$/.test(a)) { const i = +a.slice(1); S.got = S.got.includes(i) ? S.got.filter((x) => x !== i) : [...S.got, i]; }
    else if (a === 'next') {
      S.score = S.score.map((p, i) => p + (S.got.includes(i) ? 1 : 0));
      S = S.i + 1 < S.qs.length ? { ...S, ph: 'q', i: S.i + 1, got: [] } : { ...S, ph: 'end' };
    }
    save(); draw();
    if (a === 'add') el.querySelector('#q-name')?.focus();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'q-name') el.querySelector('[data-a="add"]').click(); });
  draw();
  return { destroy() {} };
}

// ---- online --------------------------------------------------------------
const seenAt = {};
const points = (ms) => 500 + Math.round(500 * Math.max(0, 1 - ms / (TIME * 1000)));
function reveal(st) {
  const qi = st.qs[st.i], score = { ...st.score }, last = {};
  for (const [u, [k, ms]] of Object.entries(st.ans)) { last[u] = k === 0 ? points(ms) : 0; score[u] = (score[u] || 0) + last[u]; }
  return { ...st, ph: 'r', score, last, right: qi };
}
const ranking = (st) => Object.keys(st.nm).map((u) => ({ u, n: st.nm[u], p: st.score[u] || 0 })).sort((a, b) => b.p - a.p);

export const quizMulti = {
  id: 'do-vui', min: 1, max: 30, anyone: true,
  start: () => ({ order: [], names: [], nm: {}, qs: pickQs(ls.get('quiz:local')?.n || 10), i: 0, ph: 'q', t0: Date.now(), ans: {}, score: {}, last: {}, over: null }),
  act(st, pi, a, byHost, who) {
    if (st.over) return null;
    const m = /^a([0-3])$/.exec(a);
    if (m && who && st.ph === 'q' && !st.ans[who.u]) return { ...st, nm: { ...st.nm, [who.u]: who.n }, ans: { ...st.ans, [who.u]: [+m[1], Date.now() - st.t0] } };
    if (a === 'next' && byHost) {
      if (st.ph === 'q') return reveal(st);
      if (st.i + 1 < st.qs.length) return { ...st, i: st.i + 1, ph: 'q', t0: Date.now(), ans: {}, last: {} };
      const r = ranking(st);
      return { ...st, names: r.map((x) => x.n), over: { win: r.length > 1 && r[0].p === r[1].p ? -1 : 0 } };
    }
    return null;
  },
  tick: (st, now) => (st.ph === 'q' && !st.over && now - st.t0 > TIME * 1000 + 500 ? reveal(st) : st),
  drop: (st) => st,
  view(st, { u, host }) {
    const qi = st.qs[st.i], order = optOrder(qi), mine = st.ans[u], open = st.ph === 'r';
    const key = `${st.i}`;
    seenAt[key] ??= Date.now();
    const left = Math.max(0, TIME - (Date.now() - seenAt[key]) / 1000);
    const answered = Object.keys(st.ans).length;
    const opts = order.map((k, j) => {
      const cls = `q-opt ${COLORS[j]}${open ? (k === 0 ? ' right' : mine?.[0] === k ? ' wrong' : ' dim') : mine ? (mine[0] === k ? ' picked' : ' dim') : ''}`;
      return `<button class="${cls}" data-a="a${k}" data-k="a${k}" ${!open && !mine ? '' : 'disabled'}><b>${LETTERS[j]}</b>${esc(opt(qi, k))}</button>`;
    }).join('');
    const top = ranking(st).slice(0, 8).map((r, i) => `<li class="${r.u === u ? 'now' : ''}"><b>${i + 1}. ${esc(r.n)}</b><span>${r.p}${open && st.last[r.u] ? ` (+${st.last[r.u]})` : ''}</span></li>`).join('');
    return `<section class="quiz">${qHead(qi, st.i, st.qs.length)}
      ${open ? '' : `<div class="q-timer"><i style="animation-duration:${TIME}s;animation-delay:-${(TIME - left).toFixed(1)}s"></i></div>`}
      <div class="q-opts">${opts}</div>
      <p class="note center-text">${open ? (mine ? (mine[0] === 0 ? `Đúng rồi! +${st.last[u]} điểm` : 'Sai mất rồi.') : 'Bạn chưa trả lời câu này.') : mine ? `Đã chọn. ${answered} người đã trả lời, chờ lật đáp án…` : 'Chọn nhanh, đúng càng nhanh càng nhiều điểm.'}</p>
      ${host ? `<div class="row center"><button class="btn gold" data-a="next" data-k="next">${open ? (st.i + 1 < st.qs.length ? 'Câu tiếp' : 'Xem kết quả') : `Lật đáp án (${answered} đã trả lời)`}</button></div>` : ''}
      ${top ? `<ul class="tally">${top}</ul>` : ''}</section>`;
  },
  result: (st) => ranking(st).map((r) => `${r.n}: ${r.p} điểm`),
};

export const quiz = {
  id: 'do-vui', name: 'Đố Vui Nhóm', line: 'Câu hỏi bốn đáp án cho cả nhóm. Online thì ai đúng và nhanh hơn được nhiều điểm hơn.', who: '1–30 người · một máy hoặc online',
  rules: [
    'Mỗi câu có bốn đáp án, chỉ một đáp án đúng.',
    'Một máy: một người đọc câu hỏi, mọi người trả lời to, lật đáp án rồi chạm tên những ai đúng. Mỗi câu đúng được 1 điểm.',
    `Online: chủ phòng bắt đầu, mỗi người bấm đáp án trên máy mình trong ${TIME} giây. Đúng được 500 đến 1000 điểm, càng nhanh càng nhiều.`,
    'Chủ phòng lật đáp án và chuyển câu. Hết giờ thì tự lật.',
    'Hết các câu, ai nhiều điểm nhất thắng.'],
  modes: [['local', 'Một máy'], ['online', 'Online']],
  mount: (el, mode, roomP) => (mode === 'online' ? mountMultiOnline(el, { id: 'do-vui' }, quizMulti, roomP) : mountLocal(el)),
};
