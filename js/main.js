// Hub: the list of games and a hash router. #<game-id> opens a game, #phong-abcd joins dice room abcd.
import { mountLiar, cupSvg } from './liar/ui.js';
import { mountDuo } from './duo.js';
import { esc, die, ls } from './core.js';
import tienlen from './games/tienlen.js';
import bacay from './games/bacay.js';
import namxucxac from './games/namxucxac.js';
import baucua from './games/baucua.js';
import caro from './games/caro.js';
import bonlien from './games/bonlien.js';

const LIAR_RULES = [
  'Mỗi người có 5 viên xúc xắc trong cốc, lắc rồi chỉ tự xem của mình.',
  'Lần lượt đoán cả bàn có ít nhất bao nhiêu viên một mặt, ví dụ "4 viên mặt 5".',
  'Người sau phải tố cao hơn: thêm số viên, hoặc giữ số viên và lên mặt lớn hơn.',
  'Nghi người trước nói dối thì bấm "Bắt". Mọi người mở cốc và đếm.',
  'Đủ số thì người bắt mất 1 viên, thiếu thì người đoán mất 1 viên. Ai còn xúc xắc cuối cùng thắng.',
  'Khi bật "mặt 1 tự do", mỗi viên mặt 1 tính là mặt đang đoán, và không ai được đoán mặt 1.',
  'Mỗi máy gửi trước mã băm của xúc xắc, lúc mở cốc mọi người kiểm được là không ai đổi xúc xắc.',
];

const GAMES = [
  { id: 'xuc-xac-noi-doi', name: 'Xúc Xắc Nói Dối', line: 'Lắc cốc, úp xuống, đoán cả bàn có bao nhiêu mặt. Tố cao hay bắt nói dối?', who: '2–6 người · online theo phòng · có máy', rules: LIAR_RULES },
  { mod: tienlen, line: 'Đánh đôi, sảnh, chặt heo. Ai hết bài trước thắng.', rules: [
    'Mỗi người 13 lá. Thứ tự 3 < 4 < … < K < A < 2, cùng số thì ♠ < ♣ < ♦ < ♥.',
    'Bộ hợp lệ: một lá, đôi, sám (ba lá), tứ quý, sảnh từ 3 lá (không có 2), từ 3 đôi thông (không có 2).',
    'Phải đánh cùng loại, cùng số lá và lớn hơn. Không đánh được thì bỏ lượt, người kia đánh tự do.',
    'Chặt: 3 đôi thông chặt một con 2. Tứ quý chặt một con 2, đôi 2 và 3 đôi thông. 4 đôi thông chặt cả tứ quý.',
    'Ai có lá nhỏ nhất đánh trước. Ai hết bài trước thắng.'] },
  { mod: bacay, line: 'Ba lá, tính nút, tố hay úp.', rules: [
    'Mỗi ván mỗi người góp 1 điểm và nhận 3 lá. Nút = tổng điểm lấy hàng đơn vị: A = 1, 10/J/Q/K = 0.',
    'Ba lá J/Q/K (ba tây) thắng mọi bài.',
    'Người đi trước chọn "Xem tiếp" hoặc "Tố 2". Bị tố thì phải theo 2 hoặc úp bỏ (mất phần đã góp).',
    'Lật bài: nút cao hơn ăn cả pot, bằng nút chia đôi. Chơi 12 ván, nhiều điểm hơn thắng.'] },
  { mod: namxucxac, line: 'Tung ba lần, giữ con đẹp, điền 13 ô điểm.', rules: [
    'Mỗi lượt tung 5 xúc xắc tối đa 3 lần. Giữa các lần, bấm vào xúc xắc để giữ lại.',
    'Sau đó chọn một ô còn trống để ghi điểm. Mỗi ô chỉ dùng một lần, có thể ghi 0.',
    'Ô mặt 1–6 tính tổng các viên mặt đó. Tổng sáu ô này từ 63 trở lên được thưởng 35.',
    'Ba giống, bốn giống, tự do: tổng 5 viên. Cù lũ 25, sảnh nhỏ (4 liền) 30, sảnh lớn (5 liền) 40, năm giống 50.',
    'Điền hết 13 ô, ai nhiều điểm hơn thắng.'] },
  { mod: baucua, line: 'Thay nhau làm cái, đặt điểm ảo vào sáu linh vật.', rules: [
    'Mỗi người có 30 điểm. Một người làm nhà cái, người kia đặt tối đa 10 điểm lên các linh vật.',
    'Nhà cái lắc 3 viên. Mỗi viên ra đúng linh vật đã đặt thì người cược ăn bằng số đã đặt; linh vật không ra thì nhà cái ăn.',
    'Sau mỗi ván đổi nhà cái. Chơi 10 ván, nhiều điểm hơn thắng.',
    'Chỉ là điểm vui trong game, không đổi ra tiền.'] },
  { mod: caro, line: 'Năm quân liền một hàng là thắng.', rules: [
    'Bàn 15 × 15. Hai người lần lượt đặt X và O vào ô trống.',
    'Ai có 5 quân liền nhau theo hàng ngang, dọc hoặc chéo trước thì thắng.'] },
  { mod: bonlien, line: 'Thả quân theo cột, nối bốn trước.', rules: [
    'Khung 7 cột × 6 hàng. Bấm vào cột để thả quân, quân rơi xuống ô thấp nhất còn trống.',
    'Ai có 4 quân liền nhau theo hàng ngang, dọc hoặc chéo trước thì thắng. Đầy khung là hoà.'] },
].map((g) => (g.mod ? { ...g, id: g.mod.id, name: g.mod.name, who: '2 người · chơi với máy hoặc chung một máy' } : g));

