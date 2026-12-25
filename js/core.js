// Shared helpers for every game in the collection. No DOM access at import time (tests import it).

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Storage may be missing or throw inside the sandboxed frame.
const box = (kind) => ({
  get(k) { try { return JSON.parse(globalThis[kind]?.getItem(k) ?? 'null'); } catch { return null; } },
  set(k, v) { try { globalThis[kind]?.setItem(k, JSON.stringify(v)); } catch {} return v; },
  del(k) { try { globalThis[kind]?.removeItem(k); } catch {} },
});
export const ls = box('localStorage');
export const ss = box('sessionStorage');

const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// A die face as HTML. 1 and 4 get red pips, like the dice sold in Vietnamese markets.
export const die = (v, cls = '') =>
  `<span class="die f${v} ${cls}" role="img" aria-label="mặt ${v}">${Array.from({ length: 9 }, (_, i) => `<i${PIPS[v]?.includes(i) ? ' class="p"' : ''}></i>`).join('')}</span>`;
export const dieBack = (cls = '') => `<span class="die back ${cls}" aria-hidden="true"></span>`;

// Keep keyboard focus on the same control across a full re-render.
export function paint(el, html) {
  const k = document.activeElement?.dataset?.k;
  el.innerHTML = html;
  if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus();
}

// ---- seeded random kept inside a game's state (st.seed), so a saved state replays the same ----
export function rand(st) {
  let a = (st.seed = (st.seed + 0x6d2b79f5) | 0);
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const ri = (st, n) => Math.floor(rand(st) * n);
export function shuffle(a, st) {
  for (let i = a.length - 1; i > 0; i--) { const j = ri(st, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const newSeed = () => (Math.random() * 2 ** 31) | 0;

// ---- 52-card deck: card id c, rank = c >> 2 (0 = 3 ... 11 = A, 12 = 2), suit = c & 3 (♠ ♣ ♦ ♥) ----
export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
export const SUITS = ['♠', '♣', '♦', '♥'];
export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;
export const deck = () => Array.from({ length: 52 }, (_, i) => i);
export const cardName = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export function card(c, { cls = '', a = '', on = false } = {}) {
  const red = suitOf(c) >= 2 ? ' red' : '';
  const inner = `<span class="cr">${RANKS[rankOf(c)]}</span><span class="cs">${SUITS[suitOf(c)]}</span>`;
  return a
    ? `<button class="card${red}${on ? ' on' : ''} ${cls}" data-a="${a}" data-k="${a}" aria-pressed="${on}" aria-label="${cardName(c)}">${inner}</button>`
    : `<span class="card${red} ${cls}" role="img" aria-label="${cardName(c)}">${inner}</span>`;
}
export const cardBack = (cls = '') => `<span class="card back ${cls}" aria-hidden="true"></span>`;

// Read Vietnamese text aloud with the browser voice, if it has one.
export function speak(text) {
  try {
    const v = speechSynthesis.getVoices().find((x) => /^vi/i.test(x.lang));
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'vi-VN'; if (v) u.voice = v; u.rate = 0.95;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch {}
}
