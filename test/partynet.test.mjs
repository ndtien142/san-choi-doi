import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeHub } from '../js/liar/net.js';
import { createPartyTable } from '../js/net/partynet.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000) {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}
const join = (hub, n, deck = 'party') => { const room = hub.client(); return { room, t: createPartyTable(room, { u: 'u' + n, n }, deck, {}, { tick: 10, gone: 200 }) }; };

test('turns rotate, only the turn player draws, newcomers join and leavers drop', async () => {
  const hub = fakeHub();
  const A = join(hub, 'An'); await wait(5);
  const B = join(hub, 'Binh'); await wait(5);
  await until(() => A.t.state().G?.players.length === 2);
  assert.ok(A.t.state().host && !B.t.state().host);
  A.t.setLevel(2);
  A.t.start();
  await until(() => B.t.state().G?.ph === 'play');
  const G0 = B.t.state().G;
  const turnU = G0.players[G0.turn].u;
  const [mover, idle] = turnU === 'uAn' ? [A, B] : [B, A];
  idle.t.act('draw:t');
  await wait(60);
  assert.equal(A.t.state().G.card, null, 'not your turn: ignored');
  mover.t.act('draw:d');
  await until(() => A.t.state().G.card?.kind === 'd');
  assert.ok(!/[{}]/.test(B.t.state().G.card.text), 'names filled in');
  mover.t.act('done');
  await until(() => A.t.state().G.card === null && A.t.state().G.players[A.t.state().G.turn].u !== turnU);
  assert.deepEqual(A.t.state().G.tally[turnU], [1, 0]);
  const C = join(hub, 'Chi');
  await until(() => A.t.state().G.players.length === 3);
  C.t.destroy(); C.room.leave();
  await until(() => A.t.state().G.players.length === 2, 3000);
  A.t.destroy(); B.t.destroy();
});

test('drinking with alcohol needs the 18+ confirmation before it starts', async () => {
  const hub = fakeHub();
  const A = join(hub, 'An', 'drink'); await wait(5);
  const B = join(hub, 'Binh', 'drink');
  await until(() => A.t.state().G?.players.length === 2);
  A.t.setPen('ruou');
  A.t.start();
  await wait(50);
  assert.equal(A.t.state().G.ph, 'lobby');
  A.t.setAdult(true);
  A.t.start();
  await until(() => B.t.state().G.ph === 'play');
  A.t.destroy(); B.t.destroy();
});
