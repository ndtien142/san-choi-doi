// Multi-player dice tables: the earliest page in the room hosts. It keeps the table in its
// presence (gs); players send actions in theirs (a: {k, t}). Rules R decide what each action does.
// shortcut: the host page rolls the dice, so a host running a modified page could rig them;
// add commit-reveal from every player if these games ever play for anything real.
const GONE_MS = 20000;

export const rnd32 = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const rnd6 = () => { let x; do x = rnd32(); while (x >= 4294967292); return x % 6; }; // 4294967292 = 6 * 715827882

export function createHostTable(room, me, R, { onChange = () => {}, now = Date.now, tick = 500, gone = GONE_MS } = {}) {
  const j = now();
  let H = null, view = null, kc = 0, destroyed = false;
  const seen = {};
  const nextK = () => (kc = Math.max(now(), kc + 1));
  room.presence({ v: 5, g: R.id, u: me.u, n: me.n, j });

  const players = (ps) => {
    const out = new Map();
    for (const p of [...ps].filter((p) => p.presence?.v === 5 && p.presence.g === R.id && typeof p.presence.u === 'string').sort((a, b) => a.presence.j - b.presence.j)) {
      if (!out.has(p.presence.u)) out.set(p.presence.u, { u: p.presence.u, n: String(p.presence.n || 'Khách').slice(0, 20), pr: p.presence });
    }
    return [...out.values()];
  };

  function step(G, list) {
    const t = now(), byU = new Map(list.map((p) => [p.u, p]));
    const here = (u) => { if (byU.has(u)) { seen[u] = t; return true; } return t - (seen[u] ??= t) < gone; };
    if (G.ph === 'lobby') {
      const pl = G.players.filter((p) => here(p.u));
      for (const p of list) if (!pl.some((x) => x.u === p.u) && pl.length < R.max) pl.push({ u: p.u, n: p.n });
      return { ...G, players: pl.map((p) => ({ ...p, n: byU.get(p.u)?.n || p.n })) };
    }
    let N = G;
    // Players who left the game for good drop out; newcomers watch until the next game.
    for (const u of G.st.order) if (!here(u) && N.st.order.length > 1 && !N.st.over) N = { ...N, st: R.drop(N.st, N.st.order.indexOf(u)) };
    for (const p of list) {
      const a = p.pr.a;
      if (!a || !(a.k > (N.k[p.u] || 0))) continue;
      N = { ...N, k: { ...N.k, [p.u]: a.k } };
      const pi = N.st.order.indexOf(p.u);
      // R.anyone: late joiners play too (Lô Tô), so actions come with who sent them.
      const s = pi < 0 && !R.anyone ? null : R.act(N.st, pi, String(a.t || ''), p.u === me.u, { u: p.u, n: p.n });
      if (s) N = { ...N, st: s };
    }
    return R.tick ? { ...N, st: R.tick(N.st, t) } : N;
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
    if (host && host.u === me.u && host.pr.j === j) {
      if (!H) {
        // Take over the newest table any page still shows, or open a lobby.
        const best = list.map((p) => p.pr.gs).filter((g) => g && Array.isArray(g.players)).sort((a, b) => (b.e || 0) - (a.e || 0))[0];
        publish(best ? { ...best } : { e: 0, ph: 'lobby', players: [], st: null, k: {} });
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

  const api = {
    state: () => ({ G: view, host: !!H, me, list: players(room.peers()).map(({ u, n }) => ({ u, n })) }),
    act(t) { room.presence({ a: { k: nextK(), t } }).then?.(sync); },
    rename(n) { me.n = n; room.presence({ n }); },
    start() { if (H && H.ph === 'lobby' && H.players.length >= R.min) { publish({ ...H, ph: 'play', st: R.start(H.players) }); sync(); } },
    toLobby() { if (H) { publish({ ...H, ph: 'lobby', st: null }); sync(); } },
    destroy() { destroyed = true; clearInterval(timer); unsub?.(); },
    sync,
  };
  const unsub = room.onPeers(() => sync());
  const timer = setInterval(sync, tick);
  queueMicrotask(sync);
  return api;
}
