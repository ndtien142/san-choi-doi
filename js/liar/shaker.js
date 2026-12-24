// Nón lắc: a dice cup for playing at a real table, one phone per player. No network:
// shake, keep the hat down, hold the hat to peek, open it when someone calls "nói dối".
import { die, ls } from '../core.js';

const KEY = 'shaker';
const rnd6 = () => { const a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= 4294967292); return 1 + (a[0] % 6); };

// Spots for n dice inside the hat's footprint, kept apart so no die hides another.
function scatter(n) {
  for (let tries = 0; ; tries++) {
    const out = [];
    for (let k = 0; k < n && out.length < n; k++) {
      for (let t = 0; t < 60; t++) {
        const p = { x: 14 + Math.random() * 72, y: 12 + Math.random() * 70, r: Math.round(Math.random() * 60 - 30) };
        if (out.every((q) => Math.hypot((q.x - p.x) * 1.6, q.y - p.y) > 26 - tries)) { out.push(p); break; }
      }
    }
    if (out.length === n) return out;
  }
}

export function hatSvg() {
  const ribs = Array.from({ length: 11 }, (_, i) => { const x = 22 + i * 15.6; return `<path d="M100 8 L${x} ${120 + Math.sin((i / 10) * Math.PI) * 9}"/>`; }).join('');
  return `<svg viewBox="0 0 200 150" class="hat" aria-hidden="true">
    <defs><linearGradient id="hatg" x1="0" x2="1"><stop offset="0" stop-color="#b9914a"/><stop offset=".45" stop-color="#f3dfa6"/><stop offset="1" stop-color="#a47c3a"/></linearGradient></defs>
    <path d="M100 6 L192 118 Q100 142 8 118 Z" fill="url(#hatg)"/>
    <g stroke="#8d6a32" stroke-width="1.2" opacity=".55" fill="none">${ribs}</g>
    <g stroke="#7a5a28" stroke-width="1" opacity=".35" fill="none"><path d="M70 45 Q100 50 130 45"/><path d="M48 72 Q100 82 152 72"/><path d="M28 97 Q100 111 172 97"/></g>
    <path d="M8 118 Q100 142 192 118 Q100 132 8 118Z" fill="#7d5a26"/>
    <path d="M30 122 Q100 160 170 122" stroke="#c4302b" stroke-width="5" fill="none" stroke-linecap="round"/>
  </svg>`;
}

// Short wooden rattles made from noise, so there is no sound file to load.
let ac = null;
function rattle(ms) {
  try {
    ac ??= new AudioContext();
    const t0 = ac.currentTime, n = Math.round(ms / 55);
    for (let i = 0; i < n; i++) {
      const len = 0.03, buf = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate), d = buf.getChannelData(0);
      for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 3);
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 2200; g.gain.value = 0.5 + Math.random() * 0.5;
      src.connect(f).connect(g).connect(ac.destination);
      src.start(t0 + (i * ms) / n / 1000 + Math.random() * 0.02);
    }
  } catch {}
}

