// Xúc Xắc Nói Dối: screens. Entry (name, rooms, solo) and the table.
import * as E from './engine.js';
import { createTable, localRoom, newUid } from './net.js';
import { esc, die, dieBack, paint, ls, ss } from '../core.js';

const CODE_RE = /^[a-z0-9]{4}$/;
const newCode = () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');

export function mountLiar(el, { roomP, startCode = null, onLeave = () => {} }) {
  const uid = ss.get('ld:uid') || ss.set('ld:uid', newUid()); // per tab, so two tabs are two players
  let name = ls.get('ld:name') || '';
  let base = null, baseReady = false, table = null, named = null, code = null, solo = false, S = null;
  let rooms = [], lastLb = '', shakeOn = false;
  const ui = { q: 1, f: 2, hide: false, err: '', copied: false, seenBid: '' };

  roomP.then((r) => {
    base = r; baseReady = true;
    if (r) r.onPeers(() => { rooms = listRooms(); if (!table) drawEntry(); });
    if (startCode && r) enter(startCode, false);
    else draw();
  });

  function listRooms() {
    const seen = new Map();
    for (const p of base?.peers() || []) {
      const lb = p.presence?.lb;
      if (p.sameTab || !lb || typeof lb !== 'object' || !CODE_RE.test(lb.c)) continue;
      seen.set(lb.c, { c: lb.c, n: Math.min(6, lb.n | 0), h: String(lb.h || ''), ph: lb.ph === 'lobby' ? 'lobby' : 'play' });
    }
    return [...seen.values()];
  }

  // The host of a named room advertises it in the lobby everyone shares.
  function announce() {
    if (!base) return;
    const lb = !solo && table && S?.host && S.G ? { c: code, n: S.G.pl.length, h: name || 'Khách', ph: S.G.ph === 'lobby' ? 'lobby' : 'play' } : null;
    const key = JSON.stringify(lb);
    if (key !== lastLb) { lastLb = key; base.presence({ lb }).catch(() => {}); }
  }

  const diceStore = (c) => ({ get: () => ss.get(`ld:dice:${c}`), set: (v) => ss.set(`ld:dice:${c}`, v) });

  async function enter(c, isSolo, bots = 2) {
    leaveTable(false);
    c = String(c).toLowerCase().trim();
    if (!isSolo && !CODE_RE.test(c)) { ui.err = 'Mã phòng gồm 4 chữ hoặc số.'; return drawEntry(); }
    solo = isSolo; code = isSolo ? 'solo' : c; ui.err = '';
    let room = null;
    if (isSolo) room = localRoom();
    else {
      if (!base) { ui.err = 'Chơi online cần mở trang này trên claude.ai.'; return drawEntry(); }
      try { room = named = await base.join('ld-' + c); }
      catch (e) { ui.err = `Không vào được phòng (${e?.code || 'lỗi mạng'}). Thử lại sau.`; return drawEntry(); }
      try { history.replaceState(null, '', '#phong-' + c); } catch {}
    }
    table = createTable(room, { u: uid, n: name || 'Khách' }, code, {
      store: diceStore(code),
      onChange(s) { S = s; announce(); drawTable(); },
    });
    if (isSolo) setTimeout(() => { table?.setBots(bots); }, 30);
    drawTable();
  }

  function leaveTable(redraw = true) {
    table?.destroy(); table = null; S = null;
    named?.leave?.().catch?.(() => {}); named = null;
    announce();
    if (redraw) { try { history.replaceState(null, '', '#xuc-xac-noi-doi'); } catch {} draw(); }
  }

  const draw = () => (table ? drawTable() : drawEntry());

  // ---- entry ------------------------------------------------------------
  function drawEntry() {
    if (!el.querySelector('#ld-entry')) {
      el.innerHTML = `
      <section id="ld-entry" class="entry">
        <div class="entry-main">
          <label for="ld-name">Tên của bạn</label>
          <input id="ld-name" maxlength="20" autocomplete="nickname" placeholder="Ví dụ: Lan" value="${esc(name)}">
          <div class="row">
            <button id="ld-new" class="btn gold">Tạo phòng mới</button>
          </div>
          <label for="ld-code">Có mã phòng rồi?</label>
          <div class="row">
            <input id="ld-code" maxlength="4" autocapitalize="off" autocomplete="off" placeholder="abcd" class="code-in">
            <button id="ld-join" class="btn">Vào phòng</button>
          </div>
          <p id="ld-err" class="err" role="alert"></p>
          <p id="ld-net" class="note"></p>
        </div>
        <div class="entry-side">
          <h3>Phòng đang mở</h3>
          <ul id="ld-rooms" class="rooms"></ul>
          <h3>Chơi với máy</h3>
          <div class="row">
            <label for="ld-bots" class="sr">Số máy</label>
            <select id="ld-bots"><option value="1">1 máy</option><option value="2" selected>2 máy</option><option value="3">3 máy</option><option value="4">4 máy</option><option value="5">5 máy</option></select>
            <button id="ld-solo" class="btn">Chơi ngay</button>
          </div>
        </div>
      </section>`;
      const $ = (s) => el.querySelector(s);
      $('#ld-name').addEventListener('input', (e) => { name = e.target.value.trim().slice(0, 20); ls.set('ld:name', name); });
      $('#ld-new').addEventListener('click', () => enter(newCode(), false));
      $('#ld-join').addEventListener('click', () => enter($('#ld-code').value, false));
      $('#ld-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(e.target.value, false); });
      $('#ld-solo').addEventListener('click', () => enter('solo', true, +$('#ld-bots').value));
      $('#ld-rooms').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) enter(b.dataset.room, false); });
    }
    const $ = (s) => el.querySelector(s);
    $('#ld-err').textContent = ui.err;
    $('#ld-net').textContent = !baseReady ? 'Đang kết nối…' : base ? 'Đã kết nối. Bạn bè được chia sẻ trang này sẽ thấy phòng của bạn.' : 'Ở đây không chơi online được (cần mở trên claude.ai và được chia sẻ trang). Vẫn chơi với máy được.';
    for (const id of ['#ld-new', '#ld-join']) $(id).disabled = !base;
    $('#ld-rooms').innerHTML = rooms.length
      ? rooms.map((r) => `<li><button class="room" data-room="${esc(r.c)}"><b>${esc(r.c.toUpperCase())}</b><span>${esc(r.h)} · ${r.n}/6${r.ph === 'play' ? ' · đang chơi' : ''}</span></button></li>`).join('')
      : `<li class="empty">${base ? 'Chưa có phòng nào. Tạo một phòng rồi gửi mã cho bạn bè.' : '—'}</li>`;
  }

  // ---- table ------------------------------------------------------------
  function drawTable() {
    if (!table) return;
    const s = S;
    if (!s?.G) { paint(el, `<section class="table"><p class="wait">Đang vào phòng…</p>${bar()}</section>`); bind(); return; }
    const G = s.G;
    const nameOf = (u) => esc(G.pl.find((p) => p.u === u)?.n || '?');
    const total = E.totalDice(G);
    if (s.myTurn) {
      const key = JSON.stringify(G.bid) + G.r;
      if (ui.seenBid !== key) {
        ui.seenBid = key;
        if (G.opt.wild && ui.f === 1) ui.f = 2;
        ui.q = Math.max(1, E.minQty(G.bid, ui.f));
      }
    }
    const rolledR = Object.fromEntries(s.peers.map((p) => [p.u, p.rolled]));
    const seats = (G.pl || []).map((p, i) => {
      const tags = [];
      if (p.u === s.hostU) tags.push('chủ phòng');
      if (p.b) tags.push('máy');
      if (p.u === uid) tags.push('bạn');
      let st = '';
      if (G.ph === 'lobby') st = 'sẵn sàng';
      else if (p.d <= 0) st = 'bị loại';
      else if (G.ph === 'roll') st = p.b || rolledR[p.u] === G.r ? 'đã lắc' : 'đang lắc…';
      else if (G.ph === 'bid' && i === G.t) st = 'đang nghĩ…';
      const cup = G.ph === 'lobby' ? '' : (G.ph === 'res' || G.ph === 'over') && G.res?.hands?.[p.u]
        ? G.res.hands[p.u].map((v) => die(v, hit(G, v) ? 'hit sm' : 'sm')).join('')
        : Array.from({ length: p.d }, () => dieBack('sm')).join('');
      return `<li class="seat${i === G.t && G.ph === 'bid' ? ' turn' : ''}${p.d <= 0 && G.ph !== 'lobby' ? ' out' : ''}${p.u === uid ? ' me' : ''}">
        <b>${esc(p.n)}</b><span class="tags">${tags.join(' · ')}</span>
        <span class="cup">${cup}</span><span class="st">${st}</span></li>`;
    }).join('');

    let center = '';
    if (G.ph === 'lobby') center = lobby(G, s);
    else if (G.ph === 'roll') center = `<p class="big">Lắc cốc!</p><p>Mỗi người tự lắc trên máy mình. Chỉ bạn thấy xúc xắc của bạn.</p>`;
    else if (G.ph === 'bid') center = G.bid
      ? `<p class="small">${nameOf(G.by)} đoán có ít nhất</p><p class="bid">${G.bid.q} × ${die(G.bid.f, 'lg')}</p><p class="small">trên toàn bàn (${total} viên${G.opt.wild ? ', mặt 1 tính là mặt nào cũng được' : ''})</p>`
      : `<p class="big">${nameOf(G.pl[G.t].u)} mở lời đầu tiên</p><p>Bàn có ${total} viên xúc xắc.</p>`;
    else if (G.ph === 'reveal') center = `<p class="big">${nameOf(G.caller)} hô: Nói dối!</p><p>Đang mở cốc…</p>`;
    else if (G.res) {
      const r = G.res;
      center = `<p class="small">${nameOf(r.by)} đoán ${r.bid.q} × ${die(r.bid.f, 'sm')} — thực tế có</p>
        <p class="bid">${r.actual} × ${die(r.bid.f, 'lg')}</p>
        <p class="verdict">${r.actual >= r.bid.q ? `Đoán đúng! ${nameOf(r.caller)} bắt nhầm, mất 1 viên.` : `Nói dối thật! ${nameOf(r.by)} mất 1 viên.`}</p>
        ${r.cheats?.length ? `<p class="warn">${r.cheats.map(nameOf).join(', ')} không mở cốc hoặc xúc xắc không khớp mã đã gửi: mất 1 viên.</p>` : ''}
        ${G.ph === 'over' ? `<p class="win">${G.win ? nameOf(G.win) + ' thắng cả ván!' : 'Hết người chơi.'}</p>` : ''}
        ${s.host ? (G.ph === 'over' ? `<button class="btn gold" data-a="lobby" data-k="lobby">Ván mới</button>` : `<button class="btn" data-a="next" data-k="next">Vòng tiếp</button>`) : G.ph === 'over' ? `<p class="small">Chờ chủ phòng mở ván mới.</p>` : ''}`;
    }

    const mine = s.myDice;
    const meSeat = s.seat >= 0 ? G.pl[s.seat] : null;
    let mineHtml = '';
    if (G.ph !== 'lobby' && meSeat && meSeat.d > 0) {
      if (s.needRoll) mineHtml = `<button class="shake" data-a="roll" data-k="roll" aria-label="Lắc cốc">${cupSvg(true)}<span>Lắc!</span></button>${shakeHint()}`;
      else if (mine) mineHtml = `<div class="mine"><div class="dice">${ui.hide ? mine.map(() => dieBack()).join('') : mine.map((v) => die(v, G.bid && hit(G, v) ? 'hit' : '')).join('')}</div>
        <button class="link" data-a="hide" data-k="hide">${ui.hide ? 'Xem lại xúc xắc' : 'Che xúc xắc'}</button></div>`;
    } else if (G.ph !== 'lobby' && s.seat < 0) mineHtml = `<p class="note">Bạn đang xem. Ván sau sẽ có chỗ cho bạn.</p>`;
    else if (meSeat && meSeat.d <= 0 && G.ph !== 'over') mineHtml = `<p class="note">Bạn đã hết xúc xắc. Ngồi xem tiếp nhé.</p>`;

    let controls = '';
    if (s.myTurn) {
      const legal = E.legalBid({ q: ui.q, f: ui.f }, G.bid, total, G.opt.wild);
      controls = `<div class="controls">
        <div class="qty"><button class="btn sq" data-a="q-" data-k="q-" aria-label="Bớt">−</button><output aria-live="polite">${ui.q}</output><button class="btn sq" data-a="q+" data-k="q+" aria-label="Thêm">+</button></div>
        <div class="faces">${[1, 2, 3, 4, 5, 6].map((f) => `<button class="face${ui.f === f ? ' on' : ''}" data-a="f${f}" data-k="f${f}" ${G.opt.wild && f === 1 ? 'disabled' : ''} aria-pressed="${ui.f === f}">${die(f, 'sm')}</button>`).join('')}</div>
        <div class="row"><button class="btn gold" data-a="bid" data-k="bid" ${legal ? '' : 'disabled'}>Tố ${ui.q} × mặt ${ui.f}</button>
        ${G.bid ? `<button class="btn red" data-a="liar" data-k="liar">Bắt: Nói dối!</button>` : ''}</div>
      </div>`;
    }

    const log = G.log?.length ? `<ol class="log">${G.log.map((l) => `<li>${nameOf(l.u)}: ${l.liar ? 'Nói dối!' : `${l.q} × ${die(l.f, 'xs')}`}</li>`).join('')}</ol>` : '';
    paint(el, `<section class="table">${bar()}<ul class="seats">${seats}</ul>
      <div class="felt">${center}${log}</div>
      <div class="hand">${mineHtml}${controls}</div></section>`);
    bind();
  }

  function lobby(G, s) {
    const n = G.pl.length;
    if (!s.host) return `<p class="big">Chờ ${esc(s.hostName || 'chủ phòng')} bắt đầu</p><p>${n} người trong phòng${solo ? '' : `. Gửi mã <b>${esc(code.toUpperCase())}</b> cho bạn bè`}.</p>`;
    const bots = G.bots | 0;
    return `<p class="big">${solo ? 'Bàn với máy' : `Phòng ${esc(code.toUpperCase())}`}</p>
      ${solo ? '' : `<p>Gửi mã cho bạn bè để họ vào. Cần 2 đến 6 người, có thể thêm máy.</p>`}
      <div class="opts">
        <div class="opt"><span>Máy chơi cùng</span><button class="btn sq" data-a="b-" data-k="b-" aria-label="Bớt máy">−</button><output>${bots}</output><button class="btn sq" data-a="b+" data-k="b+" aria-label="Thêm máy">+</button></div>
        <div class="opt"><span>Xúc xắc mỗi người</span>${[3, 4, 5].map((k) => `<button class="chip${G.opt.start === k ? ' on' : ''}" data-a="s${k}" data-k="s${k}" aria-pressed="${G.opt.start === k}">${k}</button>`).join('')}</div>
        <div class="opt"><span>Mặt 1 là mặt tự do</span><button class="chip${G.opt.wild ? ' on' : ''}" data-a="wild" data-k="wild" aria-pressed="${G.opt.wild}">${G.opt.wild ? 'Bật' : 'Tắt'}</button></div>
      </div>
      <button class="btn gold" data-a="start" data-k="start" ${n >= 2 ? '' : 'disabled'}>Bắt đầu (${n} người)</button>`;
  }

  function bar() {
    return `<div class="bar"><button class="btn ghost" data-a="leave" data-k="leave">← Rời bàn</button>
      ${solo ? '<span class="chip">Chơi với máy</span>' : `<span class="chip">Mã phòng <b>${esc((code || '').toUpperCase())}</b></span><button class="btn ghost" data-a="copy" data-k="copy">${ui.copied ? 'Đã chép' : 'Chép mã'}</button>`}</div>`;
  }

  const hit = (G, v) => G.bid && (v === G.bid.f || (G.opt.wild && v === 1 && G.bid.f !== 1)) || (G.res && (v === G.res.bid.f || (G.opt.wild && v === 1 && G.res.bid.f !== 1)));

  function bind() {
    el.querySelector('.table')?.addEventListener('click', onClick);
  }

  function onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !table) return;
    const a = b.dataset.a, G = S?.G;
    if (a === 'leave') return leaveTable();
    if (a === 'copy') {
      navigator.clipboard?.writeText(`Vào chơi Xúc Xắc Nói Dối với mình: mã phòng ${code.toUpperCase()}`).then(() => { ui.copied = true; drawTable(); setTimeout(() => { ui.copied = false; drawTable(); }, 1800); }, () => {});
      return;
    }
    if (a === 'roll') return doRoll(b);
    if (a === 'hide') ui.hide = !ui.hide;
    if (a === 'q-') ui.q = Math.max(1, ui.q - 1);
    if (a === 'q+') ui.q = Math.min(E.totalDice(G), ui.q + 1);
    if (/^f\d$/.test(a)) { ui.f = +a[1]; ui.q = Math.max(ui.q, E.minQty(G.bid, ui.f)); }
    if (a === 'bid') table.bid(ui.q, ui.f);
    if (a === 'liar') table.liar();
    if (a === 'start') table.start();
    if (a === 'next') table.next();
    if (a === 'lobby') table.toLobby();
    if (a === 'b-' || a === 'b+') table.setBots((G.bots | 0) + (a === 'b+' ? 1 : -1));
    if (/^s\d$/.test(a)) table.setOpt({ start: +a[1] });
    if (a === 'wild') table.setOpt({ wild: !G.opt.wild });
    drawTable();
  }

  function doRoll(btn) {
    btn?.classList.add('shaking');
    setTimeout(() => table?.roll(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650);
  }

  // Shaking the phone rolls too, where the browser lets the page read motion.
  function shakeHint() {
    if (!('DeviceMotionEvent' in window) || !matchMedia('(pointer: coarse)').matches) return '';
    return shakeOn ? `<p class="note">Lắc điện thoại để lắc cốc.</p>` : `<button class="link" data-a="motion" data-k="motion">Dùng lắc điện thoại</button>`;
  }
  el.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-a="motion"]')) return;
    try {
      const perm = await window.claude?.use?.('permissions');
      if (perm?.request) await perm.request(['motion']);
      if (typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission();
    } catch {}
    let heard = false, lastShake = 0;
    addEventListener('devicemotion', (ev) => {
      heard = true;
      const g = ev.accelerationIncludingGravity || {};
      const m = Math.hypot(g.x || 0, g.y || 0, g.z || 0);
      if (m > 24 && Date.now() - lastShake > 1500 && S?.needRoll) { lastShake = Date.now(); doRoll(el.querySelector('.shake')); }
    });
    shakeOn = true; drawTable();
    setTimeout(() => { if (!heard) { shakeOn = false; ui.err = ''; drawTable(); const n = el.querySelector('.hand'); n?.insertAdjacentHTML('beforeend', '<p class="note">Ở đây không đọc được cảm biến lắc. Bấm nút Lắc nhé.</p>'); } }, 1500);
  });

  draw();
  return { destroy() { leaveTable(false); } };
}

export function cupSvg(big) {
  return `<svg viewBox="0 0 120 120" class="cupsvg${big ? ' big' : ''}" aria-hidden="true">
    <ellipse cx="60" cy="104" rx="44" ry="9" fill="#000" opacity=".25"/>
    <path d="M24 100 L34 26 Q60 16 86 26 L96 100 Q60 112 24 100Z" fill="#8f2a22"/>
    <path d="M24 100 L34 26 Q44 22 52 21 L46 104 Q32 104 24 100Z" fill="#b8432f"/>
    <path d="M82 25 L96 100 Q90 103 84 104 L74 22Z" fill="#5e1712"/>
    <path d="M33 33 Q60 24 87 33" stroke="#e9b44c" stroke-width="4" fill="none"/>
    <path d="M25 94 Q60 106 95 94" stroke="#e9b44c" stroke-width="5" fill="none"/>
    <ellipse cx="60" cy="25" rx="26" ry="6" fill="#3c0d0a"/>
    <path d="M44 60 q16 -10 32 0 q-16 10 -32 0Z" fill="#e9b44c" opacity=".85"/>
  </svg>`;
}
