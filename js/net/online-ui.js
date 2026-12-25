// Online screens: a shared room entry, the two-player card table and the party table.
import { createDuoTable } from './duonet.js';
import { createPartyTable } from './partynet.js';
import { createHostTable } from './hostnet.js';
import { newUid } from '../liar/net.js';
import { DECKS, PENALTY } from '../party/decks.js';
import { esc, ls, ss, paint } from '../core.js';

const CODE_RE = /^[a-z0-9]{4}$/;
const newCode = () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
const uid = () => ss.get('ld:uid') || ss.set('ld:uid', newUid());

// Name, create, join by code, and the open rooms of this game that hosts advertise in the lobby.
function roomEntry(el, { base, g, onEnter, note = '' }) {
  let err = '';
  const rooms = () => {
    const out = new Map();
    for (const p of base?.peers() || []) {
      const lb = p.presence?.lb2;
      if (!p.sameTab && lb && lb.g === g && CODE_RE.test(lb.c)) out.set(lb.c, { c: lb.c, n: Math.min(12, lb.n | 0), h: String(lb.h || '') });
    }
    return [...out.values()];
  };
  function draw() {
    if (!el.querySelector('#on-entry')) {
      el.innerHTML = `<section id="on-entry" class="entry"><div class="entry-main">
        <label for="on-name">Tên của bạn</label><input id="on-name" maxlength="20" autocomplete="nickname" placeholder="Ví dụ: Lan" value="${esc(ls.get('ld:name') || '')}">
        <div class="row"><button id="on-new" class="btn gold">Tạo phòng mới</button></div>
        <label for="on-code">Có mã phòng rồi?</label>
        <div class="row"><input id="on-code" maxlength="4" autocapitalize="off" autocomplete="off" placeholder="abcd" class="code-in"><button id="on-join" class="btn">Vào phòng</button></div>
        <p id="on-err" class="err" role="alert"></p><p class="note">${note}</p></div>
        <div class="entry-side"><h3>Phòng đang mở</h3><ul id="on-rooms" class="rooms"></ul></div></section>`;
      const $ = (s) => el.querySelector(s);
      $('#on-name').addEventListener('input', (e) => ls.set('ld:name', e.target.value.trim().slice(0, 20)));
      const go = (c) => { c = String(c).toLowerCase().trim(); if (!CODE_RE.test(c)) { err = 'Mã phòng gồm 4 chữ hoặc số.'; return draw(); } onEnter(c); };
      $('#on-new').addEventListener('click', () => go(newCode()));
      $('#on-join').addEventListener('click', () => go($('#on-code').value));
      $('#on-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e.target.value); });
      $('#on-rooms').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) go(b.dataset.room); });
    }
    el.querySelector('#on-err').textContent = err || (base ? '' : 'Ở đây không chơi online được: cần mở trang trên claude.ai và được chia sẻ trang.');
    for (const id of ['#on-new', '#on-join']) el.querySelector(id).disabled = !base;
    const rs = rooms();
    el.querySelector('#on-rooms').innerHTML = rs.length
      ? rs.map((r) => `<li><button class="room" data-room="${esc(r.c)}"><b>${esc(r.c.toUpperCase())}</b><span>${esc(r.h)} · ${r.n} người</span></button></li>`).join('')
      : `<li class="empty">${base ? 'Chưa có phòng nào. Tạo một phòng rồi gửi mã cho bạn bè.' : '—'}</li>`;
  }
  const off = base?.onPeers(() => { if (el.querySelector('#on-entry')) draw(); });
  draw();
  return { setErr(m) { err = m; draw(); }, destroy() { off?.(); } };
}

