'use strict';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const docTop = el => {
  let y = 0;
  for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
  return y;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

function fit(c, maxDpr) {
  const r = c.getBoundingClientRect();
  const d = Math.min(devicePixelRatio || 1, maxDpr);
  const g = c.getContext('2d');
  c.width = Math.max(1, Math.round(r.width * d));
  c.height = Math.max(1, Math.round(r.height * d));
  g.setTransform(d, 0, 0, d, 0, 0);
  return { g, w: r.width, h: r.height, d };
}

function whileVisible(els, frame, stop) {
  const seen = new Set();
  let id = 0;
  const tick = now => {
    frame(now / 1000);
    id = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(es => {
    for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
    cancelAnimationFrame(id);
    if (seen.size) id = requestAnimationFrame(tick);
    else stop?.();
  });
  [].concat(els).forEach(el => el && io.observe(el));
}

function sprite(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  return c;
}

(document.fonts ? document.fonts.ready : Promise.resolve()).then(() =>
  document.documentElement.classList.add('go')
);

/* ── Flip-tile hero text when pointing at GitHub or LinkedIn orbs ── */
function advances(host, text) {
  const probe = document.createElement('span');
  const range = document.createRange();
  const xs = [];
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
  probe.textContent = text;
  host.append(probe);
  for (let i = 0; i < text.length; i++) {
    range.setStart(probe.firstChild, i);
    range.setEnd(probe.firstChild, i + 1);
    xs.push(range.getBoundingClientRect().left);
  }
  xs.push(probe.getBoundingClientRect().right);
  const em = parseFloat(getComputedStyle(probe).fontSize) || 16;
  probe.remove();
  return xs.slice(1).map((x, i) => (x - xs[i]) / em);
}

const GONE_MS = 600;
function board(el) {
  const orig = el.textContent;
  const memo = {};
  const layers = {};
  const widths = s => (memo[s] ||= advances(el, s));
  const W = widths(orig).reduce((a, b) => a + b, 0) || 1;
  const make = (text, over) => {
    const row = document.createElement('span');
    const w = widths(text);
    row.className = over ? 'tiles over off' : 'tiles';
    row.setAttribute('aria-hidden', 'true');
    let x = 0;
    for (let i = 0; i < text.length; i++) {
      const t = document.createElement('span');
      t.textContent = text[i] === ' ' ? '\u00a0' : text[i];
      t.style.width = w[i].toFixed(4) + 'em';
      t.style.setProperty('--x', ((x + w[i] / 2) / W).toFixed(3));
      x += w[i];
      row.append(t);
    }
    return row;
  };
  const sr = document.createElement('span');
  sr.className = 'sr';
  sr.textContent = orig;
  layers[orig] = make(orig, false);
  el.textContent = '';
  el.append(sr, layers[orig]);
  for (const key of ['github', 'loginat', 'linkedin']) {
    const s = el.dataset[key];
    if (s && !layers[s]) el.append((layers[s] = make(s, true)));
  }
  let shown = orig;
  return key => {
    const text = key ? el.dataset[key] ?? orig : orig;
    if (text === shown) return;
    const prev = layers[shown];
    const next = layers[text];
    if (prev) {
      prev.classList.add('gone');
      prev.goneAt = performance.now();
    }
    if (next) {
      if (next.classList.contains('gone') && performance.now() - next.goneAt > GONE_MS) {
        next.classList.add('snap', 'off');
        next.classList.remove('gone');
        void next.offsetWidth;
        next.classList.remove('snap');
      }
      next.classList.remove('gone', 'off');
    }
    shown = text;
  };
}

const links = $('.hero-links');
if (links) {
  let boards = [];
  let returnFrame = 0;
  const say = key => {
    cancelAnimationFrame(returnFrame);
    links.closest('.hero-inner')?.classList.toggle('profiles-returning', !key);
    if (key) links.dataset.on = key;
    else delete links.dataset.on;
    $$('.orb', links).forEach(o => o.classList.toggle('on', o.dataset.key === key));
    boards.forEach(show => show(key));
  };
  const unsay = () => {
    cancelAnimationFrame(returnFrame);
    returnFrame = requestAnimationFrame(() => say());
  };
  Promise.all(['850 100px Archivo', 'italic 400 40px "Instrument Serif"'].map(f => document.fonts?.load(f)))
    .catch(() => {})
    .then(() => {
      boards = $$('[data-board]').map(board);
      const name = $('.hero-name');
      const heroTop = $('.hero-top');
      if (!name || !heroTop) return;
      const fitName = () => {
        const row = name.querySelector('.line:last-child .tiles');
        if (!row) return;
        const naturalEm = row.getBoundingClientRect().width / parseFloat(getComputedStyle(name).fontSize);
        const available = Math.floor(name.clientWidth / (naturalEm + 0.12));
        if (available > 0 && name.style.getPropertyValue('--name-fit') !== available + 'px') {
          name.style.setProperty('--name-fit', available + 'px');
        }
      };
      fitName();
      new ResizeObserver(fitName).observe(heroTop);
    });
  $$('.orb', links).forEach(o => {
    o.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') say(o.dataset.key);
    });
    o.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') unsay();
    });
    o.addEventListener('focus', () => {
      if (o.matches(':focus-visible')) say(o.dataset.key);
    });
    o.addEventListener('blur', unsay);
  });
}

