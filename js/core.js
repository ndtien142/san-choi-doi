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
