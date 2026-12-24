// Shared shell for the two-player games: vs bot or two people on one device.
// A game module is { id, name, hidden, init(seed), act(st, a), bot(st), view(st, ctx), botDelay? }.
// - st.turn is the seat (0 or 1) that must act; st.pause means "anyone presses next";
//   st.over = { win: 0 | 1 | -1, text } ends the game.
// - act returns a new state or null for an illegal action. Actions are the data-a strings of the view.
// - hidden games (cards) get a cover screen between turns when two people share the device.
import { esc, ls, paint, newSeed } from './core.js';

export function mountDuo(el, G, { mode, saved = null, onState = () => {} }) {
  const names = mode === 'bot' ? [ls.get('duo:n0') || 'Bạn', 'Máy'] : [ls.get('duo:n0') || 'Người 1', ls.get('duo:n1') || 'Người 2'];
  const key = `duo:score:${G.id}:${mode}`;
  const score = ls.get(key) || [0, 0, 0];
  let st = saved || G.init(newSeed());
  let counted = !!st.over, timer = null;
  let cover = G.hidden && mode === 'hot' && !st.over && !st.pause ? st.turn : null;

  const me = () => (mode === 'bot' ? 0 : st.turn);

  function draw() {
    const canAct = !st.over && cover === null && (st.pause || mode === 'hot' || st.turn === 0);
    const body = cover !== null
      ? `<div class="cover"><p>Đưa máy cho</p><p class="big">${esc(names[cover])}</p><p class="note">Người kia đừng nhìn nhé.</p>
         <button class="btn gold" data-a="@reveal" data-k="@reveal">Tôi là ${esc(names[cover])}, xem bài</button></div>`
      : G.view(st, { me: me(), mode, names, canAct });
    const over = st.over
      ? `<div class="over" role="status"><p class="win">${esc(st.over.text || (st.over.win < 0 ? 'Hoà!' : names[st.over.win] + ' thắng!'))}</p><button class="btn gold" data-a="@new" data-k="@again">Chơi ván nữa</button></div>`
      : '';
    paint(el, `<div class="duobar"><span class="chip">${esc(names[0])} <b>${score[0]}</b> – <b>${score[1]}</b> ${esc(names[1])}</span>
      ${score[2] ? `<span class="chip">Hoà ${score[2]}</span>` : ''}
      <button class="btn ghost" data-a="@new" data-k="@new">Ván mới</button></div>
      <section class="duo g-${G.id}">${over}${body}</section>`);
    onState(st);
  }

  function apply(a) {
    const was = st;
    const next = G.act(st, a);
    if (!next) return false;
    st = next;
    if (st.over && !counted) { counted = true; score[st.over.win < 0 ? 2 : st.over.win]++; ls.set(key, score); }
    const newTurn = st.turn !== was.turn || (was.pause && !st.pause);
    if (G.hidden && mode === 'hot' && !st.over && !st.pause && newTurn) cover = st.turn;
    draw();
    schedule();
    return true;
  }

  function schedule() {
    clearTimeout(timer);
    if (mode !== 'bot' || st.over || st.pause || st.turn !== 1) return;
    timer = setTimeout(() => {
      const a = G.bot(st);
      if (!apply(a)) console.warn(G.id, 'bot made an illegal move', a);
    }, G.botDelay ?? 700);
  }

  function fresh() {
    st = G.init(newSeed());
    counted = false;
    cover = G.hidden && mode === 'hot' ? st.turn : null;
    draw();
    schedule();
  }

  el.onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === '@new') return fresh();
    if (a === '@reveal') { cover = null; return draw(); }
    if (st.over) return;
    if (!st.pause && mode === 'bot' && st.turn !== 0) return; // wait for the bot
    apply(a);
  };

  draw();
  schedule();
  return { destroy() { clearTimeout(timer); el.onclick = null; }, getState: () => st };
}
