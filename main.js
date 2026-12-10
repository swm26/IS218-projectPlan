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

const hash = (a, b) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
};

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
  for (const key of ['github', 'linkedin']) {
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

/* ── Low-poly mountains & pine forests ── */
const PAL = {
  mtn: { lit: '#3b3c5a', shade: '#2c2d45' },
  far: { lit: '#2b3c38', shade: '#22312e', ground: '#22312e' },
  near: { lit: '#1c2a24', shade: '#16211c', ground: '#141d19' },
  floor: { lit: '#1a2721', shade: '#17221d', ground: '#141d19' },
};
const poly = (pts, fill) =>
  `<polygon points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}"/>`;

function plant(svg) {
  const H = 300;
  const P = PAL[svg.dataset.tone];
  if (!P) return;
  const r = rng(+svg.dataset.seed || 7);
  const box = svg.getBoundingClientRect();
  const W = P.ground && box.height ? Math.max(1000, Math.round((H * box.width) / box.height)) : 1000;
  const n = Math.max(4, Math.round(((+svg.dataset.trees || 12) * W) / 1000));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  let out = '';
  if (!P.ground) {
    for (let i = 0; i < n; i++) {
      const x = ((i + r() * 0.7) * W) / Math.max(1, n - 1) - 50;
      const h = H * (0.42 + r() * 0.5);
      const w = h * (0.8 + r() * 0.5);
      const top = [x, H - h];
      const foot = [x + w * (r() * 0.3 - 0.1), H];
      out += poly([[x - w, H], top, foot], P.lit) + poly([top, [x + w, H], foot], P.shade);
    }
  } else {
    const trees = Array.from({ length: n }, () => ({ x: r() * (W + 80) - 40, h: H * (0.42 + r() * 0.5) }));
    const rs = rng((+svg.dataset.seed || 7) + 500);
    for (const { x, h } of trees) {
      const base = H - 14;
      const w = h * 0.5;
      out += `<g class="tree" style="--sw:${(3.6 + rs() * 3).toFixed(2)}s;--sd:${(-rs() * 7).toFixed(2)}s;--gx:${clamp01(x / W).toFixed(3)}">`;
      for (let t = 0; t < 3; t++) {
        const top = base - h + t * h * 0.24;
        const bot = top + h * 0.42;
        const hw = w * (0.28 + t * 0.12);
        const mid = [x, bot - h * 0.05];
        out += poly([[x, top], [x - hw, bot], mid], P.lit) + poly([[x, top], mid, [x + hw, bot]], P.shade);
      }
      out += '</g>';
    }
    const g = [[0, H]];
    for (let x = 0; x < W + 125; x += 125) g.push([Math.min(x, W), H - 18 - r() * 22]);
    out += poly([...g, [W, H]], P.ground);
  }
  svg.innerHTML = out;
}

const forests = $$('svg.forest');
forests.forEach(plant);

/* ── Fireflies & gusts ── */
const hero = $('.hero');
const forestSec = $('.world-forest');
const GLOW = sprite(64, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(246,252,196,1)');
  gr.addColorStop(0.2, 'rgba(228,237,162,.5)');
  gr.addColorStop(1, 'rgba(228,237,162,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});

const swarms = $$('canvas.flies').map((c, k) => {
  const [n, y0, y1] = c.dataset.flies.split(' ').map(Number);
  const r = rng(61 + k * 17);
  return {
    c,
    box: null,
    leaves: [],
    flies: Array.from({ length: n }, () => ({
      x: r(),
      y: y0 + r() * (y1 - y0),
      ax: 16 + r() * 40,
      ay: 8 + r() * 24,
      fx: 0.03 + r() * 0.07,
      fy: 0.04 + r() * 0.09,
      ph: r() * 6.3,
      cyc: 2.2 + r() * 3.8,
      off: r() * 9,
      s: 0.65 + r() * 0.7,
    })),
  };
});

let gustAt = -99;
const gustPush = (t, x) => {
  const u = (t - gustAt - x * 1.3) / 3.4;
  return u > 0 && u < 1 ? 70 * Math.sin(Math.PI * Math.sqrt(u)) ** 2 : 0;
};

function drawSwarm(o, t) {
  if (!o.box) return;
  const { g, w, h } = o.box;
  const n = Math.floor(o.flies.length * (w < 700 ? 0.6 : 1));
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const f = o.flies[i];
    const q = ((t + f.off) % f.cyc) / f.cyc;
    const glow = q < 0.34 ? Math.sin((q / 0.34) * Math.PI) : 0;
    const push = gustPush(t, f.x);
    const x = f.x * w + f.ax * Math.sin(t * f.fx * 6.283 + f.ph) + push * f.s;
    const y = f.y * h + f.ay * Math.sin(t * f.fy * 6.283 + f.ph * 1.7) - push * 0.15;
    const sz = 30 * f.s * (0.55 + 0.45 * glow);
    g.globalAlpha = 0.1 + 0.85 * glow;
    g.drawImage(GLOW, x - sz / 2, y - sz / 2, sz, sz);
  }
  g.fillStyle = '#5b6d42';
  o.leaves = o.leaves.filter(l => {
    const a = t - l.t0;
    if (a < 0) return true;
    const x = l.x + l.vx * a;
    const y = l.y * h + l.vy * a + 14 * Math.sin(a * 5 + l.ph);
    if (x > w + 30) return false;
    g.globalAlpha = 0.8;
    g.save();
    g.translate(x, y);
    g.rotate(l.ph + a * l.spin);
    g.beginPath();
    g.moveTo(-5, 0);
    g.lineTo(0, -2);
    g.lineTo(5, 0);
    g.lineTo(0, 2);
    g.fill();
    g.restore();
    return true;
  });
  g.globalAlpha = 1;
}

function gust() {
  gustAt = performance.now() / 1000;
  for (const el of [hero, forestSec]) {
    if (!el) continue;
    el.classList.remove('gust');
    void el.offsetWidth;
    el.classList.add('gust');
  }
  for (const o of swarms) {
    for (let i = 0; i < 8; i++) {
      const r = Math.random;
      o.leaves.push({
        t0: gustAt + r() * 1.2,
        x: -20 - r() * 60,
        y: 0.25 + r() * 0.6,
        vx: 280 + r() * 300,
        vy: -18 + r() * 36,
        ph: r() * 6,
        spin: 3 + r() * 6,
      });
    }
  }
  setTimeout(gust, 12000 + Math.random() * 14000);
}

/* ── Fox & Cricket in Hero ── */
let heroOn = true;
if (hero) {
  new IntersectionObserver(([e]) => {
    heroOn = e.isIntersecting;
  }).observe(hero);
}

const fox = $('.fox');
const trailGround = $('#trail-ground');
const trail = [
  [0, 60],
  [12, 46],
  [24, 51],
  [39, 33],
  [52, 43],
  [63, 37],
  [78, 54],
  [90, 42],
  [100, 48],
];
if (trailGround) {
  trailGround.setAttribute('d', 'M' + trail.map(([x, y]) => x + ',' + y).join('L') + 'V100H0Z');
}
function trailHeight(x) {
  const i = trail.findIndex(point => point[0] >= x);
  if (i <= 0) return i === 0 ? trail[0][1] : trail[trail.length - 1][1];
  const [x0, y0] = trail[i - 1];
  const [x1, y1] = trail[i];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}
async function foxTrip() {
  if (!fox || !hero) return;
  const dir = Math.random() < 0.5 ? 1 : -1;
  const from = dir > 0 ? -8 : 108;
  const to = 100 - from;
  const stop = 20 + Math.random() * 60;
  const speed = Math.max(8, 8000 / Math.max(320, hero.clientWidth));
  const go = (a, b, v, ease) => {
    const corners = trail.map(([x]) => x).filter(x => x > Math.min(a, b) && x < Math.max(a, b));
    if (a > b) corners.reverse();
    const frames = [a, ...corners, b].map(x => ({
      left: x + '%',
      bottom: 100 - trailHeight(x) + '%',
      offset: (x - a) / (b - a),
    }));
    return fox.animate(frames, { duration: (Math.abs(b - a) / v) * 1000, easing: ease, fill: 'forwards' });
  };
  fox.style.scale = dir > 0 ? '' : '-1 1';
  fox.classList.add('out', 'run');
  const trot = go(from, stop, speed, 'cubic-bezier(.3,.2,.6,1)');
  await trot.finished;
  fox.classList.replace('run', 'look');
  await wait(1100 + Math.random() * 1400);
  fox.classList.replace('look', 'dash');
  const bolt = go(stop, to, speed * 3.6, 'cubic-bezier(.6,0,.9,.5)');
  await bolt.finished;
  fox.classList.remove('out', 'dash');
  trot.cancel();
  bolt.cancel();
}
async function foxLoop() {
  await wait(4500);
  for (;;) {
    while (!heroOn || document.hidden) await wait(2500);
    await foxTrip();
    await wait(20000 + Math.random() * 22000);
  }
}

const cricket = $('.cricket');
const indexNav = $('.index');
async function cricketLoop() {
  if (!cricket || !indexNav) return;
  await wait(3200);
  let x = indexNav.clientWidth * (0.15 + Math.random() * 0.3);
  let dir = 1;
  cricket.style.translate = `${x}px 0`;
  cricket.classList.add('out');
  for (;;) {
    await wait(1400 + Math.random() * 4200);
    if (!heroOn || document.hidden) continue;
    const W = indexNav.clientWidth;
    if (W < 60) continue;
    const step = () => x + dir * (26 + Math.random() * 64);
    if (Math.random() < 0.18) dir = -dir;
    let x1 = step();
    if (x1 < 8 || x1 > W - 26) {
      dir = -dir;
      x1 = step();
    }
    const up = 12 + Math.random() * 16;
    const ms = 380 + Math.random() * 120;
    cricket.style.scale = dir > 0 ? '' : '-1 1';
    cricket.style.translate = `${x1}px 0`;
    cricket.animate([{ translate: `${x}px 0` }, { translate: `${x1}px 0` }], { duration: ms });
    await cricket.animate(
      [
        { transform: 'none', easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translateY(${-up}px)`, easing: 'cubic-bezier(.6,0,.8,.3)' },
        { transform: 'none' },
      ],
      { duration: ms }
    ).finished;
    x = x1;
  }
}

/* ── Scroll-driven Sky Interpolation ── */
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

/* ── Ridge approach parallax ── */
const ridge = $('.ridge-approach');
function updateRidge() {
  if (!ridge || reduce) return;
  const r = ridge.getBoundingClientRect();
  const p = clamp01((innerHeight - r.top) / (innerHeight + r.height));
  ridge.style.setProperty('--approach', p.toFixed(3));
}

/* ── Digits transition band between forest and amber terminal world ── */
const digitBand = $('.band[data-band="digits"] canvas');
let bandState = null;
function sizeDigitBand() {
  if (!digitBand) return;
  const box = fit(digitBand, 2);
  const cell = 20;
  const cols = Math.ceil(box.w / cell);
  const rows = Math.ceil(box.h / cell);
  const r = rng(913);
  bandState = {
    ...box,
    cell,
    cols,
    rows,
    thr: Float32Array.from({ length: cols * rows }, r),
    val: Uint8Array.from({ length: cols * rows }, () => (r() * 10) | 0),
  };
}
function drawDigitBand(t) {
  if (!bandState) return;
  const { g, w, h, cell, cols, rows, thr, val } = bandState;
  g.clearRect(0, 0, w, h);
  g.font = '600 13px "JetBrains Mono", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let y = 0; y < rows; y++) {
    const v = y / Math.max(1, rows - 1);
    const bell = Math.sin(v * Math.PI);
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const flicker = hash((x * 13 + ((t * 2) | 0)) | 0, y * 29);
      if (thr[idx] > bell * 0.72) continue;
      const bright = flicker > 0.92;
      g.fillStyle = bright ? 'rgba(255, 224, 150, .85)' : flicker > 0.5 ? 'rgba(233, 169, 74, .45)' : 'rgba(170, 118, 52, .22)';
      const d = bright ? ((val[idx] + ((t * 4) | 0)) % 10) : val[idx];
      g.fillText(d, x * cell + cell / 2, y * cell + cell / 2);
    }
  }
}

/* ── Starry night canvas in Dawn/Status world ── */
const dawnCanvas = $('canvas.dawn-sky');
let dawnState = null;
function sizeDawn() {
  if (!dawnCanvas) return;
  const box = fit(dawnCanvas, 2);
  const r = rng(404);
  dawnState = {
    ...box,
    stars: Array.from({ length: 75 }, () => ({
      x: r() * box.w,
      y: r() * box.h * 0.85,
      s: 0.7 + r() * 1.6,
      ph: r() * 6.28,
      sp: 0.6 + r() * 1.4,
    })),
  };
}
function drawDawn(t) {
  if (!dawnState) return;
  const { g, w, h, stars } = dawnState;
  g.clearRect(0, 0, w, h);
  for (const st of stars) {
    const a = 0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph));
    g.fillStyle = `rgba(241, 236, 224, ${a.toFixed(2)})`;
    g.fillRect(st.x, st.y, st.s, st.s);
  }
}

/* ── Layout & Loop Wiring ── */
function sizeAll() {
  forests.forEach(plant);
  swarms.forEach(o => {
    o.box = fit(o.c, 2);
  });
  sizeDigitBand();
  sizeDawn();
  cacheSky();
  cacheReveal();
  cacheDrift();
  updateSky();
  updateReveal();
  updateDrift();
  updateRidge();
  if (reduce) {
    drawDigitBand(0);
    drawDawn(0);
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
      updateRidge();
    });
  },
  { passive: true }
);

if (!reduce) {
  if (swarms.length) {
    whileVisible(
      swarms.map(o => o.c),
      t => swarms.forEach(o => drawSwarm(o, t))
    );
    setTimeout(gust, 5500);
  }
  if (digitBand) {
    whileVisible(digitBand, t => drawDigitBand(t));
  }
  if (dawnCanvas) {
    whileVisible(dawnCanvas, t => drawDawn(t));
  }
  if (fox) foxLoop();
  if (cricket && indexNav) cricketLoop();
}