/* ── Warm lamp dust motes ── */
const MOTE_GLOW = sprite(64, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255, 232, 185, 1)');
  gr.addColorStop(0.25, 'rgba(232, 184, 109, .45)');
  gr.addColorStop(1, 'rgba(232, 184, 109, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});

const motesList = $$('canvas.motes').map((c, k) => {
  const [n, y0, y1] = (c.dataset.motes || '24 .15 .9').split(' ').map(Number);
  const r = rng(107 + k * 23);
  return {
    c,
    box: null,
    pts: Array.from({ length: n }, () => ({
      x: r(),
      y: y0 + r() * (y1 - y0),
      ax: 10 + r() * 24,
      ay: 8 + r() * 22,
      fx: 0.02 + r() * 0.05,
      fy: 0.025 + r() * 0.05,
      ph: r() * 6.28,
      cyc: 3 + r() * 4,
      off: r() * 10,
      s: 0.45 + r() * 0.65,
    })),
  };
});

function drawMotes(o, t) {
  if (!o.box) return;
  const { g, w, h } = o.box;
  const n = Math.floor(o.pts.length * (w < 700 ? 0.6 : 1));
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const p = o.pts[i];
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(((t + p.off) / p.cyc) * 6.283));
    const x = p.x * w + p.ax * Math.sin(t * p.fx * 6.283 + p.ph);
    const y = p.y * h + p.ay * Math.cos(t * p.fy * 6.283 + p.ph * 1.3);
    const sz = 20 * p.s * (0.65 + 0.35 * pulse);
    g.globalAlpha = 0.14 + 0.45 * pulse;
    g.drawImage(MOTE_GLOW, x - sz / 2, y - sz / 2, sz, sz);
  }
  g.globalAlpha = 1;
}

/* ── Rainy evening streaks on the café window ── */
const rainCanvases = $$('canvas.cafe-rain').map((c, k) => {
  const r = rng(311 + k * 19);
  return {
    c,
    box: null,
    drops: Array.from({ length: 42 }, () => ({
      x: 0.35 + r() * 0.63,
      y: r(),
      len: 14 + r() * 28,
      spd: 0.22 + r() * 0.28,
      a: 0.08 + r() * 0.16,
    })),
  };
});

