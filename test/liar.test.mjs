import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/liar/engine.js';
import { createTable, fakeHub, sha } from '../js/liar/net.js';

const seq = (xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('bids must go up in quantity, or same quantity and higher face', () => {
  assert.ok(E.legalBid({ q: 3, f: 4 }, null, 10, false));
  assert.ok(E.legalBid({ q: 4, f: 2 }, { q: 3, f: 6 }, 10, false));
  assert.ok(E.legalBid({ q: 3, f: 5 }, { q: 3, f: 4 }, 10, false));
  assert.ok(!E.legalBid({ q: 3, f: 4 }, { q: 3, f: 4 }, 10, false));
  assert.ok(!E.legalBid({ q: 2, f: 6 }, { q: 3, f: 4 }, 10, false));
  assert.ok(!E.legalBid({ q: 11, f: 4 }, null, 10, false));
  assert.ok(!E.legalBid({ q: 2, f: 1 }, null, 10, true), 'ones are wild, not biddable');
  assert.ok(!E.legalBid({ q: 2.5, f: 3 }, null, 10, false));
});

test('ones count for every other face when wild', () => {
  const h = [[1, 1, 5, 2, 3], [5, 6, 1]];
  assert.equal(E.countFace(h, 5, true), 5);
  assert.equal(E.countFace(h, 5, false), 2);
  assert.equal(E.countFace(h, 1, false), 3);
});

test('liar resolves against the bidder when the count falls short, else the caller', () => {
  let G = E.newGame([{ u: 'a', n: 'A' }, { u: 'b', n: 'B' }], { wild: false, start: 2 });
  G = E.openBidding(G, {});
  G = E.act(G, 'a', { q: 3, f: 6 });
  assert.equal(E.act(G, 'a', { q: 4, f: 6 }), null, 'not your turn');
  G = E.act(G, 'b', { liar: 1 });
  assert.equal(G.ph, 'reveal');
  const R = E.resolve(G, { a: [6, 1], b: [6, 2] });
  assert.equal(R.res.actual, 2);
  assert.equal(R.res.loser, 'a');
  assert.deepEqual(R.pl.map((p) => p.d), [1, 2]);
  const R2 = E.resolve(G, { a: [6, 6], b: [6, 2] });
  assert.equal(R2.res.loser, 'b');
  assert.equal(E.nextRound(R2).t, 1, 'loser opens the next round');
});

test('cheats lose a die and the game ends at one player', () => {
  let G = E.newGame([{ u: 'a', n: 'A' }, { u: 'b', n: 'B' }], { start: 1 });
  G = E.act(E.openBidding(G, {}), 'a', { q: 1, f: 3 });
  G = E.act(G, 'b', { liar: 1 });
  const R = E.resolve(G, { a: [3] }, ['b']);
  assert.equal(R.ph, 'over');
  assert.equal(R.win, 'a');
});

test('first bid cannot be liar, dropped seats restart the round', () => {
  let G = E.openBidding(E.newGame([{ u: 'a', n: 'A' }, { u: 'b', n: 'B' }, { u: 'c', n: 'C' }], {}), {});
  assert.equal(E.act(G, 'a', { liar: 1 }), null);
  G = E.act(G, 'a', { q: 2, f: 3 });
  const D = E.dropSeat(G, 'b');
  assert.equal(D.pl.length, 2);
  assert.equal(D.ph, 'roll');
  assert.equal(D.r, G.r + 1);
});

test('bot always returns a legal action', () => {
  const rnd = seq([0.1, 0.5, 0.9, 0.3, 0.7]);
  for (let trial = 0; trial < 300; trial++) {
    let G = E.openBidding(E.newGame([{ u: 'a', n: 'A' }, { u: 'b', n: 'B' }, { u: 'c', n: 'C' }], { wild: trial % 2 === 0 }), {});
    for (let step = 0; step < 40 && G.ph === 'bid'; step++) {
      const p = G.pl[G.t];
      const dice = Array.from({ length: p.d }, () => 1 + Math.floor(Math.random() * 6));
      const a = E.botDecide(G, dice, rnd);
      const N = E.act(G, p.u, a);
      assert.ok(N, `illegal bot action ${JSON.stringify(a)} after ${JSON.stringify(G.bid)}`);
      G = N;
    }
  }
});

// ---- protocol over a fake room ------------------------------------------

const MS = { gone: 300, reveal: 400, res: 30, bot: 5 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000) {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

// A client that plays by itself: rolls when asked, bids with the bot logic.
function autoPlayer(hub, n, opts = {}) {
  const room = hub.client();
  const me = { u: 'u' + n.toLowerCase(), n };
  let t;
  const rnd = seq([0.2, 0.6, 0.4, 0.8]);
  t = createTable(room, me, 'test', {
    tick: 10, ms: MS, ...opts,
    onChange(s) {
      if (s.needRoll && !t._rolling) { t._rolling = true; t.roll().finally(() => { t._rolling = false; }); }
      if (s.myTurn && s.myDice && t._acted !== s.G.e) {
        t._acted = s.G.e;
        const a = E.botDecide(s.G, s.myDice, rnd);
        a.liar ? t.liar() : t.bid(a.q, a.f);
      }
    },
  });
  return { room, t, me };
}

test('three humans and a bot play a full game to one winner', async () => {
  const hub = fakeHub();
  const A = autoPlayer(hub, 'An');
  await wait(15);
  const B = autoPlayer(hub, 'Binh');
  const C = autoPlayer(hub, 'Chi');
  await until(() => A.t.state().G?.pl.length === 3);
  assert.ok(A.t.state().host, 'first to join hosts');
  assert.ok(!B.t.state().host);
  A.t.setBots(1);
  A.t.setOpt({ start: 2, wild: true });
  await until(() => B.t.state().G?.pl.length === 4);
  A.t.start();
  await until(() => A.t.state().G?.ph === 'over', 20000);
  const G = B.t.state().G;
  assert.equal(G.ph, 'over');
  assert.equal(G.pl.filter((p) => p.d > 0).length, 1);
  assert.ok(G.win);
  for (const x of [A, B, C]) x.t.destroy();
});

test('host leaving mid-game hands the table to the next player', async () => {
  const hub = fakeHub();
  const A = autoPlayer(hub, 'An');
  await wait(15);
  const B = autoPlayer(hub, 'Binh');
  await wait(15);
  const C = autoPlayer(hub, 'Chi');
  await until(() => A.t.state().G?.pl.length === 3);
  A.t.setOpt({ start: 3 });
  A.t.start();
  await until(() => B.t.state().G?.ph === 'bid' || B.t.state().G?.ph === 'res');
  A.t.destroy();
  A.room.leave();
  await until(() => B.t.state().host);
  await until(() => B.t.state().G?.pl.length === 2, 5000); // An dropped after the grace time
  await until(() => C.t.state().G?.ph === 'over', 20000);
  assert.ok(['ubinh', 'uchi'].includes(C.t.state().G.win));
  B.t.destroy(); C.t.destroy();
});

test('a player whose revealed dice do not match the commit is caught', async () => {
  const hub = fakeHub();
  const A = hub.client();
  const tA = createTable(A, { u: 'ua', n: 'A' }, 'test', { tick: 10, ms: MS });
  await wait(15);
  const B = hub.client();
  const tB = createTable(B, { u: 'ub', n: 'B' }, 'test', { tick: 10, ms: MS });
  await until(() => tA.state().G?.pl.length === 2);
  tA.setOpt({ start: 2 });
  tA.start();
  await until(() => tA.state().needRoll && tB.state().needRoll);
  await tA.roll();
  // B commits to one set of dice, then reveals another.
  const r = tB.state().G.r;
  await B.presence({ c: { r, h: await sha(`test|ub|${r}|66|salt`) } });
  await until(() => tA.state().G.ph === 'bid');
  const first = tA.state().G.pl[tA.state().G.t].u;
  const bidder = first === 'ua' ? tA : null;
  if (bidder) tA.bid(1, 2); else await B.presence({ a: { r, k: Date.now(), q: 1, f: 2 } });
  await until(() => tA.state().G.bid);
  if (first === 'ua') await B.presence({ a: { r, k: Date.now() + 1, liar: 1 } }); else tA.liar();
  await until(() => tA.state().G.ph === 'reveal');
  await B.presence({ rv: { r, d: [1, 1], s: 'salt' } });
  await until(() => ['res', 'over'].includes(tA.state().G.ph));
  assert.ok(tA.state().G.res.cheats.includes('ub'));
  tA.destroy(); tB.destroy();
});
