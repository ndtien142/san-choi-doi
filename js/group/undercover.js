// Ai Là Nội Gián: everyone gets the same secret word except the spies, whose word is close
// but different (and maybe one "Mũ Trắng" with no word). Players describe their word in
// turn, then vote someone out. One phone is passed around to deal the words.
import { esc, ls, paint } from '../core.js';
import { rnd32 } from '../net/hostnet.js';

export const PAIRS = [
  ['Cà phê', 'Trà'], ['Phở', 'Bún bò'], ['Bánh mì', 'Bánh bao'], ['Xe máy', 'Xe đạp'], ['Điện thoại', 'Máy tính bảng'],
  ['Biển', 'Hồ bơi'], ['Tết', 'Trung thu'], ['Áo dài', 'Áo bà ba'], ['Karaoke', 'Hòa nhạc'], ['Bác sĩ', 'Y tá'],
  ['Giáo viên', 'Gia sư'], ['Sầu riêng', 'Mít'], ['Xoài', 'Đu đủ'], ['Dưa hấu', 'Dưa lưới'], ['Trà sữa', 'Sinh tố'],
  ['Lẩu', 'Đồ nướng'], ['Rạp chiếu phim', 'Nhà hát'], ['Đám cưới', 'Tiệc sinh nhật'], ['Mì tôm', 'Miến'], ['Bóng đá', 'Bóng chuyền'],
  ['Cầu lông', 'Quần vợt'], ['Phim bộ', 'Phim lẻ'], ['Mưa', 'Sương mù'], ['Máy bay', 'Trực thăng'], ['Tàu hỏa', 'Xe khách'],
  ['Tin nhắn', 'Thư điện tử'], ['Bánh chưng', 'Bánh tét'], ['Hoa đào', 'Hoa mai'], ['Kem', 'Chè'], ['Cơm tấm', 'Cơm gà'],
  ['Gấu bông', 'Búp bê'], ['Ví', 'Túi xách'], ['Son môi', 'Phấn má'], ['Kính râm', 'Mũ lưỡi trai'], ['Chợ', 'Siêu thị'],
  ['Ngân hàng', 'Tiệm vàng'], ['Cảnh sát', 'Bảo vệ'], ['Ma cà rồng', 'Người sói'], ['Pizza', 'Bánh xèo'], ['Tập gym', 'Tập yoga'],
  ['Bơi', 'Lặn'], ['Ngủ trưa', 'Ngủ nướng'], ['Nhẫn', 'Vòng tay'], ['Đàn guitar', 'Đàn piano'], ['Sư tử', 'Hổ'],
];
const pick = (n) => rnd32() % n;
export const spiesFor = (n) => (n >= 7 ? 2 : 1);