function drawRain(o, t) {
  if (!o.box) return;
  const { g, w, h } = o.box;
  g.clearRect(0, 0, w, h);
  g.lineWidth = 1;
  g.lineCap = 'round';
  for (const d of o.drops) {
    const y = ((d.y + t * d.spd) % 1.15) * h - 30;
    const x = d.x * w - (y / h) * 18;
    g.strokeStyle = `rgba(244, 214, 174, ${d.a.toFixed(2)})`;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 2.5, y + d.len);
    g.stroke();
  }
}

/* ── Drifting jazz note along the index bar ── */
const hero = $('.hero');
let heroOn = true;
if (hero) {
  new IntersectionObserver(([e]) => {
    heroOn = e.isIntersecting;
  }).observe(hero);
}

const jazzNote = $('.jazz-note');
const indexNav = $('.index');
async function noteLoop() {
  if (!jazzNote || !indexNav) return;
  await wait(2400);
  let x = indexNav.clientWidth * 0.18;
  let dir = 1;
  jazzNote.style.translate = `${x}px 0`;
  jazzNote.classList.add('out');
  for (;;) {
    await wait(2200 + Math.random() * 3600);
    if (!heroOn || document.hidden) continue;
    const W = indexNav.clientWidth;
    if (W < 80) continue;
    if (Math.random() < 0.22) dir = -dir;
    let x1 = x + dir * (36 + Math.random() * 72);
    if (x1 < 12 || x1 > W - 28) {
      dir = -dir;
      x1 = x + dir * 48;
    }
    const ms = 1100 + Math.random() * 450;
    jazzNote.style.translate = `${x1}px 0`;
    jazzNote.animate([{ translate: `${x}px 0` }, { translate: `${x1}px 0` }], {
      duration: ms,
      easing: 'cubic-bezier(.35, 0, .25, 1)',
    });
    await jazzNote.animate(
      [
        { transform: 'translateY(0) rotate(-4deg)' },
        { transform: 'translateY(-10px) rotate(6deg)' },
        { transform: 'translateY(0) rotate(-4deg)' },
      ],
      { duration: ms, easing: 'ease-in-out' }
    ).finished;
    x = x1;
  }
}

/* ── Scroll-driven Room Atmosphere Interpolation ── */
const sky = $('.sky');
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
let skyKeys = [];
let lastSky = '';
function cacheSky() {
  if (!sky) return;
  const vh = innerHeight;
  skyKeys = $$('[data-sky]')
    .flatMap(sec => {
      const [a, b] = sec.dataset.sky.split(' ').map(hex);
      const v = [...a, ...b, ...sec.dataset.glow.split(' ').map(Number)];
      const top = docTop(sec);
      const h = sec.offsetHeight;
      const m = Math.min(h / 2, vh * 0.45);
      const [i, o] = (sec.dataset.skyAt || '').split(' ').map(parseFloat);
      return [
        { y: top + (isNaN(i) ? m : i * vh), v },
        { y: top + h - (isNaN(o) ? m : o * vh), v },
      ];
    })
    .sort((p, q) => p.y - q.y);
}
function updateSky() {
  if (!sky || !skyKeys.length) return;
  const y = scrollY + innerHeight / 2;
  const i = skyKeys.findIndex(k => k.y > y);
  let v;
  if (i === 0) v = skyKeys[0].v;
  else if (i < 0) v = skyKeys[skyKeys.length - 1].v;
  else {
    const A = skyKeys[i - 1];
    const B = skyKeys[i];
    const t = smooth(0, 1, (y - A.y) / Math.max(1, B.y - A.y));
    v = A.v.map((n, k) => n + (B.v[k] - n) * t);
  }
  const css =
    `radial-gradient(${v[12].toFixed(1)}% ${v[13].toFixed(1)}% at ${v[10].toFixed(1)}% ${v[11].toFixed(1)}%, rgba(${v[6] | 0},${v[7] | 0},${v[8] | 0},${v[9].toFixed(3)}), transparent), ` +
    `linear-gradient(rgb(${v[0] | 0},${v[1] | 0},${v[2] | 0}), rgb(${v[3] | 0},${v[4] | 0},${v[5] | 0}))`;
  if (css !== lastSky) sky.style.background = lastSky = css;
}