// Shared plumbing: entry, then join the named room and run a table until leave.
function onlineShell(el, { roomP, g, prefix, note, makeTable, render }) {
  let base = null, entry = null, named = null, table = null, code = null, lastLb = '';
  const announce = (lb) => {
    const k = JSON.stringify(lb);
    if (base && k !== lastLb) { lastLb = k; base.presence({ lb2: lb }).catch(() => {}); }
  };
  async function enter(c) {
    code = c;
    try { named = await base.join(`${prefix}-${c}`); }
    catch (e) { return entry?.setErr(`Không vào được phòng (${e?.code || 'lỗi mạng'}).`); }
    entry?.destroy(); entry = null;
    table = makeTable(named, { u: uid(), n: ls.get('ld:name') || 'Khách' }, c, (v) => {
      announce(v.lb ? { ...v.lb, c, g } : null);
      render(v, ctx);
    });
  }
  function leave() {
    table?.destroy(); table = null;
    named?.leave?.().catch?.(() => {}); named = null;
    announce(null);
    entry = roomEntry(el, { base, g, onEnter: enter, note });
  }
  const ctx = { leave, get code() { return code; }, get table() { return table; } };
  el.innerHTML = '<p class="wait">Đang kết nối…</p>';
  roomP.then((r) => { base = r; entry = roomEntry(el, { base, g, onEnter: enter, note }); });
  return { destroy() { table?.destroy(); named?.leave?.().catch?.(() => {}); announce(null); entry?.destroy(); } };
}

const bar = (ctx, extra = '') => `<div class="duobar"><button class="btn ghost" data-a="@leave" data-k="@leave">← Rời phòng</button>
  <span class="chip">Mã phòng <b>${esc((ctx.code || '').toUpperCase())}</b></span>${extra}</div>`;

// ---- two-player card games ----------------------------------------------
export function mountDuoOnline(el, G, A, roomP) {
  let sel = [], last = null;
  const shell = onlineShell(el, {
    roomP, g: G.id, prefix: `dn-${G.id}`,
    note: A.noDeal ? 'Mỗi người chơi trên máy của mình. Tạo phòng rồi gửi mã cho bạn bè.' : 'Bài được chia bằng mã hoá: máy nào cũng chỉ đọc được bài của mình. Hết ván, hai máy đối chiếu khoá để kiểm mọi lá đã đánh.',
    makeTable: (room, me, code, cb) => createDuoTable(room, me, code, A, { store: { get: () => ss.get(`dn:${G.id}:${code}`), set: (v) => ss.set(`dn:${G.id}:${code}`, v) }, onChange: (v) => cb({ ...v, lb: v.seat === 0 && v.phase === 'wait' ? { n: 1, h: me.n } : null }) }),
    render,
  });
  function render(v, ctx) {
    last = { v, ctx };
    const names = (v.seats || []).map((p) => String(p.n || 'Khách').slice(0, 20));
    let body;
    if (v.phase === 'wait') body = `<div class="cover"><p class="big">Chờ người thứ hai</p><p>Gửi mã <b>${esc(ctx.code.toUpperCase())}</b> cho bạn bè để họ vào phòng.</p></div>`;
    else if (v.phase === 'full') body = `<div class="cover"><p class="big">Phòng đã đủ 2 người</p><p>Tạo phòng khác để chơi nhé.</p></div>`;
    else if (v.phase === 'deal') body = `<div class="cover"><p class="big">Đang xáo và chia bài…</p><p class="note">Hai máy cùng xáo, không ai biết bài của người kia.</p></div>`;
    else if (v.phase === 'error') body = `<div class="cover"><p class="big">Có lỗi</p><p>${esc(v.msg)}</p></div>`;
    else {
      const st = { ...v.st, sel: v.st.sel ? sel.filter((c) => v.st.hands[v.seat].includes(c)) : undefined };
      const canAct = !v.closed && !v.err && st.turn === v.seat;
      const warn = Object.values(v.verified || {}).some((x) => x === false) ? '<p class="warn">Cảnh báo: ở một ván trước, có lá đối thủ đánh không khớp với bài được chia. Đối thủ có thể đã gian lận.</p>' : '';
      const errLine = v.err ? `<p class="warn">${v.err.seat === v.seat ? 'Nước đi của bạn bị từ chối.' : 'Đối thủ gửi một nước đi không hợp lệ.'} Ván này dừng lại.</p>` : '';
      let over = '';
      if (v.ended || (v.closed && st.over)) {
        over = `<div class="over" role="status"><p class="win">${st.over ? esc(st.over.win < 0 ? 'Hoà!' : names[st.over.win] + ' thắng!') : ''}</p>
          ${v.ended ? '' : v.ready ? `<p class="note">${v.oppReady ? '' : 'Chờ đối thủ…'}</p>` : `<button class="btn gold" data-a="@ready" data-k="@ready">Ván mới</button>`}</div>`;
      } else if (v.closed && v.ready && !v.oppReady) over = '<p class="note center-text">Chờ đối thủ bấm tiếp…</p>';
      body = `${warn}${errLine}${over}${G.view(st, { me: v.seat, mode: 'online', names, canAct })}`;
    }
    const score = v.carry?.score ? `<span class="chip">${esc(names[0] || '')} <b>${v.carry.score[0]}</b> – <b>${v.carry.score[1]}</b> ${esc(names[1] || '')}</span>` : '';
    paint(el, `${bar(ctx, score)}<section class="duo g-${G.id}">${body}</section>`);
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !last) return;
    const { v, ctx } = last, a = b.dataset.a, t = ctx.table;
    if (a === '@leave') { sel = []; last = null; return ctx.leave(); }
    if (!t || v.phase !== 'play') return;
    if (a === '@ready' || a === 'next') return t.ready();
    if (A.local(a)) {
      if (v.st.turn !== v.seat || v.closed) return;
      if (a === 'clear') sel = [];
      else { const c = +a.slice(1); sel = sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]; }
      return render(v, ctx);
    }
    const entry = A.entry(a, { ...v.st, sel }, v.seat, t.mine());
    if (entry) { sel = []; t.push(entry); }
  });
  return shell;
}

