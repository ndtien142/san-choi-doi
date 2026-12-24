// Party decks played on one device passed around: Thật hay Thách, Bài Nhậu, Bài Cặp Đôi.
import { DECKS, PENALTY, fill } from './decks.js';
import { esc, ls, paint, shuffle, newSeed } from '../core.js';

export const MAX_PLAYERS = 12;

// Pure deck logic, exported for tests. A pile is a shuffled list of card indexes,
// refilled when empty so no card repeats before the whole pile is used.
export function pool(deck, kind, level, custom = []) {
  const base = deck.kinds[kind].cards.filter(([l]) => l <= level).map(([, t]) => t);
  return [...base, ...custom];
}

export function draw(st, deck, kind) {
  const all = pool(deck, kind, st.level, st.custom[kind] || []);
  if (!all.length) return null;
  let pile = (st.piles[kind] || []).filter((i) => i < all.length);
  if (!pile.length) pile = shuffle(all.map((_, i) => i), st);
  const i = pile.pop();
  return { text: all[i], piles: { ...st.piles, [kind]: pile } };
}

export function mountParty(el, deckId) {
  const D = DECKS[deckId];
  const key = `party:${deckId}`;
  const saved = ls.get(key) || {};
  const custom = ls.get(`${key}:custom`) || {};
  let st = {
    seed: newSeed(),
    players: Array.isArray(saved.players) ? saved.players.slice(0, D.max || MAX_PLAYERS) : D.max ? ['Người ấy 1', 'Người ấy 2'] : [],
    level: saved.level || 1, pen: saved.pen || 'nuoc', adult: false,
    custom, piles: {}, turn: 0, card: null, swaps: 0, tally: {}, started: false,
  };
  const save = () => ls.set(key, { players: st.players, level: st.level, pen: st.pen });

  function other() {
    if (st.players.length < 2) return st.players[0] || '';
    let j = Math.floor(Math.random() * (st.players.length - 1));
    if (j >= st.turn) j++;
    return st.players[j];
  }
  const penFn = () => PENALTY[st.pen].x;

  function pick(kind) {
    const r = draw(st, D, kind);
    if (!r) return;
    st.piles = r.piles;
    st.card = { kind, text: fill(r.text, { A: st.players[st.turn], B: other(), pen: penFn() }) };
    render();
  }

  function next(done) {
    const who = st.players[st.turn];
    const t = st.tally[who] || [0, 0];
    st.tally = { ...st.tally, [who]: done ? [t[0] + 1, t[1]] : [t[0], t[1] + 1] };
    st.turn = (st.turn + 1) % st.players.length;
    st.card = null; st.swaps = 0;
    render();
  }

  function setup() {
    const needAdult = deckId === 'drink' && st.pen === 'ruou';
    const ok = st.players.length >= D.min && (!needAdult || st.adult);
    const list = st.players.map((p, i) => `<li class="pchip">${esc(p)}${D.max ? '' : `<button class="x" data-a="rm${i}" data-k="rm${i}" aria-label="Xoá ${esc(p)}">×</button>`}</li>`).join('');
    const names = D.max
      ? `<div class="row">${st.players.map((p, i) => `<label class="sr" for="pn${i}">Tên người ${i + 1}</label><input id="pn${i}" data-n="${i}" maxlength="20" value="${esc(p)}">`).join('')}</div>`
      : `<div class="row"><label class="sr" for="pname">Tên người chơi</label><input id="pname" maxlength="20" placeholder="Tên người chơi" autocomplete="off">
         <button class="btn" data-a="add" data-k="add" ${st.players.length >= MAX_PLAYERS ? 'disabled' : ''}>Thêm</button></div><ul class="pchips">${list}</ul>`;
    const levels = D.levels.length > 1
      ? `<h3>Mức độ</h3><div class="row">${D.levels.map((l, i) => `<button class="chip${st.level === i + 1 ? ' on' : ''}" data-a="lv${i + 1}" data-k="lv${i + 1}" aria-pressed="${st.level === i + 1}">${l}</button>`).join('')}</div>
         <p class="note">Mỗi mức gồm cả các lá của mức nhẹ hơn.</p>` : '';
    const pens = deckId === 'drink'
      ? `<h3>Chịu phạt bằng</h3><div class="row">${Object.entries(PENALTY).map(([k, p]) => `<button class="chip${st.pen === k ? ' on' : ''}" data-a="pen:${k}" data-k="pen:${k}" aria-pressed="${st.pen === k}">${p.label}</button>`).join('')}</div>
         ${needAdult ? `<label class="check"><input type="checkbox" id="adult" ${st.adult ? 'checked' : ''}> Mọi người chơi đều từ 18 tuổi trở lên</label>
         <p class="warn">Uống có chừng mực. Ai không muốn uống thì đổi sang nước hoặc hít đất. Đã uống rượu bia thì không lái xe.</p>` : ''}` : '';
    const kinds = Object.entries(D.kinds);
    const ccount = kinds.reduce((s, [k]) => s + (st.custom[k]?.length || 0), 0);
    paint(el, `<section class="party setup">
      <h3>${D.max ? 'Hai bạn tên gì?' : 'Người chơi'}</h3>${names}
      ${levels}${pens}
      <details class="custom"><summary>Thêm lá của bạn${ccount ? ` (${ccount} lá)` : ''}</summary>
        ${kinds.map(([k, v]) => `<label for="cu-${k}">${kinds.length > 1 ? v.label : 'Lá bài'}: mỗi dòng một lá. Dùng {A} cho người đang rút, {B} cho một người khác${deckId === 'drink' ? ', {X1} {X2} {X3} cho mức phạt' : ''}.</label>
          <textarea id="cu-${k}" data-c="${k}" rows="3">${esc((st.custom[k] || []).join('\n'))}</textarea>`).join('')}
      </details>
      <p class="note">Lá nào thấy không thoải mái thì cứ bỏ qua, không ai bị ép.</p>
      <button class="btn gold" data-a="start" data-k="start" ${ok ? '' : 'disabled'}>Bắt đầu${st.players.length < D.min ? ` (cần ít nhất ${D.min} người)` : ''}</button>
    </section>`);
    const nm = el.querySelector('#pname');
    nm?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addName(); });
    el.querySelectorAll('[data-n]').forEach((i) => i.addEventListener('input', () => { st.players[+i.dataset.n] = i.value.trim() || `Người ấy ${+i.dataset.n + 1}`; save(); }));
    el.querySelectorAll('[data-c]').forEach((t) => t.addEventListener('change', () => {
      st.custom = { ...st.custom, [t.dataset.c]: t.value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 200).map((s) => s.slice(0, 300)) };
      st.piles = {};
      ls.set(`${key}:custom`, st.custom);
    }));
    el.querySelector('#adult')?.addEventListener('change', (e) => { st.adult = e.target.checked; setup(); });
  }

  function addName() {
    const i = el.querySelector('#pname');
    const v = i?.value.trim().slice(0, 20);
    if (!v || st.players.length >= MAX_PLAYERS) return;
    st.players = [...st.players, v]; save(); setup();
    el.querySelector('#pname')?.focus();
  }

  function play() {
    const who = st.players[st.turn];
    const kinds = Object.entries(D.kinds);
    const c = st.card;
    const tally = st.players.map((p) => { const t = st.tally[p] || [0, 0]; return `<li class="${p === who ? 'now' : ''}"><b>${esc(p)}</b><span>${t[0]} xong · ${t[1]} bỏ</span></li>`; }).join('');
    const face = c
      ? `<div class="pcard k-${c.kind}" role="status"><span class="ptag">${esc(D.kinds[c.kind].label)}</span><p>${esc(c.text)}</p><span class="pfoot">${esc(D.name)}</span></div>`
      : `<div class="pcard back" aria-hidden="true"><span class="pmark">${deckId === 'couple' ? '♥' : deckId === 'drink' ? '♣' : '?'}</span></div>`;
    const btns = c
      ? `<button class="btn" data-a="skip" data-k="skip">Bỏ qua</button>
         ${st.swaps < 1 ? `<button class="btn ghost" data-a="swap" data-k="swap">Đổi lá</button>` : ''}
         <button class="btn gold" data-a="done" data-k="done">${deckId === 'drink' ? 'Lá tiếp' : 'Đã làm xong'}</button>`
      : kinds.map(([k, v]) => `<button class="btn gold big-btn" data-a="k:${k}" data-k="k:${k}">${kinds.length > 1 ? v.label : 'Rút bài'}</button>`).join('');
    paint(el, `<section class="party">
      <div class="row"><button class="btn ghost" data-a="setup" data-k="setup">Sửa người chơi</button>
        ${D.levels.length > 1 ? `<span class="chip">Mức ${esc(D.levels[st.level - 1])}</span>` : `<span class="chip">Phạt: ${esc(PENALTY[st.pen].label)}</span>`}</div>
      <p class="turnline big">Lượt của ${esc(who)}</p>
      <div class="pstage">${face}</div>
      <div class="row center">${btns}</div>
      ${deckId === 'drink' ? '' : `<ul class="tally">${tally}</ul>`}
    </section>`);
  }

  const render = () => (st.started ? play() : setup());

  el.onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'add') return addName();
    if (/^rm\d+$/.test(a)) { st.players = st.players.filter((_, i) => i !== +a.slice(2)); save(); return setup(); }
    if (/^lv\d$/.test(a)) { st.level = +a[2]; st.piles = {}; save(); return setup(); }
    if (a.startsWith('pen:') && PENALTY[a.slice(4)]) { st.pen = a.slice(4); save(); return setup(); }
    if (a === 'start') { st.started = true; st.turn = Math.min(st.turn, st.players.length - 1); return play(); }
    if (a === 'setup') { st.started = false; st.card = null; return setup(); }
    if (a.startsWith('k:') && D.kinds[a.slice(2)]) return pick(a.slice(2));
    if (a === 'swap' && st.card) { st.swaps++; return pick(st.card.kind); }
    if (a === 'done') return next(true);
    if (a === 'skip') return next(false);
  };

  render();
  return { destroy() { el.onclick = null; } };
}
