// Party decks online: the earliest page in the room hosts. It keeps the table state in its
// presence; players send actions in theirs. The turn player draws; the host can also move
// a turn on for someone who stepped away. Nothing is secret here, so no crypto.
import { DECKS, PENALTY, fill } from '../party/decks.js';
import { draw } from '../party/ui.js';

const GONE_MS = 20000;
const MAXP = 12;

export function createPartyTable(room, me, deckId, custom = {}, { onChange = () => {}, now = Date.now, tick = 500, gone = GONE_MS } = {}) {
  const D = DECKS[deckId];
  const j = now();
  let H = null, view = null, kc = 0, destroyed = false;
  const seen = {};
  const nextK = () => (kc = Math.max(now(), kc + 1));
  room.presence({ v: 4, g: deckId, u: me.u, n: me.n, j });

  const players = (ps) => {
    const out = new Map();
    for (const p of [...ps].filter((p) => p.presence?.v === 4 && p.presence.g === deckId && typeof p.presence.u === 'string').sort((a, b) => a.presence.j - b.presence.j)) {
      if (!out.has(p.presence.u)) out.set(p.presence.u, { u: p.presence.u, n: String(p.presence.n || 'Khách').slice(0, 20), pr: p.presence, me: p.sameTab });
    }
    return [...out.values()];
  };

  function step(G, list) {
    const t = now(), byU = new Map(list.map((p) => [p.u, p]));
    // Seats follow who is here: newcomers join the end of the rotation, the absent drop out.
    let pl = G.players.filter((p) => { if (byU.has(p.u)) { seen[p.u] = t; return true; } return t - (seen[p.u] ??= t) < gone; });
    for (const p of list) if (!pl.some((x) => x.u === p.u) && pl.length < (D.max || MAXP)) pl.push({ u: p.u, n: p.n });
    pl = pl.map((p) => ({ ...p, n: byU.get(p.u)?.n || p.n }));
    let N = { ...G, players: pl, turn: pl.length ? G.turn % pl.length : 0 };
    if (G.players[G.turn] && pl[N.turn]?.u !== G.players[G.turn].u) N = { ...N, card: null, swaps: 0 }; // the turn player left
    if (N.ph !== 'play') return N;
    for (const p of list) {
      const a = p.pr.a;
      if (!a || !(a.k > (N.k[p.u] || 0))) continue;
      N = { ...N, k: { ...N.k, [p.u]: a.k } };
      const cur = N.players[N.turn];
      if (!cur || (p.u !== cur.u && p.u !== me.u)) continue; // only the turn player, or the host
      N = apply(N, String(a.t || ''));
    }
    return N;
  }

  function apply(G, a) {
    const cur = G.players[G.turn];
    if (a.startsWith('draw:') && !G.card && D.kinds[a.slice(5)]) return pick(G, a.slice(5));
    if (a === 'swap' && G.card && G.swaps < 1) return { ...pick(G, G.card.kind), swaps: G.swaps + 1 };
    if ((a === 'done' || a === 'skip') && G.card) {
      const t = G.tally[cur.u] || [0, 0];
      return { ...G, card: null, swaps: 0, turn: (G.turn + 1) % G.players.length, tally: { ...G.tally, [cur.u]: a === 'done' ? [t[0] + 1, t[1]] : [t[0], t[1] + 1] } };
    }
    return G;
  }

  function pick(G, kind) {
    const st = { seed: G.seed, level: G.level, custom, piles: G.piles };
    const r = draw(st, D, kind);
    if (!r) return G;
    const cur = G.players[G.turn];
    const others = G.players.filter((p) => p.u !== cur.u);
    const B = others.length ? others[Math.floor(((st.seed >>> 0) % 997) / 997 * others.length)].n : cur.n;
    return { ...G, seed: st.seed, piles: r.piles, card: { kind, text: fill(r.text, { A: cur.n, B, pen: PENALTY[G.pen].x }) } };
  }

  function publish(N) {
    const { e, ...a } = N, { e: _, ...b } = H || {};
    if (H && JSON.stringify(a) === JSON.stringify(b)) return;
    H = { ...N, e: Math.max(H?.e || 0, N.e || 0) + 1 };
    room.presence({ gs: H }).catch?.(() => {});
  }

  function sync() {
    if (destroyed) return;
    const list = players(room.peers());
    const host = list[0];
    const iHost = !!host && host.u === me.u && host.pr.j === j;
    if (iHost) {
      if (!H) {
        const best = list.map((p) => p.pr.gs).filter((g) => g && Array.isArray(g.players)).sort((a, b) => (b.e || 0) - (a.e || 0))[0];
        publish(best ? { ...best } : { e: 0, ph: 'lobby', level: 1, pen: 'nuoc', adult: false, players: [], turn: 0, card: null, swaps: 0, tally: {}, k: {}, seed: (Math.random() * 2 ** 31) | 0, piles: {} });
      }
      publish(step(H, list));
      view = H;
    } else {
      H = null;
      const g = host?.pr?.gs;
      view = g && Array.isArray(g.players) ? g : view;
    }
    onChange(api.state());
  }

  const hostOnly = (fn) => (...a) => { if (H) { publish(fn(H, ...a)); sync(); } };
  const api = {
    state: () => ({ G: view, host: !!H, me, list: players(room.peers()).map(({ u, n }) => ({ u, n })) }),
    act(t) { room.presence({ a: { k: nextK(), t } }).then?.(sync); },
    rename(n) { me.n = n; room.presence({ n }); },
    setLevel: hostOnly((G, level) => (G.ph === 'lobby' && level >= 1 && level <= D.levels.length ? { ...G, level, piles: {} } : G)),
    setPen: hostOnly((G, pen) => (G.ph === 'lobby' && PENALTY[pen] ? { ...G, pen, adult: false } : G)),
    setAdult: hostOnly((G, adult) => (G.ph === 'lobby' ? { ...G, adult: !!adult } : G)),
    start: hostOnly((G) => (G.ph === 'lobby' && G.players.length >= D.min && (deckId !== 'drink' || G.pen !== 'ruou' || G.adult) ? { ...G, ph: 'play', turn: 0, card: null } : G)),
    toLobby: hostOnly((G) => ({ ...G, ph: 'lobby', card: null })),
    destroy() { destroyed = true; clearInterval(timer); unsub?.(); },
    sync,
  };
  const unsub = room.onPeers(() => sync());
  const timer = setInterval(sync, tick);
  queueMicrotask(sync);
  return api;
}