const app = document.getElementById('app');
const roomP = window.claude?.use ? window.claude.use('room').catch(() => null) : Promise.resolve(null);
let current = null;

function hub() {
  current?.destroy(); current = null;
  document.body.dataset.view = 'hub';
  app.innerHTML = `<ul class="games">${GAMES.map((g) => `<li class="game"><a href="#${g.id}"><b>${esc(g.name)}</b><span>${esc(g.line)}</span><small>${esc(g.who)}</small></a></li>`).join('')}</ul>`;
  scrollTo(0, 0);
}

function shell(g, extra = '') {
  current?.destroy(); current = null;
  document.body.dataset.view = 'game';
  app.innerHTML = `<div class="gamehead"><a href="#" class="btn ghost">← Kho game</a><h2>${esc(g.name)}</h2>${extra}
    <details><summary>Luật chơi</summary><ol>${g.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol></details></div><div id="stage"></div>`;
  scrollTo(0, 0);
  return document.getElementById('stage');
}

function duo(g) {
  const mode = ls.get('duo:mode') === 'hot' ? 'hot' : 'bot';
  const stage = shell(g, `<div class="modes" role="group" aria-label="Chế độ chơi">
    <button class="chip${mode === 'bot' ? ' on' : ''}" data-mode="bot" aria-pressed="${mode === 'bot'}">Chơi với máy</button>
    <button class="chip${mode === 'hot' ? ' on' : ''}" data-mode="hot" aria-pressed="${mode === 'hot'}">2 người 1 máy</button></div>`);
  app.querySelector('.modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b && b.dataset.mode !== mode) { ls.set('duo:mode', b.dataset.mode); duo(g); }
  });
  current = mountDuo(stage, g.mod, { mode });
}

function route() {
  const h = location.hash.slice(1);
  const m = /^phong-([a-z0-9]{4})$/.exec(h);
  const g = GAMES.find((x) => x.id === (m ? 'xuc-xac-noi-doi' : h));
  if (!g) return hub();
  if (g.mod) return duo(g);
  current = mountLiar(shell(g), { roomP, startCode: m ? m[1] : null });
}

document.getElementById('hero-art').innerHTML = `<div class="hero-cup">${cupSvg(false)}</div>${[5, 1, 3, 6, 4].map((v, i) => die(v, 'hd h' + i)).join('')}`;
addEventListener('hashchange', route);
route();
