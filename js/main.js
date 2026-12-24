// Hub: the list of games and a hash router. #xuc-xac-noi-doi opens the dice game, #phong-abcd joins room abcd.
import { mountLiar, cupSvg } from './liar/ui.js';
import { esc, die } from './core.js';

const GAMES = [
  { id: 'xuc-xac-noi-doi', name: 'Xúc Xắc Nói Dối', line: 'Lắc cốc, úp xuống, đoán cả bàn có bao nhiêu mặt. Tố cao hay bắt nói dối?', who: '2–6 người · online theo phòng · có máy', ready: true },
  { id: 'tien-len', name: 'Tiến Lên', line: 'Đánh đôi, sảnh, chặt heo. Ai hết bài trước thắng.', who: '2 người' },
  { id: 'ba-cay', name: 'Ba Cây', line: 'Ba lá, tính nút, tố hay úp.', who: '2 người' },
  { id: 'nam-xuc-xac', name: 'Năm Xúc Xắc', line: 'Tung ba lần, giữ con đẹp, điền 13 ô điểm.', who: '2 người' },
  { id: 'bau-cua', name: 'Bầu Cua', line: 'Thay nhau làm cái, đặt điểm ảo vào sáu linh vật.', who: '2 người' },
  { id: 'caro', name: 'Caro', line: 'Năm quân liền một hàng là thắng.', who: '2 người' },
  { id: 'bon-lien', name: 'Bốn Liền', line: 'Thả quân theo cột, nối bốn trước.', who: '2 người' },
];

const app = document.getElementById('app');
const roomP = window.claude?.use ? window.claude.use('room').catch(() => null) : Promise.resolve(null);
let current = null;

function hub() {
  current?.destroy(); current = null;
  document.body.dataset.view = 'hub';
  app.innerHTML = `<ul class="games">${GAMES.map((g) => `<li class="game${g.ready ? '' : ' soon'}">
    ${g.ready ? `<a href="#${g.id}">` : '<div>'}<b>${esc(g.name)}</b><span>${esc(g.line)}</span><small>${g.ready ? esc(g.who) : 'Đang làm'}</small>${g.ready ? '</a>' : '</div>'}</li>`).join('')}</ul>`;
}

function liar(code) {
  current?.destroy();
  document.body.dataset.view = 'game';
  app.innerHTML = `<div class="gamehead"><a href="#" class="btn ghost">← Kho game</a><h2>Xúc Xắc Nói Dối</h2>
    <details><summary>Luật chơi</summary><ol>
      <li>Mỗi người có 5 viên xúc xắc trong cốc, lắc rồi chỉ tự xem của mình.</li>
      <li>Lần lượt đoán cả bàn có ít nhất bao nhiêu viên một mặt, ví dụ "4 viên mặt 5".</li>
      <li>Người sau phải tố cao hơn: thêm số viên, hoặc giữ số viên và lên mặt lớn hơn.</li>
      <li>Nghi người trước nói dối thì bấm "Bắt". Mọi người mở cốc và đếm.</li>
      <li>Đủ số thì người bắt mất 1 viên, thiếu thì người đoán mất 1 viên. Ai còn xúc xắc cuối cùng thắng.</li>
      <li>Khi bật "mặt 1 tự do", mỗi viên mặt 1 tính là mặt đang đoán, và không ai được đoán mặt 1.</li>
      <li>Mỗi máy gửi trước mã băm của xúc xắc, lúc mở cốc mọi người kiểm được là không ai đổi xúc xắc. Chỉ chơi điểm vui, không tiền thật.</li>
    </ol></details></div><div id="stage"></div>`;
  current = mountLiar(document.getElementById('stage'), { roomP, startCode: code });
}

function route() {
  const h = location.hash.slice(1);
  if (h === 'xuc-xac-noi-doi') return liar(null);
  const m = /^phong-([a-z0-9]{4})$/.exec(h);
  if (m) return liar(m[1]);
  hub();
}

document.getElementById('hero-art').innerHTML = `<div class="hero-cup">${cupSvg(false)}</div>${[5, 1, 3, 6, 4].map((v, i) => die(v, 'hd h' + i)).join('')}`;
addEventListener('hashchange', route);
route();
