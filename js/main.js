// Hub: the list of games and a hash router. #<game-id> opens a game, #phong-abcd joins dice room abcd.
import { mountLiar, cupSvg } from './liar/ui.js';
import { mountShaker } from './liar/shaker.js';
import { loto } from './group/loto.js';
import { quiz } from './group/quiz.js';
import { undercover } from './group/undercover.js';
import { werewolf } from './group/werewolf.js';
import { mountDuo } from './duo.js';
import { mountParty } from './party/ui.js';
import { mountDuoOnline, mountPartyOnline, mountMultiOnline } from './net/online-ui.js';
import { MULTI } from './net/multirules.js';
import { ONLINE } from './net/adapters.js';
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
  loto,
  quiz,
  undercover,
  werewolf,
  { id: 'xuc-xac-noi-doi', name: 'Xúc Xắc Nói Dối', line: 'Lắc cốc, úp xuống, đoán cả bàn có bao nhiêu mặt. Tố cao hay bắt nói dối?', who: '2–6 người · online theo phòng · có máy', rules: LIAR_RULES },
  { id: 'non-lac', real: true, name: 'Nón Lắc', line: 'Chơi Xúc Xắc Nói Dối ngoài đời: mỗi người một máy làm nón lắc, úp xuống rồi hé xem.', who: '2–8 người ngồi cùng bàn · mỗi người một máy · không cần mạng', rules: [
    'Mỗi người mở Nón Lắc trên máy mình, chọn số xúc xắc (thường là 5).',
    'Bấm Lắc hoặc lắc điện thoại. Xúc xắc ra dưới nón, không ai thấy.',
    'Giữ tay trên nón để hé xem bài của mình, che máy cho kín.',
    'Cả bàn lần lượt hô: "có ít nhất bao nhiêu viên mặt mấy" trên cả bàn, mặt 1 tính như mặt nào cũng được. Người sau phải hô cao hơn hoặc bắt "Nói dối!".',
    'Bị bắt thì mọi người bấm Mở nón và cùng đếm. Hô sai thì người hô mất 1 viên, hô đúng thì người bắt mất 1 viên. Bớt viên bằng nút −.',
    'Hết xúc xắc thì ra khỏi ván. Người cuối cùng còn xúc xắc thắng.'] },
  { id: 'that-hay-thach', party: 'party', name: 'Thật hay Thách', line: 'Rút lá Thật để trả lời, lá Thách để làm. Ba mức nhẹ, vừa, mạnh.', who: '2–12 người · chuyền tay hoặc online', rules: [
    'Nhập tên mọi người, chọn mức độ rồi chuyền máy theo lượt.',
    'Đến lượt ai thì người đó chọn Thật (trả lời thật lòng) hoặc Thách (làm theo lá bài).',
    'Mỗi lượt được đổi lá một lần. Không muốn làm thì bấm Bỏ qua, không ai bị ép.',
    'Có thể thêm lá của nhóm mình trong phần "Thêm lá của bạn".'] },
  { id: 'bai-nhau', party: 'drink', name: 'Bài Nhậu', line: 'Luật mới, "chưa bao giờ", chỉ tay, đối đầu. Phạt bằng bia, nước ngọt hoặc hít đất.', who: '2–12 người · chuyền tay hoặc online', rules: [
    'Chọn cách chịu phạt: bia rượu (chỉ khi mọi người đủ 18 tuổi), nước ngọt hoặc hít đất.',
    'Lần lượt rút bài và làm theo lá. Lá "Luật mới" giữ hiệu lực đến khi có luật mới.',
    'Uống có chừng mực, ai không muốn uống thì đổi cách phạt. Đã uống thì không lái xe.'] },
  { id: 'bai-cap-doi', party: 'couple', name: 'Bài Cặp Đôi', line: 'Câu hỏi và thử thách cho hai người: ngọt ngào, sâu sắc, thân mật.', who: '2 người · một máy hoặc online', rules: [
    'Nhập tên hai bạn, chọn mức: Ngọt ngào, Sâu sắc hoặc Thân mật.',
    'Lần lượt chọn Thật hoặc Thách. Trả lời thật lòng, lắng nghe nhau.',
    'Lá nào một trong hai thấy không thoải mái thì bỏ qua.'] },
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
    'Điền hết 13 ô, ai nhiều điểm hơn thắng.',
    'Online: 2–8 người, lần lượt từng người, mỗi người một cột điểm.'] },
  { mod: baucua, line: 'Thay nhau làm cái, đặt điểm ảo vào sáu linh vật.', rules: [
    'Mỗi người có 30 điểm. Một người làm nhà cái, người kia đặt tối đa 10 điểm lên các linh vật.',
    'Nhà cái lắc 3 viên. Mỗi viên ra đúng linh vật đã đặt thì người cược ăn bằng số đã đặt; linh vật không ra thì nhà cái ăn.',
    'Sau mỗi ván đổi nhà cái. Chơi 10 ván, nhiều điểm hơn thắng.',
    'Online: 2–8 người. Mỗi ván một người làm cái, những người còn lại cùng đặt; ai cũng làm cái số lần như nhau.',
    'Chỉ là điểm vui trong game, không đổi ra tiền.'] },
  { mod: caro, line: 'Năm quân liền một hàng là thắng.', rules: [
    'Bàn 15 × 15. Hai người lần lượt đặt X và O vào ô trống.',
    'Ai có 5 quân liền nhau theo hàng ngang, dọc hoặc chéo trước thì thắng.'] },
  { mod: bonlien, line: 'Thả quân theo cột, nối bốn trước.', rules: [
    'Khung 7 cột × 6 hàng. Bấm vào cột để thả quân, quân rơi xuống ô thấp nhất còn trống.',
    'Ai có 4 quân liền nhau theo hàng ngang, dọc hoặc chéo trước thì thắng. Đầy khung là hoà.'] },
].map((g) => (g.mod ? { ...g, id: g.mod.id, name: g.mod.name, who: MULTI[g.mod.id] ? `2 người với máy hoặc chung máy · online ${MULTI[g.mod.id].min}–${MULTI[g.mod.id].max} người` : ONLINE[g.mod.id] ? '2 người · với máy, chung máy hoặc online' : '2 người · chơi với máy hoặc chung một máy' } : g));

