// Ma Sói: the phone is the narrator. Pass it round to deal secret roles, then lay it in the
// middle. At night it calls each role by voice; that role opens their eyes and taps on the
// phone. In the morning it says who died; by day the village votes someone out.
import { esc, ls, paint, speak } from '../core.js';
import { rnd32 } from '../net/hostnet.js';

export const ROLES = {
  soi: { name: 'Ma Sói', team: 'soi', tip: 'Mỗi đêm cùng bầy sói chọn một người để cắn. Ban ngày giả làm dân lành.' },
  tientri: { name: 'Tiên Tri', team: 'dan', tip: 'Mỗi đêm soi một người để biết người đó có phải sói không.' },
  baove: { name: 'Bảo Vệ', team: 'dan', tip: 'Mỗi đêm che chở một người khỏi sói cắn. Không được bảo vệ cùng một người hai đêm liền.' },
  phuthuy: { name: 'Phù Thủy', team: 'dan', tip: 'Có một bình thuốc cứu và một bình thuốc độc, mỗi bình dùng một lần trong cả ván.' },
  thosan: { name: 'Thợ Săn', team: 'dan', tip: 'Khi chết (bị cắn hay bị treo), được bắn chết một người bất kỳ.' },
  dan: { name: 'Dân Làng', team: 'dan', tip: 'Không có phép gì. Lắng nghe, suy luận và bỏ phiếu treo sói.' },
};
export const wolvesFor = (n) => (n <= 8 ? 2 : n <= 11 ? 3 : 4);
const SPECIAL = ['tientri', 'baove', 'phuthuy', 'thosan'];
const minFor = { tientri: 5, baove: 6, phuthuy: 8, thosan: 9 };