/* ── Reveal & Drift ── */
const reveals = $$('[data-reveal]').map(el => ({ el, y: 0, k: -1 }));
function cacheReveal() {
  for (const r of reveals) r.y = docTop(r.el);
}
function updateReveal() {
  if (reduce) {
    for (const r of reveals) {
      r.el.style.opacity = '1';
      r.el.style.translate = '';
    }
    return;
  }
  const vh = innerHeight;
  for (const r of reveals) {
    const k = smooth(vh * 1.02, vh * 0.65, r.y - scrollY);
    if (Math.abs(k - r.k) < 0.002) continue;
    r.k = k;
    r.el.style.opacity = k.toFixed(3);
    r.el.style.translate = k > 0.999 ? '' : `0 ${((1 - k) * 44).toFixed(1)}px`;
  }
}

const drifts = $$('[data-drift]').map(el => {
  const [kind, amt] = el.dataset.drift.split(' ');
  return { el, kind, amt: +amt, y: 0 };
});
function cacheDrift() {
  for (const d of drifts) d.y = docTop(d.el) + d.el.offsetHeight / 2;
}
function updateDrift() {
  if (reduce) return;
  const vh = innerHeight;
  const mid = scrollY + vh / 2;
  const k = innerWidth <= 700 ? 0.55 : 1;
  for (const d of drifts) {
    const p = (d.y - mid) / vh;
    if (p < -1.7 || p > 1.7) continue;
    const q = Math.max(-1.2, Math.min(1.2, p));
    d.el.style.transform =
      d.kind === 'x'
        ? `translate3d(${(q * d.amt * k).toFixed(2)}vw,0,0)`
        : `translate3d(0,${(q * d.amt * k).toFixed(2)}vh,0)`;
  }
}

/* ── Warm Acoustic Equalizer Transition Band ── */
const eqBand = $('.band[data-band="eq"] canvas');
let eqState = null;
function sizeEqBand() {
  if (!eqBand) return;
  const box = fit(eqBand, 2);
  const step = 18;
  const bars = Math.max(12, Math.floor(box.w / step));
  const r = rng(701);
  eqState = {
    ...box,
    step,
    bars,
    ph: Float32Array.from({ length: bars }, () => r() * 6.28),
    sp: Float32Array.from({ length: bars }, () => 0.8 + r() * 1.4),
  };
}
function drawEqBand(t) {
  if (!eqState) return;
  const { g, w, h, step, bars, ph, sp } = eqState;
  g.clearRect(0, 0, w, h);
  const midY = h / 2;
  const offset = (w - bars * step) / 2;
  for (let i = 0; i < bars; i++) {
    const env = Math.sin((i / Math.max(1, bars - 1)) * Math.PI);
    const wave = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * sp[i] + ph[i]));
    const bh = Math.max(6, wave * env * h * 0.58);
    const x = offset + i * step + step * 0.3;
    const bw = Math.max(3, step * 0.36);
    const grad = g.createLinearGradient(0, midY - bh / 2, 0, midY + bh / 2);
    grad.addColorStop(0, 'rgba(232, 184, 109, .08)');
    grad.addColorStop(0.5, 'rgba(244, 162, 97, .42)');
    grad.addColorStop(1, 'rgba(232, 184, 109, .08)');
    g.fillStyle = grad;
    g.fillRect(x, midY - bh / 2, bw, bh);
  }
}