export function mountShaker(el) {
  const saved = ls.get(KEY);
  const S = saved && Array.isArray(saved.dice) ? saved : { n: 5, dice: [], pos: [], covered: false, sound: true };
  let shaking = false, motionOn = false, peek = false, last = 0;
  const onMotion = (ev) => {
    const g = ev.accelerationIncludingGravity || {};
    if (Math.hypot(g.x || 0, g.y || 0, g.z || 0) > 24 && Date.now() - last > 1500) { last = Date.now(); roll(); }
  };
  const save = () => ls.set(KEY, S);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function draw() {
    const dice = S.dice.map((v, i) => `<span class="sdie" style="left:${S.pos[i].x}%;top:${S.pos[i].y}%;--r:${S.pos[i].r}deg">${die(v, 'lg')}</span>`).join('');
    const hatState = shaking ? 'down shaking' : S.covered ? (peek ? 'down peek' : 'down') : 'up';
    el.innerHTML = `<section class="shaker">
      <div class="cupzone">
        <div class="tray"><div class="sdice" aria-live="polite" aria-label="${S.covered ? 'Xúc xắc đang úp' : 'Xúc xắc: ' + S.dice.join(', ')}">${S.covered && !peek ? '' : dice}</div></div>
        <button class="hatbtn ${hatState}" data-a="hat" aria-label="${S.covered ? 'Giữ để hé nón xem' : 'Úp nón'}">${hatSvg()}</button>
      </div>
      <p class="note center-text">${!S.dice.length ? 'Bấm Lắc để bắt đầu.' : S.covered ? 'Giữ tay trên nón để hé xem. Đừng để ai nhìn thấy.' : 'Nón đang mở, cả bàn cùng xem.'}</p>
      <div class="row center shaker-btns">
        <button class="btn" data-a="cover" ${S.dice.length && !shaking ? '' : 'disabled'}>${S.covered ? 'Mở nón' : 'Úp nón'}</button>
        <button class="btn gold big-btn" data-a="roll" ${shaking ? 'disabled' : ''}>Lắc</button>
      </div>
      <div class="row center">
        <span class="stepper" role="group" aria-label="Số xúc xắc"><button class="btn ghost" data-a="less" aria-label="Bớt một viên" ${S.n > 1 && !shaking ? '' : 'disabled'}>−</button><b>${S.n} viên</b><button class="btn ghost" data-a="more" aria-label="Thêm một viên" ${S.n < 6 && !shaking ? '' : 'disabled'}>+</button></span>
        <button class="chip${S.sound ? ' on' : ''}" data-a="sound" aria-pressed="${S.sound}">Tiếng và rung</button>
        ${'DeviceMotionEvent' in window && matchMedia('(pointer: coarse)').matches ? `<button class="chip${motionOn ? ' on' : ''}" data-a="motion" aria-pressed="${motionOn}">${motionOn ? 'Đang bật lắc máy' : 'Lắc điện thoại để lắc'}</button>` : ''}
      </div>
    </section>`;
  }

  function roll() {
    if (shaking) return;
    shaking = true; S.covered = true; peek = false;
    S.dice = Array.from({ length: S.n }, rnd6); S.pos = scatter(S.n); save();
    const ms = still ? 0 : 900;
    if (S.sound) { rattle(Math.max(ms, 300)); navigator.vibrate?.([40, 50, 40, 50, 40, 50, 60]); }
    draw();
    setTimeout(() => { shaking = false; draw(); }, ms);
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'roll') return roll();
    if (a === 'cover' || (a === 'hat' && !S.covered && S.dice.length)) { S.covered = !S.covered; peek = false; save(); return draw(); }
    if (a === 'less' || a === 'more') { S.n = Math.max(1, Math.min(6, S.n + (a === 'more' ? 1 : -1))); save(); return draw(); }
    if (a === 'sound') { S.sound = !S.sound; save(); return draw(); }
    if (a === 'motion' && !motionOn) {
      try { if (typeof DeviceMotionEvent.requestPermission === 'function' && (await DeviceMotionEvent.requestPermission()) !== 'granted') return; } catch { return; }
      ac ??= new AudioContext(); // unlocked by this tap, so shakes can make sound later
      addEventListener('devicemotion', onMotion);
      motionOn = true; draw();
    }
  });
  // Hold the covered hat to lift its edge and look; let go to cover again.
  const setPeek = (v) => { if (S.covered && !shaking && S.dice.length && peek !== v) { peek = v; draw(); } };
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-a="hat"]')) setPeek(true); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => setPeek(false));
  el.addEventListener('contextmenu', (e) => { if (e.target.closest('.hatbtn')) e.preventDefault(); });

  draw();
  return { destroy() { removeEventListener('devicemotion', onMotion); } };
}
