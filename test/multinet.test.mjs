import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeHub } from '../js/liar/net.js';
import { createHostTable } from '../js/net/hostnet.js';
import { createDuoTable } from '../js/net/duonet.js';
import { yatzyMulti, baucuaMulti, bcLimit } from '../js/net/multirules.js';
import { ONLINE } from '../js/net/adapters.js';
import { CATS } from '../js/games/namxucxac.js';
import caro from '../js/games/caro.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000) {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}
const join = (hub, n, R) => { const room = hub.client(); return { room, u: 'u' + n, t: createHostTable(room, { u: 'u' + n, n }, R, { tick: 10, gone: 200 }) }; };

test('Năm Xúc Xắc for 3 players over the room: turns rotate and the game ends', async () => {
  const hub = fakeHub();
  const P = []; for (const n of ['An', 'Binh', 'Chi']) { P.push(join(hub, n, yatzyMulti)); await wait(5); }
  await until(() => P[0].t.state().G?.players.length === 3);
  P[0].t.start();
  await until(() => P[2].t.state().G?.ph === 'play');
  P[1].t.act('R00000');
  await wait(50);
  assert.equal(P[0].t.state().G.st.rolls, 0, 'not your turn: ignored');
  for (let guard = 0; guard < 400 && !P[2].t.state().G.st.over; guard++) {
    const st = P[2].t.state().G.st, who = P.find((p) => p.u === st.order[st.turn]);
    const pick = st.rolls ? 'k:' + CATS.find(([k]) => st.sheets[st.turn][k] == null)[0] : 'R00000';
    const before = JSON.stringify(st);
    who.t.act(pick);
    await until(() => JSON.stringify(P[2].t.state().G.st) !== before);
  }
  const st = P[1].t.state().G.st;
  assert.ok(st.over && st.over.pts.length === 3);
  assert.ok(st.sheets.every((x) => Object.keys(x).length === CATS.length));
  for (const p of P) p.t.destroy();
});

test('Bầu Cua for 3: bets at once, house rolls, points are conserved, house rotates', async () => {
  const hub = fakeHub();
  const P = []; for (const n of ['An', 'Binh', 'Chi']) { P.push(join(hub, n, baucuaMulti)); await wait(5); }
  await until(() => P[0].t.state().G?.players.length === 3);
  P[0].t.start();
  await until(() => P[2].t.state().G?.ph === 'play');
  const g = () => P[1].t.state().G.st;
  assert.equal(g().rounds, 12);
  const houses = new Set();
  for (let r = 0; r < 4; r++) {
    const st = g(), house = st.house;
    houses.add(house);
    P[house].t.act('B1,0,0,0,0,0');
    for (let i = 0; i < 3; i++) if (i !== house) P[i].t.act(`B0,${bcLimit(st, i)},0,0,0,0`);
    await until(() => g().bets.filter(Boolean).length === 2);
    assert.equal(g().bets[house], null, 'house cannot bet');
    P[house].t.act('roll');
    await until(() => g().pause);
    assert.equal(g().pts.reduce((a, b) => a + b, 0), 90);
    P[0].t.act('next'); // the host may move the table on
    await until(() => !g().pause || g().over);
  }
  assert.ok(houses.size >= 2);
  for (const p of P) p.t.destroy();
});

test('drop: a player who leaves mid-game is removed, the turn carries on', () => {
  let st = yatzyMulti.start([{ u: 'a', n: 'A' }, { u: 'b', n: 'B' }, { u: 'c', n: 'C' }]);
  st = yatzyMulti.act(st, 0, 'R00000');
  st = yatzyMulti.act(st, 0, 'k:td');
  assert.equal(st.turn, 1);
  st = yatzyMulti.drop(st, 1);
  assert.deepEqual(st.order, ['a', 'c']);
  assert.equal(st.turn, 1);
  let b = baucuaMulti.start([{ u: 'a', n: 'A' }, { u: 'b', n: 'B' }]);
  b = baucuaMulti.drop(b, 0);
  assert.ok(b.over, 'one player left: game over');
});

test('Caro online: two pages replay the same game, no deal step', async () => {
  const hub = fakeHub();
  const A = ONLINE.caro;
  const mk = (n) => createDuoTable(hub.client(), { u: 'u' + n, n }, 'abcd', A, { tick: 10 });
  const t0 = mk('An'); await wait(5);
  const t1 = mk('Binh');
  await until(() => t0.view().phase === 'play' && t1.view().phase === 'play');
  const T = [t0, t1];
  for (let guard = 0; guard < 230 && !t0.view().closed; guard++) {
    const v = t0.view(), who = v.st.turn, before = v.st.b.join();
    T[who].push('p' + (caro.bot(v.st).slice(1)));
    await until(() => t0.view().st.b.join() !== before && t1.view().st.b.join() === t0.view().st.b.join());
  }
  assert.ok(t0.view().closed && t1.view().closed);
  assert.deepEqual(t0.view().st.over, t1.view().st.over);
  const won = t0.view().st.over.win >= 0 ? 1 : 0;
  t0.ready(); t1.ready();
  await until(() => t0.view().d === 1 && t1.view().d === 1 && !t0.view().closed);
  const sc = t1.view().carry.score;
  assert.equal(sc[0] + sc[1], won);
  assert.deepEqual(t0.view().carry, t1.view().carry);
  t0.destroy(); t1.destroy();
});