const app = document.getElementById('app');
const roomP = window.claude?.use ? window.claude.use('room').catch(() => null) : Promise.resolve(null);
let current = null;

function hub() {
  current?.destroy(); current = null;
  document.body.dataset.view = 'hub';
  const pair = (g) => g.id === 'bai-cap-doi' || (g.mod && !MULTI[g.id]);
  const list = (gs) => `<ul class="games">${gs.map((g) => `<li class="game"><a href="#${g.id}"><b>${esc(g.name)}</b><span>${esc(g.line)}</span><small>${esc(g.who)}</small></a></li>`).join('')}</ul>`;
  app.innerHTML = `<h2 class="sec">Chơi nhóm</h2>${list(GAMES.filter((g) => !pair(g)))}<h2 class="sec">Hai người</h2>${list(GAMES.filter(pair))}`;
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

function modes(list, cur) {
  return `<div class="modes" role="group" aria-label="Chế độ chơi">${list.map(([k, l]) => `<button class="chip${cur === k ? ' on' : ''}" data-mode="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;
}
function onMode(key, cur, again) {
  app.querySelector('.modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b && b.dataset.mode !== cur) { ls.set(key, b.dataset.mode); again(); }
  });
}

function duo(g) {
  const online = ONLINE[g.id] || MULTI[g.id];
  let mode = ls.get('duo:mode');
  if (!['bot', 'hot', online && 'online'].includes(mode)) mode = 'bot';
  const stage = shell(g, modes([['bot', 'Chơi với máy'], ['hot', '2 người 1 máy'], ...(online ? [['online', MULTI[g.id] ? 'Online nhiều người' : 'Online']] : [])], mode));
  onMode('duo:mode', mode, () => duo(g));
  current = mode !== 'online' ? mountDuo(stage, g.mod, { mode }) : MULTI[g.id] ? mountMultiOnline(stage, g.mod, online, roomP) : mountDuoOnline(stage, g.mod, online, roomP);
}

function party(g) {
  const mode = ls.get('party:mode') === 'online' ? 'online' : 'local';
  const stage = shell(g, modes([['local', 'Chuyền tay một máy'], ['online', 'Online']], mode));
  onMode('party:mode', mode, () => party(g));
  current = mode === 'online' ? mountPartyOnline(stage, g.party, roomP) : mountParty(stage, g.party);
}

// Group games bring their own modes (e.g. one phone passed around, or online) and mount().
function group(g) {
  let mode = ls.get(`${g.id}:mode`);
  if (!g.modes.some(([k]) => k === mode)) mode = g.modes[0][0];
  const stage = shell(g, g.modes.length > 1 ? modes(g.modes, mode) : '');
  if (g.modes.length > 1) onMode(`${g.id}:mode`, mode, () => group(g));
  current = g.mount(stage, mode, roomP);
}

function route() {
  const h = location.hash.slice(1);
  const m = /^phong-([a-z0-9]{4})$/.exec(h);
  const g = GAMES.find((x) => x.id === (m ? 'xuc-xac-noi-doi' : h));
  if (!g) return hub();
  if (g.mod) return duo(g);
  if (g.party) return party(g);
  if (g.real) { current = mountShaker(shell(g)); return; }
  if (g.mount) return group(g);
  current = mountLiar(shell(g), { roomP, startCode: m ? m[1] : null });
}

document.getElementById('hero-art').innerHTML = `<div class="hero-cup">${cupSvg(false)}</div>${[5, 1, 3, 6, 4].map((v, i) => die(v, 'hd h' + i)).join('')}`;
addEventListener('hashchange', route);
route();