// ---- party decks --------------------------------------------------------
export function mountPartyOnline(el, deckId, roomP) {
  const D = DECKS[deckId];
  let last = null;
  const shell = onlineShell(el, {
    roomP, g: deckId, prefix: `pt-${deckId}`,
    note: 'Ai đến lượt thì rút bài trên máy mình, cả phòng cùng thấy lá bài.',
    makeTable: (room, me, code, cb) => createPartyTable(room, me, deckId, ls.get(`party:${deckId}:custom`) || {}, {
      onChange: (s) => cb({ ...s, lb: s.host && s.G?.ph === 'lobby' ? { n: s.G.players.length, h: me.n } : null }),
    }),
    render,
  });
  function render(s, ctx) {
    last = { s, ctx };
    const G = s.G;
    if (!G) return paint(el, `${bar(ctx)}<p class="wait">Đang vào phòng…</p>`);
    const names = G.players.map((p) => `<li class="pchip">${esc(p.n)}${p.u === s.me.u ? ' (bạn)' : ''}</li>`).join('');
    let body;
    if (G.ph === 'lobby') {
      const needAdult = deckId === 'drink' && G.pen === 'ruou';
      const ok = G.players.length >= D.min && (!needAdult || G.adult);
      body = `<section class="party setup"><h3>Trong phòng (${G.players.length})</h3><ul class="pchips">${names}</ul>
        ${s.host ? `${D.levels.length > 1 ? `<h3>Mức độ</h3><div class="row">${D.levels.map((l, i) => `<button class="chip${G.level === i + 1 ? ' on' : ''}" data-a="@lv${i + 1}" data-k="@lv${i + 1}" aria-pressed="${G.level === i + 1}">${l}</button>`).join('')}</div>` : ''}
          ${deckId === 'drink' ? `<h3>Chịu phạt bằng</h3><div class="row">${Object.entries(PENALTY).map(([k, p]) => `<button class="chip${G.pen === k ? ' on' : ''}" data-a="@pen:${k}" data-k="@pen:${k}" aria-pressed="${G.pen === k}">${p.label}</button>`).join('')}</div>
            ${needAdult ? `<label class="check"><input type="checkbox" id="on-adult" ${G.adult ? 'checked' : ''}> Mọi người trong phòng đều từ 18 tuổi trở lên</label><p class="warn">Uống có chừng mực. Đã uống rượu bia thì không lái xe.</p>` : ''}` : ''}
          <button class="btn gold" data-a="@start" data-k="@start" ${ok ? '' : 'disabled'}>Bắt đầu${G.players.length < D.min ? ` (cần ít nhất ${D.min} người)` : ''}</button>`
        : '<p class="note">Chờ chủ phòng chọn mức độ và bắt đầu.</p>'}
        <p class="note">Gửi mã <b>${esc(ctx.code.toUpperCase())}</b> cho bạn bè. Lá nào thấy không thoải mái thì cứ bỏ qua.</p></section>`;
    } else {
      const cur = G.players[G.turn];
      const mine = cur?.u === s.me.u, can = mine || s.host;
      const c = G.card;
      const kinds = Object.entries(D.kinds);
      const face = c
        ? `<div class="pcard k-${esc(c.kind)}" role="status"><span class="ptag">${esc(D.kinds[c.kind]?.label || '')}</span><p>${esc(c.text)}</p><span class="pfoot">${esc(D.name)}</span></div>`
        : `<div class="pcard back" aria-hidden="true"><span class="pmark">${deckId === 'couple' ? '♥' : deckId === 'drink' ? '♣' : '?'}</span></div>`;
      const btns = !can ? `<p class="note">Chờ ${esc(cur?.n || '')} rút bài…</p>`
        : c ? `<button class="btn" data-a="skip" data-k="skip">${mine ? 'Bỏ qua' : 'Bỏ lượt hộ'}</button>${G.swaps < 1 ? `<button class="btn ghost" data-a="swap" data-k="swap">Đổi lá</button>` : ''}<button class="btn gold" data-a="done" data-k="done">${deckId === 'drink' ? 'Lá tiếp' : 'Đã làm xong'}</button>`
        : kinds.map(([k, v]) => `<button class="btn gold big-btn" data-a="draw:${k}" data-k="draw:${k}">${kinds.length > 1 ? v.label : 'Rút bài'}${mine ? '' : ' (hộ)'}</button>`).join('');
      const tally = G.players.map((p) => { const t = G.tally[p.u] || [0, 0]; return `<li class="${p.u === cur?.u ? 'now' : ''}"><b>${esc(p.n)}</b><span>${t[0]} xong · ${t[1]} bỏ</span></li>`; }).join('');
      body = `<section class="party"><p class="turnline big">Lượt của ${esc(cur?.n || '')}${mine ? ' (bạn)' : ''}</p>
        <div class="pstage">${face}</div><div class="row center">${btns}</div>
        ${deckId === 'drink' ? '' : `<ul class="tally">${tally}</ul>`}
        ${s.host ? '<div class="row center"><button class="btn ghost" data-a="@lobby" data-k="@lobby">Về phòng chờ</button></div>' : ''}</section>`;
    }
    paint(el, `${bar(ctx, D.levels.length > 1 ? `<span class="chip">Mức ${esc(D.levels[G.level - 1] || '')}</span>` : `<span class="chip">Phạt: ${esc(PENALTY[G.pen]?.label || '')}</span>`)}${body}`);
    el.querySelector('#on-adult')?.addEventListener('change', (e) => ctx.table?.setAdult(e.target.checked));
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !last) return;
    const a = b.dataset.a, t = last.ctx.table;
    if (a === '@leave') { const ctx = last.ctx; last = null; return ctx.leave(); }
    if (!t) return;
    if (a.startsWith('@lv')) return t.setLevel(+a.slice(3));
    if (a.startsWith('@pen:')) return t.setPen(a.slice(5));
    if (a === '@start') return t.start();
    if (a === '@lobby') return t.toLobby();
    t.act(a);
  });
  return shell;
}