/* ── Stage Spotlight Bokeh Canvas ── */
const bokehCanvas = $('canvas.bokeh-sky');
let bokehState = null;
function sizeBokeh() {
  if (!bokehCanvas) return;
  const box = fit(bokehCanvas, 2);
  const r = rng(509);
  const cols = ['232, 184, 109', '244, 162, 97', '216, 195, 165'];
  bokehState = {
    ...box,
    orbs: Array.from({ length: 24 }, () => ({
      x: r() * box.w,
      y: r() * box.h,
      rad: 18 + r() * 48,
      col: cols[(r() * cols.length) | 0],
      ph: r() * 6.28,
      sp: 0.25 + r() * 0.45,
    })),
  };
}
function drawBokeh(t) {
  if (!bokehState) return;
  const { g, w, h, orbs } = bokehState;
  g.clearRect(0, 0, w, h);
  for (const o of orbs) {
    const a = 0.025 + 0.045 * (0.5 + 0.5 * Math.sin(t * o.sp + o.ph));
    const dx = Math.sin(t * 0.18 + o.ph) * 10;
    const dy = Math.cos(t * 0.15 + o.ph) * 8;
    const gr = g.createRadialGradient(o.x + dx, o.y + dy, 0, o.x + dx, o.y + dy, o.rad);
    gr.addColorStop(0, `rgba(${o.col}, ${a.toFixed(3)})`);
    gr.addColorStop(1, `rgba(${o.col}, 0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(o.x + dx, o.y + dy, o.rad, 0, Math.PI * 2);
    g.fill();
  }
}

/* ── Layout & Loop Wiring ── */
function sizeAll() {
  motesList.forEach(o => {
    o.box = fit(o.c, 2);
  });
  rainCanvases.forEach(o => {
    o.box = fit(o.c, 2);
  });
  sizeEqBand();
  sizeBokeh();
  cacheSky();
  cacheReveal();
  cacheDrift();
  updateSky();
  updateReveal();
  updateDrift();
  if (reduce) {
    motesList.forEach(o => drawMotes(o, 0));
    drawEqBand(0);
    drawBokeh(0);
  }
}

sizeAll();
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(sizeAll, 140);
});

let scrollRaf = 0;
addEventListener(
  'scroll',
  () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      updateSky();
      updateReveal();
      updateDrift();
    });
  },
  { passive: true }
);

if (!reduce) {
  if (motesList.length) {
    whileVisible(
      motesList.map(o => o.c),
      t => motesList.forEach(o => drawMotes(o, t))
    );
  }
  if (rainCanvases.length) {
    whileVisible(
      rainCanvases.map(o => o.c),
      t => rainCanvases.forEach(o => drawRain(o, t))
    );
  }
  if (eqBand) {
    whileVisible(eqBand, t => drawEqBand(t));
  }
  if (bokehCanvas) {
    whileVisible(bokehCanvas, t => drawBokeh(t));
  }
  if (jazzNote && indexNav) noteLoop();
}

/* ── Embedded Glimmer WebGL launcher ── */
const GLIMMER_URL = 'https://modrilexx.github.io/Glimmer/';
$$('.stage').forEach(stage => {
  const frame = $('.game-frame', stage);
  const launch = $('[data-launch-glimmer]', stage);
  const tools = $('.frame-tools', stage);
  const fsBtn = $('[data-fullscreen]', stage);
  const closeBtn = $('[data-close]', stage);
  if (!frame || !launch) return;

  launch.addEventListener('click', () => {
    if ($('iframe', frame)) return;
    const iframe = document.createElement('iframe');
    iframe.src = GLIMMER_URL;
    iframe.title = 'Glimmer — HTML and WebGL game';
    iframe.allow = 'fullscreen';
    iframe.setAttribute('allowfullscreen', '');
    frame.append(iframe);
    frame.classList.add('playing');
    if (tools) tools.hidden = false;
    iframe.addEventListener('load', () => iframe.focus(), { once: true });
  });

  fsBtn?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else frame.requestFullscreen?.();
  });

  closeBtn?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    $('iframe', frame)?.remove();
    frame.classList.remove('playing');
    if (tools) tools.hidden = true;
    launch.focus();
  });
});