export function dealRoles(n, extras) {
  const list = [...Array(wolvesFor(n)).fill('soi'), ...SPECIAL.filter((r) => extras[r] && n >= minFor[r])];
  while (list.length < n) list.push('dan');
  for (let i = n - 1; i > 0; i--) { const j = rnd32() % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
// Deaths at dawn: the bite fails if the target was guarded or healed; poison always kills.
export function dawn({ bite, guard, heal, poison }) {
  const dead = new Set();
  if (bite >= 0 && bite !== guard && !heal) dead.add(bite);
  if (poison >= 0) dead.add(poison);
  return [...dead];
}
export function winner(roles, alive) {
  const w = roles.filter((r, i) => alive[i] && r === 'soi').length, o = roles.filter((r, i) => alive[i] && r !== 'soi').length;
  return !w ? 'dan' : w >= o ? 'soi' : null;
}

const NIGHT = ['sleep', 'baove', 'soi', 'phuthuy', 'tientri'];
const CALL = {
  sleep: 'Màn đêm buông xuống. Cả làng nhắm mắt lại.',
  baove: 'Bảo Vệ mở mắt. Hãy chọn người bạn muốn bảo vệ đêm nay.',
  soi: 'Ma Sói mở mắt. Cả bầy thống nhất chọn một người để cắn.',
  phuthuy: 'Phù Thủy mở mắt.',
  tientri: 'Tiên Tri mở mắt. Hãy chọn một người để soi.',
};
const CLOSE = { baove: 'Bảo Vệ nhắm mắt.', soi: 'Ma Sói nhắm mắt.', phuthuy: 'Phù Thủy nhắm mắt.', tientri: 'Tiên Tri nhắm mắt.' };

export function mountWerewolf(el) {
  let S = ls.get('masoi') || { ph: 'setup', names: [], extras: { tientri: true, baove: true, phuthuy: true, thosan: true }, voice: true };
  let fake = null;
  const save = () => ls.set('masoi', S);
  const say = (t) => { if (S.voice) speak(t); };
  const has = (r) => S.roles.includes(r);
  const aliveOf = (r) => S.roles.some((x, i) => x === r && S.alive[i]);
  const alive = () => S.names.map((_, i) => i).filter((i) => S.alive[i]);
  const chips = (pre, ok = () => true, sel = -1) => `<div class="row">${alive().filter(ok).map((i) => `<button class="chip${sel === i ? ' on' : ''}" data-a="${pre}${i}">${esc(S.names[i])}</button>`).join('')}</div>`;

  // Night steps in order; a role that is in the game but dead still gets a pause, so nobody learns it died.
  function nextStep() {
    clearTimeout(fake);
    const N = S.night;
    if (N.step >= 0 && CLOSE[NIGHT[N.step]]) say(CLOSE[NIGHT[N.step]]);
    do N.step++; while (N.step < NIGHT.length && NIGHT[N.step] !== 'sleep' && !has(NIGHT[N.step]));
    if (N.step >= NIGHT.length) return morning();
    const r = NIGHT[N.step];
    setTimeout(() => say(CALL[r]), 900);
    if (r !== 'sleep' && r !== 'soi' && !aliveOf(r)) fake = setTimeout(() => { nextStep(); save(); draw(); }, 6000 + (rnd32() % 4000));
  }
  function morning() {
    const N = S.night, dead = dawn(N);
    dead.forEach((i) => { S.alive[i] = false; });
    S.lastGuard = N.guard;
    S.ph = 'morning'; S.dead = dead;
    say(`Trời sáng rồi, cả làng mở mắt. ${dead.length ? `Đêm qua ${dead.map((i) => S.names[i]).join(' và ')} đã chết.` : 'Đêm qua làng bình yên, không ai chết.'}`);
  }
  // After deaths: a dead Hunter shoots first, then check who has won.
  function settle(dead, then) {
    const h = dead.find((i) => S.roles[i] === 'thosan' && !S.shot);
    if (h != null) { S.ph = 'hunter'; S.hunter = h; S.then = then; say(`${S.names[h]} là Thợ Săn. Hãy chọn một người để bắn.`); return; }
    const w = winner(S.roles, S.alive);
    if (w) { S.ph = 'end'; S.win = w; say(w === 'soi' ? 'Ma Sói đã thắng.' : 'Dân làng đã thắng.'); return; }
    if (then === 'day') { S.ph = 'day'; S.day++; }
    else startNight();
  }
  function startNight() { S.ph = 'night'; S.night = { step: -1, guard: -1, bite: -1, heal: false, poison: -1, seen: null }; nextStep(); }

  function draw() {
    let h;
    if (S.ph === 'setup') {
      const n = S.names.length;
      h = `<section class="party setup"><h3>Người chơi (${n})</h3>
        <ul class="pchips">${S.names.map((x, i) => `<li class="pchip">${esc(x)} <button class="link" data-a="rm${i}" aria-label="Bỏ ${esc(x)}">✕</button></li>`).join('')}</ul>
        <div class="row"><input id="ms-name" maxlength="20" placeholder="Tên người chơi"><button class="btn" data-a="add">Thêm</button></div>
        <h3>Vai đặc biệt</h3><div class="row">${SPECIAL.map((r) => `<button class="chip${S.extras[r] ? ' on' : ''}" data-a="x:${r}" aria-pressed="${!!S.extras[r]}">${ROLES[r].name}${n < minFor[r] ? ` (từ ${minFor[r]} người)` : ''}</button>`).join('')}</div>
        <p class="note">${n >= 5 ? `${wolvesFor(n)} Ma Sói, ${SPECIAL.filter((r) => S.extras[r] && n >= minFor[r]).map((r) => ROLES[r].name).join(', ') || 'không vai đặc biệt'}, còn lại là Dân Làng.` : 'Cần ít nhất 5 người, vui nhất từ 8 người.'}</p>
        <button class="chip${S.voice ? ' on' : ''}" data-a="voice" aria-pressed="${S.voice}">Máy đọc lời dẫn</button>
        <button class="btn gold" data-a="start" ${n >= 5 ? '' : 'disabled'}>Chia vai</button></section>`;
    } else if (S.ph === 'deal') {
      const nm = esc(S.names[S.i]), r = ROLES[S.roles[S.i]];
      const mates = S.roles[S.i] === 'soi' ? S.names.filter((_, j) => j !== S.i && S.roles[j] === 'soi') : [];
      h = S.shown
        ? `<div class="cover ug-card" role="status"><p>${nm}, vai của bạn là</p><p class="ug-word">${r.name}</p><p class="note">${r.tip}</p>
            ${mates.length ? `<p>Đồng bọn: <b>${mates.map(esc).join(', ')}</b></p>` : ''}<button class="btn gold" data-a="hide">Đã nhớ, chuyển máy</button></div>`
        : `<div class="cover"><p class="big">Đưa máy cho ${nm}</p><p>Chỉ ${nm} được xem vai.</p><button class="btn gold big-btn" data-a="show">Tôi là ${nm}, xem vai</button></div>`;
    } else if (S.ph === 'night') {
      const N = S.night, r = NIGHT[N.step];
      let body;
      if (r === 'sleep') body = '<p>Đặt máy giữa bàn. Mọi người nhắm mắt, một người bấm nút rồi nhắm mắt theo.</p><button class="btn gold big-btn" data-a="nx">Bắt đầu đêm</button>';
      else if (!aliveOf(r) && r !== 'soi') body = '<p class="note">Đợi một chút…</p>';
      else if (r === 'baove') body = `<p>Chọn người được bảo vệ${S.lastGuard >= 0 ? ` (không chọn lại ${esc(S.names[S.lastGuard])})` : ''}:</p>${chips('g', (i) => i !== S.lastGuard)}`;
      else if (r === 'soi') body = `<p>Chọn người bị cắn:</p>${chips('b', (i) => S.roles[i] !== 'soi')}`;
      else if (r === 'phuthuy') {
        body = `<p>${N.bite >= 0 ? `Đêm nay <b>${esc(S.names[N.bite])}</b> bị cắn.` : 'Đêm nay không ai bị cắn.'}</p>
          ${S.potion.heal && N.bite >= 0 ? `<div class="row center"><button class="btn${N.heal ? ' gold' : ''}" data-a="heal">${N.heal ? 'Đã cứu ✓' : 'Dùng thuốc cứu'}</button></div>` : ''}
          ${S.potion.poison ? `<p>Dùng thuốc độc lên ai? (bỏ qua nếu không dùng)</p>${chips('p', (i) => S.roles[i] !== 'phuthuy', N.poison)}` : ''}
          <div class="row center"><button class="btn gold" data-a="nx">Xong</button></div>`;
      } else if (r === 'tientri') body = N.seen != null
        ? `<p class="ug-word">${esc(S.names[N.seen])} ${S.roles[N.seen] === 'soi' ? 'LÀ SÓI' : 'không phải sói'}</p><button class="btn gold" data-a="nx">Đã xem, nhắm mắt</button>`
        : `<p>Chọn người muốn soi:</p>${chips('s', (i) => S.roles[i] !== 'tientri')}`;
      h = `<div class="cover ms-night"><p class="ms-moon" aria-hidden="true">☾</p><p class="big">${CALL[r]}</p>${body}</div>`;
    } else if (S.ph === 'morning') {
      h = `<div class="cover"><p class="big">Trời sáng</p><p>${S.dead.length ? `Đêm qua <b>${S.dead.map((i) => esc(S.names[i])).join(' và ')}</b> đã chết.` : 'Đêm qua làng bình yên, không ai chết.'}</p>
        <button class="btn gold" data-a="day">Bắt đầu bàn bạc</button></div>`;
    } else if (S.ph === 'day') {
      h = `<section class="party"><p class="turnline big">Ngày thứ ${S.day}</p>
        <p class="note center-text">Cả làng bàn bạc rồi bỏ phiếu. Chạm vào người bị treo, hoặc bỏ qua nếu không đủ phiếu.</p>
        ${chips('v')}<div class="row center"><button class="btn ghost" data-a="nov">Không treo ai, đi ngủ</button></div>
        <ul class="tally">${S.names.map((x, i) => `<li class="${S.alive[i] ? '' : 'dead'}"><b>${esc(x)}</b><span>${S.alive[i] ? 'còn sống' : 'đã chết'}</span></li>`).join('')}</ul></section>`;
    } else if (S.ph === 'hunter') {
      h = `<div class="cover"><p class="big">${esc(S.names[S.hunter])} là Thợ Săn</p><p>Chọn một người để bắn:</p>${chips('h', (i) => i !== S.hunter)}<button class="btn ghost" data-a="h-1">Không bắn</button></div>`;
    } else {
      h = `<div class="over" role="status"><p class="win">${S.win === 'soi' ? 'Ma Sói thắng!' : 'Dân Làng thắng!'}</p>
        <ul class="tally">${S.names.map((x, i) => `<li class="${S.roles[i] === 'soi' ? 'now' : ''}${S.alive[i] ? '' : ' dead'}"><b>${esc(x)}</b><span>${ROLES[S.roles[i]].name}</span></li>`).join('')}</ul>
        <div class="row center"><button class="btn gold" data-a="start">Ván mới</button><button class="btn ghost" data-a="setup">Đổi người chơi</button></div></div>`;
    }
    const restart = S.ph !== 'setup' && S.ph !== 'end' ? '<div class="row center"><button class="btn ghost" data-a="quit">Dừng ván</button></div>' : '';
    paint(el, h + restart);
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a, num = +a.replace(/^\D+/, ''), N = S.night;
    if (a === 'add') { const v = el.querySelector('#ms-name').value.trim().slice(0, 20); if (v && S.names.length < 18) S.names = [...S.names, v]; }
    else if (a.startsWith('rm')) S.names = S.names.filter((_, i) => i !== num);
    else if (a.startsWith('x:')) S.extras = { ...S.extras, [a.slice(2)]: !S.extras[a.slice(2)] };
    else if (a === 'voice') S.voice = !S.voice;
    else if (a === 'start') S = { ...S, ph: 'deal', roles: dealRoles(S.names.length, S.extras), alive: S.names.map(() => true), i: 0, shown: false, potion: { heal: true, poison: true }, lastGuard: -1, day: 0, shot: false };
    else if (a === 'setup' || (a === 'quit' && confirm('Dừng ván này?'))) { clearTimeout(fake); S = { ph: 'setup', names: S.names, extras: S.extras, voice: S.voice }; }
    else if (a === 'show') S.shown = true;
    else if (a === 'hide') { S.shown = false; if (++S.i >= S.names.length) startNight(); }
    else if (a === 'nx') { if (N.heal) S.potion.heal = false; if (N.poison >= 0) S.potion.poison = false; nextStep(); }
    else if (/^g\d/.test(a)) { N.guard = num; nextStep(); }
    else if (/^b\d/.test(a)) { N.bite = num; nextStep(); }
    else if (a === 'heal') N.heal = !N.heal;
    else if (/^p\d/.test(a)) N.poison = N.poison === num ? -1 : num;
    else if (/^s\d/.test(a)) N.seen = num;
    else if (a === 'day') settle(S.dead, 'day');
    else if (/^v\d/.test(a)) { S.alive[num] = false; say(`${S.names[num]} bị treo cổ.`); settle([num], 'night'); }
    else if (a === 'nov') startNight();
    else if (/^h-?\d/.test(a)) { S.shot = true; const t = +a.slice(1); if (t >= 0) { S.alive[t] = false; say(`${S.names[S.hunter]} đã bắn ${S.names[t]}.`); } settle(t >= 0 ? [t] : [], S.then); }
    save(); draw();
    if (a === 'add') el.querySelector('#ms-name')?.focus();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'ms-name') el.querySelector('[data-a="add"]').click(); });
  if (S.ph === 'night' && S.night) { S.night.step--; nextStep(); } // reload mid-night: re-run the current step
  draw();
  return { destroy() { clearTimeout(fake); speechSynthesis?.cancel?.(); } };
}

export const werewolf = {
  id: 'ma-soi', name: 'Ma Sói', line: 'Điện thoại làm người dẫn: chia vai bí mật, gọi từng vai dậy trong đêm, cả làng bỏ phiếu treo sói.', who: '5–18 người · ngồi cùng nhau · một máy làm người dẫn',
  rules: [
    'Chuyền máy cho từng người xem vai bí mật, rồi đặt máy giữa bàn.',
    'Đêm: cả làng nhắm mắt. Máy gọi từng vai mở mắt và chạm chọn trên máy: Bảo Vệ che chở, Ma Sói cắn, Phù Thủy cứu hoặc đầu độc, Tiên Tri soi.',
    'Sáng: máy báo ai đã chết. Cả làng bàn bạc và bỏ phiếu treo một người.',
    'Thợ Săn khi chết được bắn chết thêm một người.',
    'Treo hết sói thì Dân Làng thắng. Số sói còn sống bằng số người còn lại thì Ma Sói thắng.',
    'Vai đã chết vẫn được máy gọi trong đêm, để không ai đoán ra vai đó đã chết.'],
  modes: [['local', 'Máy làm người dẫn']],
  mount: (el) => mountWerewolf(el),
};
