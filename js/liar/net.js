// Xúc Xắc Nói Dối over a room: every player keeps one presence object.
// - Each player rolls on their own device, publishes only a hash (commit), and publishes
//   dice + salt (reveal) when someone calls liar, so nobody can change their dice after betting.
// - The earliest-joined peer is host: it reads everyone's presence, runs engine.js and
//   publishes the public state G in its own presence. If the host leaves, the next one takes
//   over from the last G it saw.
// Presence is no authority: a modified client can still pick its own dice before committing.
// shortcut: friendly-game trust model, upgrade to a real server if strangers play for stakes.
import * as E from './engine.js';

const MS = { gone: 20000, reveal: 15000, res: 8000, bot: 1100 };

export async function sha(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function rollDice(n) {
  const out = [], buf = new Uint8Array(1);
  while (out.length < n) {
    crypto.getRandomValues(buf);
    if (buf[0] < 252) out.push(1 + (buf[0] % 6)); // 252 = 42*6, avoids modulo bias
  }
  return out;
}

const salt = () => rollDice(16).join('') + Math.random().toString(36).slice(2, 8);
const commitText = (code, u, r, d, s) => `${code}|${u}|${r}|${d.join('')}|${s}`;
export const newUid = () => 'u' + Math.random().toString(36).slice(2, 12);

const lobby = (opt = { wild: true, start: 5 }, bots = 0) => ({ e: 0, ph: 'lobby', opt, bots, pl: [] });

// room: {presence(patch), peers(), onPeers(fn)}; me: {u, n}; code: room name.
export function createTable(room, me, code, { onChange = () => {}, now = Date.now, rnd = Math.random, store = null, tick = 500, ms = {} } = {}) {
  const { gone: GONE_MS, reveal: REVEAL_MS, res: RES_MS, bot: BOT_MS } = { ...MS, ...ms };
  const joinedAt = now();
  let H = null, view = null, lastG = null, hostPeer = null, destroyed = false;
  let mine = store?.get?.() || null; // {r, d, s}
  const bots = {}, seen = {}, ok = {}, pending = {};
  let botAt = 0, revealAt = 0, resAt = 0, revealed = -1, kc = 0;
  const nextK = () => (kc = Math.max(now(), kc + 1)); // strictly rising, even within one ms

  room.presence({ v: 1, u: me.u, n: me.n, j: joinedAt });

  const players = (ps) => ps.filter((p) => p.presence?.v === 1 && typeof p.presence.u === 'string');
  const pickHost = (ps) => players(ps).sort((a, b) => a.presence.j - b.presence.j || (a.peer < b.peer ? -1 : 1))[0] || null;
  const byUid = (ps) => {
    const m = {};
    for (const p of players(ps)) if (!m[p.presence.u]) m[p.presence.u] = p.presence;
    return m;
  };

  function verify(u, rv, G) {
    const key = `${u}:${G.r}:${rv.d.join('')}:${rv.s}`;
    if (key in ok) return ok[key];
    if (!pending[key]) {
      pending[key] = 1;
      sha(commitText(code, u, G.r, rv.d, rv.s)).then((h) => { ok[key] = h === G.cm[u]; sync(); });
    }
    return undefined;
  }

  // Host: one pass over everyone's presence. Returns the next state.
  function step(G, ps) {
    const pres = byUid(ps), t = now();
    if (G.ph === 'lobby') {
      const humans = players(ps).sort((a, b) => a.presence.j - b.presence.j).slice(0, E.MAX_PLAYERS);
      const pl = [...new Map(humans.map((p) => [p.presence.u, { u: p.presence.u, n: String(p.presence.n || 'Khách').slice(0, 20) }])).values()];
      const nb = Math.min(G.bots, E.MAX_PLAYERS - pl.length);
      for (let i = 1; i <= nb; i++) pl.push({ u: 'b' + i, n: 'Máy ' + i, b: 1 });
      return { ...G, pl };
    }
    for (const p of G.pl) {
      if (p.b) continue;
      if (pres[p.u]) seen[p.u] = t;
      else if (t - (seen[p.u] ??= t) > GONE_MS) return E.dropSeat(G, p.u);
    }
    const live = G.pl.filter((p) => p.d > 0);
    if (G.ph === 'roll') {
      const cm = {};
      for (const p of live) {
        if (p.b) {
          if (bots[p.u]?.r !== G.r) bots[p.u] = { r: G.r, d: rollDice(p.d) };
          cm[p.u] = 'bot';
        } else if (pres[p.u]?.c?.r === G.r) cm[p.u] = String(pres[p.u].c.h);
      }
      return live.every((p) => cm[p.u]) ? E.openBidding(G, cm) : G;
    }
    if (G.ph === 'bid') {
      const p = G.pl[G.t];
      if (p.b) {
        if (!botAt) botAt = t + BOT_MS * (1 + rnd() * 0.8);
        if (t < botAt) return G;
        botAt = 0;
        return E.act(G, p.u, E.botDecide(G, bots[p.u].d, rnd)) || E.act(G, p.u, { liar: 1 }) || G;
      }
      const a = pres[p.u]?.a;
      if (a && a.r === G.r && a.k > (G.k[p.u] || 0)) {
        const N = E.act(G, p.u, { q: a.q | 0, f: a.f | 0, liar: !!a.liar }) || G;
        return { ...N, k: { ...N.k, [p.u]: a.k } };
      }
      return G;
    }
    if (G.ph === 'reveal') {
      if (!revealAt) revealAt = t;
      const hands = {}, cheats = [];
      let waiting = false;
      for (const p of live) {
        if (p.b) { hands[p.u] = bots[p.u].d; continue; }
        const rv = pres[p.u]?.rv;
        const now_ = rv && rv.r === G.r;
        const good = now_ && Array.isArray(rv.d) && rv.d.length === p.d && rv.d.every((v) => Number.isInteger(v) && v >= 1 && v <= 6) && typeof rv.s === 'string' ? verify(p.u, rv, G) : now_ ? false : undefined;
        if (good === true) hands[p.u] = rv.d.slice();
        else if (good === false) cheats.push(p.u);
        else if (t - revealAt < REVEAL_MS) waiting = true;
        else cheats.push(p.u); // never revealed: counts as caught
      }
      if (waiting && t - revealAt < REVEAL_MS) return G;
      revealAt = 0;
      resAt = t;
      return E.resolve(G, hands, cheats);
    }
    if (G.ph === 'res' && resAt && t - resAt > RES_MS) { resAt = 0; return E.nextRound(G); }
    return G;
  }

  function publish(N) {
    const { e, ...rest } = N;
    const { e: _e, ...was } = H || {};
    if (H && JSON.stringify(rest) === JSON.stringify(was)) return;
    H = { ...N, e: Math.max(H?.e || 0, N.e || 0) + 1 };
    room.presence({ g: H }).catch?.(() => {});
  }

  function sync() {
    if (destroyed) return;
    const ps = room.peers();
    const hp = pickHost(ps);
    hostPeer = hp;
    const iAmHost = !!hp && (hp.sameTab || (hp.isMe && hp.presence.u === me.u && hp.presence.j === joinedAt));
    if (iAmHost) {
      if (!H) {
        // Take over: newest state any peer still shows, else a fresh lobby.
        const gs = players(ps).map((p) => p.presence.g).filter((g) => g && typeof g === 'object');
        if (lastG) gs.push(lastG);
        const best = gs.sort((a, b) => (b.e || 0) - (a.e || 0))[0];
        let G0 = best ? { ...best } : lobby();
        if (['roll', 'bid', 'reveal'].includes(G0.ph) && G0.pl.some((p) => p.b && p.d > 0)) G0 = E.startRound(G0, G0.t); // bot dice lived on the old host
        if (G0.ph === 'res') resAt = now();
        publish(G0); // H is null here, so this always broadcasts with a higher epoch
      }
      publish(step(H, ps));
      view = H;
    } else {
      H = null;
      const g = hp?.presence?.g;
      view = g && typeof g === 'object' && Array.isArray(g.pl) ? g : lastG;
    }
    if (view) lastG = view;
    autoReveal();
    onChange(api.state());
  }

  function autoReveal() {
    const G = view;
    if (!G || G.ph !== 'reveal' || !mine || mine.r !== G.r) return;
    const i = E.seatOf(G, me.u);
    if (i < 0 || G.pl[i].d <= 0) return;
    if (revealed !== G.r) { revealed = G.r; room.presence({ rv: { r: G.r, d: mine.d, s: mine.s } }); }
  }

  const hostOnly = (fn) => (...a) => { if (H) { publish(fn(H, ...a)); sync(); } };

  const api = {
    state() {
      const G = view;
      const i = G ? E.seatOf(G, me.u) : -1;
      return {
        G, me, code, host: !!H, hostName: hostPeer?.presence?.n || '', hostU: hostPeer?.presence?.u || null,
        seat: i, myDice: mine && G && mine.r === G.r ? mine.d : null,
        needRoll: !!G && G.ph === 'roll' && i >= 0 && G.pl[i].d > 0 && !(mine && mine.r === G.r),
        myTurn: !!G && G.ph === 'bid' && i === G.t,
        peers: players(room.peers()).map((p) => ({ u: p.presence.u, n: p.presence.n, isMe: p.sameTab, rolled: p.presence.c?.r ?? null, guest: !!p.guest })),
      };
    },
    async roll() {
      const G = view, i = G ? E.seatOf(G, me.u) : -1;
      if (!G || G.ph !== 'roll' || i < 0 || (mine && mine.r === G.r)) return;
      const d = rollDice(G.pl[i].d), s = salt();
      mine = { r: G.r, d, s };
      store?.set?.(mine);
      await room.presence({ c: { r: G.r, h: await sha(commitText(code, me.u, G.r, d, s)) } });
      sync();
    },
    bid(q, f) { if (view) room.presence({ a: { r: view.r, k: nextK(), q, f } }).then?.(sync); },
    liar() { if (view) room.presence({ a: { r: view.r, k: nextK(), liar: 1 } }).then?.(sync); },
    rename(n) { me.n = String(n).slice(0, 20); room.presence({ n: me.n }); },
    start: hostOnly((G) => (G.ph === 'lobby' && G.pl.length >= 2 ? E.newGame(G.pl, G.opt, Math.floor(rnd() * G.pl.length)) : G)),
    setOpt: hostOnly((G, opt) => (G.ph === 'lobby' ? { ...G, opt: { ...G.opt, ...opt } } : G)),
    setBots: hostOnly((G, n) => (G.ph === 'lobby' ? { ...G, bots: Math.max(0, Math.min(E.MAX_PLAYERS - 1, n)) } : G)),
    next: hostOnly((G) => { resAt = 0; return G.ph === 'res' ? E.nextRound(G) : G; }),
    toLobby: hostOnly((G) => (G.ph === 'over' ? lobby(G.opt, G.pl.filter((p) => p.b).length) : G)),
    kick: hostOnly((G, u) => (G.ph === 'lobby' ? G : E.dropSeat(G, u))),
    destroy() { destroyed = true; clearInterval(timer); unsub?.(); },
    sync,
  };

  const unsub = room.onPeers(() => sync());
  const timer = setInterval(sync, tick);
  queueMicrotask(sync);
  return api;
}

// A room with only this page in it: solo play against bots, and the base for test rooms.
export function localRoom() {
  return fakeHub().client();
}

// In-memory hub: several clients share presence like the real room does.
export function fakeHub() {
  const clients = new Set();
  let n = 0;
  return {
    clients,
    client() {
      const self = { peer: 'p' + ++n + Math.random().toString(36).slice(2, 6), presence: {}, handlers: new Set(), on: true };
      clients.add(self);
      const notifyAll = () => queueMicrotask(() => { for (const c of clients) for (const h of c.handlers) h({}); });
      const api = {
        presence(patch) {
          if (!self.on) return Promise.resolve();
          const p = { ...self.presence };
          for (const [k, v] of Object.entries(patch)) v === null ? delete p[k] : (p[k] = JSON.parse(JSON.stringify(v)));
          self.presence = Object.freeze(p);
          notifyAll();
          return Promise.resolve();
        },
        peers() {
          return [...clients].filter((c) => c.on).map((c) => ({ peer: c.peer, presence: c.presence, isMe: c === self, sameTab: c === self, kind: 'viewer', guest: false, by: null }));
        },
        onPeers(fn) { self.handlers.add(fn); return () => self.handlers.delete(fn); },
        connected: () => self.on,
        leave() { self.on = false; clients.delete(self); notifyAll(); },
        self,
      };
      return api;
    },
  };
}
