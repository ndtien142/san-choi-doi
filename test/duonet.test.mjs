import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeHub } from '../js/liar/net.js';
import { createDuoTable } from '../js/net/duonet.js';
import { tienlenOnline, bacayOnline } from '../js/net/adapters.js';
import tienlen from '../js/games/tienlen.js';
import bacay from '../js/games/bacay.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000) {
  const t = Date.now();
  while (!fn()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

// A client that plays with the game's bot, and optionally lies about one card.
function player(hub, name, A, G, { games = 2, mineFor = null } = {}) {
  const room = hub.client();
  const me = { u: 'u' + name, n: name };
  let t, busy = false;
  t = createDuoTable(room, me, 'x', A, {
    tick: 10,
    onChange(v) {
      if (mineFor) mineFor.t = t;
      if (busy || v.phase !== 'play') return;
      if (v.closed) { if (!v.ready && !v.ended && v.d < games - 1 + (A === bacayOnline ? 99 : 0)) { busy = true; queueMicrotask(() => { busy = false; t.ready(); }); } return; }
      const st = v.st;
      if (st.turn !== v.seat || st.pause) return;
      const a = G.bot(st);
      let entry;
      if (A === tienlenOnline || A.id === 'tien-len') {
        if (a === 'pass') entry = 'X';
        else entry = A.entry('play', { ...st, sel: a.slice(1).split(',').map(Number) }, v.seat, t.mine());
      } else entry = A.entry(a);
      busy = true;
      queueMicrotask(() => { busy = false; t.push(entry); });
    },
  });
  return { t, room };
}

test('Tiến Lên: two pages deal, play to the end and verify each other', async () => {
  const hub = fakeHub();
  const a = player(hub, 'An', tienlenOnline, tienlen);
  await wait(5);
  const b = player(hub, 'Binh', tienlenOnline, tienlen);
  await until(() => a.t.view().d === 1 && b.t.view().d === 1); // first game done, second dealt
  for (const p of [a, b]) assert.equal(p.t.view().verified[0], true, 'keys checked every card');
  const c = a.t.view().carry.score;
  assert.equal(c[0] + c[1], 1);
  assert.deepEqual(c, b.t.view().carry.score, 'both pages agree');
  const mineA = new Set(a.t.mine().map((x) => x.c)), mineB = b.t.mine().map((x) => x.c);
  assert.ok(mineB.every((x) => !mineA.has(x)), 'second deal: no card in both hands');
  a.t.destroy(); b.t.destroy();
});

test('Tiến Lên: a page that plays a card it was not dealt is caught at the key check if it plays it', async () => {
  const hub = fakeHub();
  const a = player(hub, 'An', tienlenOnline, tienlen);
  await wait(5);
  // Binh's page believes one of its cards is a different card, and plays it.
  // The fake card is the lowest card in nobody's hand, standing in for Binh's lowest card,
  // so the bot is likely to lead with it.
  let fakeCard = null;
  const lie = (mine) => {
    if (fakeCard === null) {
      const used = new Set([...mine, ...a.t.mine()].map((x) => x.c));
      fakeCard = [...Array(52).keys()].find((c) => !used.has(c));
    }
    const lo = mine.reduce((m, x) => (x.c < m.c ? x : m));
    return mine.map((x) => (x === lo ? { j: x.j, c: fakeCard } : x));
  };
  const fake = {
    ...tienlenOnline,
    replay: (ctx) => tienlenOnline.replay({ ...ctx, mine: lie(ctx.mine) }),
    entry: (act, st, seat, mine) => tienlenOnline.entry(act, st, seat, lie(mine)),
  };
  const b = player(hub, 'Binh', fake, tienlen, { games: 1 });
  await until(() => a.t.view().verified?.[0] !== undefined, 20000);
  const playedFake = (b.room.self.presence.lg?.a || []).some((e) => /^P/.test(e) && e.slice(1).split('@')[0].split('.').map(Number).includes(fakeCard));
  if (playedFake) assert.equal(a.t.view().verified[0], false, 'the fake card is caught by the key check');
  else assert.equal(a.t.view().verified[0], true, 'no lie told, nothing flagged');
  a.t.destroy(); b.t.destroy();
});

test('Ba Cây: a full 12-round match ends the same on both pages', async () => {
  const hub = fakeHub();
  const a = player(hub, 'An', bacayOnline, bacay);
  await wait(5);
  const b = player(hub, 'Binh', bacayOnline, bacay);
  await until(() => a.t.view().ended && b.t.view().ended, 30000);
  const [sa, sb] = [a.t.view().st, b.t.view().st];
  assert.ok(sa.over);
  assert.deepEqual(sa.pts, sb.pts);
  assert.equal(sa.pts[0] + sa.pts[1], 40, 'points are conserved');
  assert.ok(Object.values(a.t.view().verified).every(Boolean));
  a.t.destroy(); b.t.destroy();
});
