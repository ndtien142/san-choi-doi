// Two-player online card table over room presence, with no host and no dealer.
// - The first two pages to join (by join time) are seats 0 and 1, the rest are refused.
// - Each seat publishes its own move log; both pages replay both logs with the same rules,
//   so they always agree on the state (the adapter turns logs into a game state).
// - Cards are dealt by mental poker (dealer.js): per deal d, seat 0 publishes the first
//   encrypted shuffle, seat 1 the second, then each strips its layer from the other's cards.
// - When a deal ends both publish their keys and each checks every card the other claimed.
// Presence is no authority: a page that lies about a move is caught by the replay (illegal
// move) or by the key check at the end of the deal (wrong card).
import { keygen, layer1, layer2, strip, open, verify, packKey, readKey } from './dealer.js';

const keyToJson = (k) => (k ? { e: k.e.toString(), d: k.d.toString() } : null);
const keyFromJson = (k) => (k ? { e: BigInt(k.e), d: BigInt(k.d) } : null);

export function createDuoTable(room, me, code, A, { onChange = () => {}, store = null, tick = 400 } = {}) {
  const saved = store?.get?.() || null;
  let S = saved && saved.u === me.u ? {
    ...saved, keys: Object.fromEntries(Object.entries(saved.keys || {}).map(([d, k]) => [d, keyFromJson(k)])),
  } : { u: me.u, j: Date.now(), d: 0, keys: {}, carries: { 0: A.initialCarry() }, list2: {}, mine: {}, verified: {}, final: null, pres: {} };
  let view = { phase: 'wait' }, destroyed = false, lastPersist = '';

  const persist = () => {
    const out = { ...S, keys: Object.fromEntries(Object.entries(S.keys).map(([d, k]) => [d, keyToJson(k)])) };
    const txt = JSON.stringify(out);
    if (txt !== lastPersist) { lastPersist = txt; store?.set?.(out); }
  };
  const pub = (patch) => {
    S.pres = { ...S.pres, ...patch };
    room.presence(patch).catch?.(() => {});
  };
  pub({ v: 3, g: A.id, u: me.u, n: me.n, j: S.j, ...S.pres });

  const seatsOf = (ps) => {
    const seen = new Set(), out = [];
    for (const p of [...ps].filter((p) => p.presence?.v === 3 && p.presence.g === A.id && typeof p.presence.u === 'string').sort((a, b) => a.presence.j - b.presence.j || (a.peer < b.peer ? -1 : 1))) {
      if (seen.has(p.presence.u)) continue;
      seen.add(p.presence.u); out.push(p.presence);
    }
    return out;
  };
  const myPres = () => S.pres;

  function sync() {
    if (destroyed) return;
    const seats = seatsOf(room.peers());
    const seat = seats.findIndex((p) => p.u === me.u);
    if (seat < 0 || seat > 1) { view = { phase: seat < 0 ? 'wait' : 'full', seats }; return done(); }
    if (seats.length < 2) { view = { phase: 'wait', seat, seats }; return done(); }
    const opp = seats[1 - seat], mine = myPres();
    const d = S.d, L = A.layout(d);

    if (S.final) { view = { phase: 'play', seat, seats, st: S.final, carry: S.carries[d], d, closed: true, ended: true, verified: S.verified }; return done(); }

    // ---- deal (board games have no cards: nothing to deal or check) ----
    if (A.noDeal) S.mine[d] ??= [];
    else if (!S.keys[d]) S.keys[d] = keygen();
    const k = S.keys[d];
    if (!A.noDeal && seat === 0 && mine.dk?.d !== d) pub({ dk: { d, s: layer1(k) } });
    if (!A.noDeal && seat === 1 && mine.dk?.d !== d && opp.dk?.d === d && Array.isArray(opp.dk.s)) {
      const s = layer2(opp.dk.s, k);
      if (!s) { view = { phase: 'error', msg: 'Bộ bài đối thủ gửi bị lỗi.' }; return done(); }
      pub({ dk: { d, s } });
    }
    const s2 = seat === 1 ? (mine.dk?.d === d ? mine.dk.s : null) : (opp.dk?.d === d && Array.isArray(opp.dk.s) ? opp.dk.s : null);
    if (s2 && !S.list2[d]) S.list2[d] = s2;
    const list2 = S.list2[d];
    if (list2 && mine.dk?.d === d && !mine.dk.p) pub({ dk: { ...mine.dk, p: strip(list2, L[1 - seat], k) } });
    if (!S.mine[d] && list2 && opp.dk?.d === d && Array.isArray(opp.dk.p)) {
      const h = open(opp.dk.p, L[seat], k);
      if (!h) { view = { phase: 'error', msg: 'Không mở được bài: dữ liệu chia bài không khớp.' }; return done(); }
      S.mine[d] = h;
    }
    if (!S.mine[d]) { view = { phase: 'deal', seat, seats, d }; return done(); }

    // ---- replay ----
    const logOf = (p) => (p.lg?.d === d && Array.isArray(p.lg.a) ? p.lg.a.map(String) : []);
    const logs = seat === 0 ? [logOf(mine), logOf(opp)] : [logOf(opp), logOf(mine)];
    const oppRv = opp.rv?.d === d && Array.isArray(opp.rv.h) ? opp.rv.h.filter((x) => Array.isArray(x)).map(([j, c]) => ({ j: j | 0, c: c | 0 })) : null;
    const R = A.replay({ d, seat, carry: S.carries[d], mine: S.mine[d], oppReveal: oppRv, logs });
    if (R.revealNow && mine.rv?.d !== d) pub({ rv: { d, h: S.mine[d].map(({ j, c }) => [j, c]) } });
    if (!A.noDeal && R.closed && mine.ky?.d !== d) pub({ ky: { d, e: packKey(k) } });
    if (opp.ky?.d === d && S.verified[d] === undefined && list2) {
      const eo = readKey(opp.ky.e);
      S.verified[d] = !!eo && verify(list2, A.claims(logs[1 - seat], oppRv), k.e, eo);
    }
    // Next deal once both are ready.
    if (R.closed && (mine.nx | 0) > d && (opp.nx | 0) > d) {
      const n = A.next(S.carries[d], R.st);
      if (n.final) S.final = n.final;
      else { S.carries[d + 1] = n.carry; S.d = d + 1; }
      persist();
      return sync();
    }
    view = { phase: 'play', seat, seats, st: R.st, carry: S.carries[d], d, closed: R.closed, err: R.err, verified: S.verified, ready: (mine.nx | 0) > d, oppReady: (opp.nx | 0) > d };
    done();
  }

  function done() { persist(); onChange(view); }

  const api = {
    view: () => view,
    mine: () => S.mine[S.d] || [],
    // Append a public move to my log for the current deal, if the replay accepts it.
    push(entry) {
      if (!entry || view.phase !== 'play' || view.closed) return false;
      const d = S.d, cur = S.pres.lg?.d === d ? S.pres.lg.a : [];
      pub({ lg: { d, a: [...cur, entry] } });
      sync();
      return true;
    },
    ready() { if (view.closed && !S.final) { pub({ nx: S.d + 1 }); sync(); } },
    rename(n) { me.n = n; pub({ n }); },
    destroy() { destroyed = true; clearInterval(timer); unsub?.(); },
    sync,
  };
  const unsub = room.onPeers(() => sync());
  const timer = setInterval(sync, tick);
  queueMicrotask(sync);
  return api;
}

// Replay helper: apply both logs in turn order. apply(st, seat, entry) returns the new state or null.
export function replayTurns(st, logs, apply, stop = (s) => s.over || s.pause) {
  const at = [0, 0];
  while (!stop(st)) {
    const s = st.turn, e = logs[s][at[s]];
    if (e === undefined) break;
    const n = apply(st, s, e);
    if (!n) return { st, err: { seat: s, entry: e } };
    st = n; at[s]++;
  }
  return { st, err: null };
}