// Roles: 'dan' (the common word), 'gian' (the spy word), 'trang' (no word).
export function deal(n, blank) {
  const roles = Array(n).fill('dan'), idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = pick(i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const s = spiesFor(n);
  idx.slice(0, s).forEach((i) => { roles[i] = 'gian'; });
  if (blank && n >= 5) roles[idx[s]] = 'trang';
  const pair = PAIRS[pick(PAIRS.length)], flip = pick(2);
  return { roles, words: { dan: pair[flip], gian: pair[1 - flip] } };
}
// Who has won with these players still in: 'dan', 'gian' or null (game goes on).
export function winner(roles, alive) {
  const left = roles.filter((_, i) => alive[i]);
  const bad = left.filter((r) => r !== 'dan').length;
  if (!bad) return 'dan';
  return left.length - bad <= bad ? 'gian' : null;
}
const ROLE = { dan: 'Dân thường', gian: 'Nội gián', trang: 'Mũ Trắng' };

export function mountUndercover(el) {
  let S = ls.get('noigian') || { ph: 'setup', names: [], blank: false };
  const save = () => ls.set('noigian', S);
  const alive = () => S.alive.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  function draw() {
    let h;
    if (S.ph === 'setup') {
      const n = S.names.length;
      h = `<section class="party setup"><h3>Người chơi (${n})</h3>
        <ul class="pchips">${S.names.map((x, i) => `<li class="pchip">${esc(x)} <button class="link" data-a="rm${i}" aria-label="Bỏ ${esc(x)}">✕</button></li>`).join('')}</ul>
        <div class="row"><input id="ug-name" maxlength="20" placeholder="Tên người chơi"><button class="btn" data-a="add">Thêm</button></div>
        <label class="check"><input type="checkbox" id="ug-blank" ${S.blank ? 'checked' : ''} ${n >= 5 ? '' : 'disabled'}> Thêm một Mũ Trắng (không có từ, từ 5 người)</label>
        <p class="note">${n >= 3 ? `${spiesFor(n)} nội gián${S.blank && n >= 5 ? ' và 1 Mũ Trắng' : ''}. Không ai biết mình có phải nội gián không.` : 'Cần ít nhất 3 người, vui nhất từ 5 người.'}</p>
        <button class="btn gold" data-a="start" ${n >= 3 ? '' : 'disabled'}>Chia từ</button></section>`;
    } else if (S.ph === 'deal') {
      const name = esc(S.names[S.i]), r = S.roles[S.i];
      h = S.shown
        ? `<div class="cover ug-card" role="status"><p>${name}, từ của bạn là</p>
            ${r === 'trang' ? '<p class="big">Bạn là Mũ Trắng</p><p class="note">Bạn không có từ. Nghe mọi người mô tả, giả vờ như mình có từ, và đoán xem từ của dân là gì.</p>' : `<p class="ug-word">${esc(S.words[r])}</p>`}
            <button class="btn gold" data-a="hide">Đã nhớ, chuyển máy</button></div>`
        : `<div class="cover"><p class="big">Đưa máy cho ${name}</p><p>Chỉ ${name} được xem. Những người khác nhìn đi chỗ khác nhé.</p><button class="btn gold big-btn" data-a="show">Tôi là ${name}, xem từ</button></div>`;
    } else if (S.ph === 'end') {
      h = `<div class="over" role="status"><p class="win">${S.win === 'dan' ? 'Dân thường thắng!' : S.win === 'trang' ? 'Mũ Trắng thắng!' : S.roles.includes('trang') ? 'Phe nội gián và Mũ Trắng thắng!' : 'Nội gián thắng!'}</p>
        <p>Từ của dân: <b>${esc(S.words.dan)}</b> · từ của nội gián: <b>${esc(S.words.gian)}</b></p>
        <ul class="tally">${S.names.map((x, i) => `<li class="${S.roles[i] !== 'dan' ? 'now' : ''}"><b>${esc(x)}</b><span>${ROLE[S.roles[i]]}</span></li>`).join('')}</ul>
        <div class="row center"><button class="btn gold" data-a="start">Ván mới</button><button class="btn ghost" data-a="setup">Đổi người chơi</button></div></div>`;
    } else {
      const al = alive(), order = al.map((_, k) => al[(k + S.from) % al.length]);
      const out = S.out != null ? S.out : -1;
      h = `<section class="party">
        ${out >= 0 ? `<div class="over" role="status"><p class="win">${esc(S.names[out])} là ${ROLE[S.roles[out]]}</p>
            ${S.roles[out] === 'trang' ? `<p>Mũ Trắng được đoán từ của dân. Đoán đúng thì Mũ Trắng thắng luôn.</p><div class="row center"><button class="btn gold" data-a="tr1">Đoán đúng</button><button class="btn" data-a="tr0">Đoán sai</button></div>`
              : '<div class="row center"><button class="btn gold" data-a="go">Tiếp tục</button></div>'}</div>`
          : `<p class="turnline big">Vòng ${S.round}</p>
            <p class="note center-text">Lần lượt theo thứ tự dưới đây, mỗi người nói một câu mô tả từ của mình, không nói thẳng từ. Sau đó cả nhóm bàn và bỏ phiếu.</p>
            <ol class="ug-order">${order.map((i) => `<li>${esc(S.names[i])}</li>`).join('')}</ol>
            <h3>Ai bị loại? Chạm vào người nhiều phiếu nhất</h3>
            <div class="row">${al.map((i) => `<button class="chip" data-a="out${i}">${esc(S.names[i])}</button>`).join('')}</div>`}
        <p class="note center-text">Đã loại: ${S.names.filter((_, i) => !S.alive[i]).map(esc).join(', ') || 'chưa ai'}</p></section>`;
    }
    paint(el, h);
  }
  function begin() {
    const { roles, words } = deal(S.names.length, S.blank);
    S = { ...S, ph: 'deal', roles, words, i: 0, shown: false, alive: S.names.map(() => true), round: 1, from: pick(S.names.length), out: null, win: null };
  }
  function afterOut() {
    const w = winner(S.roles, S.alive);
    if (w) { S.ph = 'end'; S.win = w; } else { S.out = null; S.round++; S.from = pick(alive().length); }
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'add') { const v = el.querySelector('#ug-name').value.trim().slice(0, 20); if (v && S.names.length < 16) S.names = [...S.names, v]; }
    else if (a.startsWith('rm')) S.names = S.names.filter((_, i) => i !== +a.slice(2));
    else if (a === 'start') begin();
    else if (a === 'setup') S = { ph: 'setup', names: S.names, blank: S.blank };
    else if (a === 'show') S.shown = true;
    else if (a === 'hide') { S.shown = false; if (++S.i >= S.names.length) S.ph = 'play'; }
    else if (a.startsWith('out')) { const i = +a.slice(3); S.alive[i] = false; S.out = i; }
    else if (a === 'go') afterOut();
    else if (a === 'tr1') { S.ph = 'end'; S.win = 'trang'; }
    else if (a === 'tr0') afterOut();
    save(); draw();
    if (a === 'add') el.querySelector('#ug-name')?.focus();
  });
  el.addEventListener('change', (e) => { if (e.target.id === 'ug-blank') { S.blank = e.target.checked; save(); draw(); } });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'ug-name') el.querySelector('[data-a="add"]').click(); });
  draw();
  return { destroy() {} };
}

export const undercover = {
  id: 'noi-gian', name: 'Ai Là Nội Gián', line: 'Ai cũng có cùng một từ, trừ nội gián. Mô tả khéo, nghe kỹ, bỏ phiếu loại người lạ.', who: '3–16 người · ngồi cùng nhau · một máy chuyền tay',
  rules: [
    'Chuyền máy cho từng người xem từ bí mật. Dân thường có cùng một từ, nội gián có một từ gần giống nhưng khác.',
    'Không ai biết mình có phải nội gián hay không, nên hãy nghe kỹ người khác.',
    'Mỗi vòng, lần lượt từng người nói một câu mô tả từ của mình, không được nói thẳng từ.',
    'Sau đó cả nhóm bàn và bỏ phiếu. Người nhiều phiếu nhất bị loại và lật vai.',
    'Loại hết nội gián (và Mũ Trắng) thì dân thắng. Khi số nội gián còn lại bằng số dân thì nội gián thắng.',
    'Mũ Trắng không có từ. Nếu bị loại, Mũ Trắng được đoán từ của dân, đoán đúng thì thắng.'],
  modes: [['local', 'Một máy chuyền tay']],
  mount: (el) => mountUndercover(el),
};