// ---- multi-player dice games ---------------------------------------------
export function mountMultiOnline(el, G, R, roomP) {
  let last = null, sel = null, selKey = '';
  const shell = onlineShell(el, {
    roomP, g: G.id, prefix: `mt-${G.id}`,
    note: `${R.min}–${R.max} người, mỗi người một máy. Người tạo phòng làm chủ phòng và bấm bắt đầu.`,
    makeTable: (room, me, code, cb) => createHostTable(room, me, R, {
      onChange: (s) => cb({ ...s, lb: s.host && s.G?.ph === 'lobby' ? { n: s.G.players.length, h: me.n } : null }),
    }),
    render,
  });
  function render(s, ctx) {
    last = { s, ctx };
    const g = s.G;
    if (!g) return paint(el, `${bar(ctx)}<p class="wait">Đang vào phòng…</p>`);
    let body;
    if (g.ph === 'lobby') {
      const chips = g.players.map((p) => `<li class="pchip">${esc(p.n)}${p.u === s.me.u ? ' (bạn)' : ''}</li>`).join('');
      body = `<section class="party setup"><h3>Trong phòng (${g.players.length}/${R.max})</h3><ul class="pchips">${chips}</ul>
        ${s.host ? `<button class="btn gold" data-a="@start" data-k="@start" ${g.players.length >= R.min ? '' : 'disabled'}>Bắt đầu${g.players.length < R.min ? ` (cần ít nhất ${R.min} người)` : ''}</button>` : '<p class="note">Chờ chủ phòng bắt đầu.</p>'}
        <p class="note">Gửi mã <b>${esc(ctx.code.toUpperCase())}</b> cho bạn bè để họ vào phòng.</p></section>`;
    } else {
      const st = g.st, me = st.order.indexOf(s.me.u);
      // Local choice (dice kept, bets placed) resets whenever the turn or round moves on.
      const key = `${st.turn}|${st.rolls}|${st.round}|${st.pause}|${st.house}`;
      if (key !== selKey) { selKey = key; sel = st.held ? st.held.slice() : [0, 0, 0, 0, 0, 0]; }
      const canAct = me >= 0 && !st.over && (st.turn === undefined ? (st.pause ? me === st.house || s.host : true) : st.turn === me);
      const over = st.over ? `<div class="over" role="status"><p class="win">${esc(st.over.win < 0 ? 'Hoà!' : st.names[st.over.win] + ' thắng!')}</p>
        <ol class="rank">${R.result(st).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
        ${s.host ? '<div class="row center"><button class="btn gold" data-a="@again" data-k="@again">Chơi lại</button><button class="btn ghost" data-a="@lobby" data-k="@lobby">Về phòng chờ</button></div>' : '<p class="note">Chờ chủ phòng mở ván mới.</p>'}</div>` : '';
      const watch = me < 0 && !st.over && !R.anyone ? '<p class="note center-text">Bạn vào giữa chừng nên đang xem. Ván sau sẽ được chơi.</p>' : '';
      body = `${over}${watch}<section class="duo g-${G.id}">${R.view(st, { me, names: st.names, canAct, sel, u: s.me.u, host: s.host })}</section>`;
    }
    paint(el, `${bar(ctx)}${body}`);
    if (g.ph === 'play') R.effect?.(g.st, { host: s.host });
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !last) return;
    const a = b.dataset.a, t = last.ctx.table, st = last.s.G?.st;
    if (a === '@leave') { const ctx = last.ctx; last = null; return ctx.leave(); }
    if (!t) return;
    if (a === '@start') return t.start();
    if (a === '@lobby') return t.toLobby();
    if (a === '@again') { t.toLobby(); return t.start(); }
    if (!st) return;
    // Dice kept and bets placed stay on this page until the roll or "Đặt xong".
    let m = /^h(\d)$/.exec(a);
    if (m) { sel[+m[1]] = !sel[+m[1]]; return render(last.s, last.ctx); }
    if (a === 'roll' && st.held) return t.act('R' + sel.map((x) => (x ? 1 : 0)).join(''));
    m = /^b(\d)$/.exec(a);
    if (m) { sel[+m[1]]++; return render(last.s, last.ctx); }
    if (a === 'clr') { sel = [0, 0, 0, 0, 0, 0]; return render(last.s, last.ctx); }
    if (a === 'done') return t.act('B' + sel.join(','));
    t.act(a);
  });
  return shell;
}
