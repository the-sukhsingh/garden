// Garden Letters — a word left in the grass for a friend.
// Two ways to write: cut grass (blades inside the strokes are mown short and pale)
// or flowers planted inside the strokes. Dragging on the lawn draws by hand.
// The link carries the word (base64url JSON, compatible with garden.koshish.dev links).
// ?still stops the wind, ?t=12.5 freezes a moment, ?say=Hello&s=flowers&c=Pink is a plain link.

const MARGIN = 0.09;
const ASPECT = 1152 / 864; // 4:3 lawn
const SEGS = 6;
const MAX_FLOWERS = 4500;
const MAX_POINTS = 1400;
const HAND = 0.019;
const SWATHE = 0.05;
const FONT_STACKS = {
  script: '"Pacifico", "Snell Roundhand", "Brush Script MT", cursive',
  serif: '"EB Garamond", Georgia, serif',
  sans: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
};
const FONT_KEYS = ['script', 'serif', 'sans', 'mono'];
const FLOWER_SIZE = [0.8, 1, 1.3], CUT_W = [0.75, 1, 1.35];
// User settings: a font each for flowers and cut grass, weight, flower size, cut width.
let S = { flowerFont: 'script', cutFont: 'script', weight: 400, flowerSize: 1, cutWidth: 1 };
try {
  const saved = JSON.parse(localStorage.getItem('garden-settings-v1') || 'null');
  if (saved) {
    if (FONT_KEYS.includes(saved.flowerFont)) S.flowerFont = saved.flowerFont;
    if (FONT_KEYS.includes(saved.cutFont)) S.cutFont = saved.cutFont;
    if ([400, 600, 700].includes(saved.weight)) S.weight = saved.weight;
    if ([0, 1, 2].includes(saved.flowerSize)) S.flowerSize = saved.flowerSize;
    if ([0, 1, 2].includes(saved.cutWidth)) S.cutWidth = saved.cutWidth;
  }
} catch {}
function saveSettings() { try { localStorage.setItem('garden-settings-v1', JSON.stringify(S)); } catch {} }
const flowerMult = () => FLOWER_SIZE[S.flowerSize] || 1;
const cutMult = () => CUT_W[S.cutWidth] || 1;
const handSize = () => HAND * flowerMult();

const COLOURS = [
  { name: 'White', rgb: [1.0, 1.0, 0.98] },
  { name: 'Pink', rgb: [1.0, 0.62, 0.76] },
  { name: 'Yellow', rgb: [0.94, 0.78, 0.28] },
  { name: 'Lilac', rgb: [0.79, 0.69, 1.0] },
  { name: 'Mixed', rgb: null },
];

// Punjab (India) outline, simplified from district boundaries (udit-001/india-maps-data, CC-BY-SA).
// Points are normalized to the unit box, y growing downward from the north; aspect is width/height
// in a cos(latitude)-corrected projection. The same outline drives the panel map and the lawn stamp.
const PUNJAB = {
  aspect: 0.8828,
  pts: [[0.5627,0.1407],[0.664,0.1888],[0.7521,0.4055],[0.7987,0.4005],[0.8158,0.3622],[0.837,0.4149],[0.9031,0.4339],[0.8976,0.5093],[0.9735,0.578],[0.9239,0.5955],[0.9961,0.6402],[1.0,0.7132],[0.9356,0.7022],[0.9381,0.7271],[0.8763,0.757],[0.9078,0.7837],[0.8719,0.8202],[0.831,0.781],[0.7985,0.8137],[0.7612,0.793],[0.7762,0.8158],[0.7495,0.8706],[0.7732,0.8946],[0.7092,0.931],[0.6508,0.9302],[0.6211,0.9056],[0.5559,0.9335],[0.5171,0.9105],[0.4432,1.0],[0.4214,0.958],[0.4452,0.9298],[0.4287,0.8981],[0.4157,0.9213],[0.3992,0.9107],[0.3986,0.8752],[0.3654,0.8904],[0.3046,0.8484],[0.2532,0.8775],[0.0049,0.8545],[0.0312,0.8053],[0.0,0.7246],[0.0307,0.6963],[0.0179,0.6806],[0.0629,0.6696],[0.2251,0.4905],[0.2707,0.4846],[0.2647,0.4657],[0.2201,0.4801],[0.2061,0.4645],[0.2198,0.386],[0.2533,0.3654],[0.1989,0.2662],[0.238,0.2092],[0.3416,0.1497],[0.4519,0.1376],[0.4697,0.1019],[0.4903,0.1103],[0.4779,0.0554],[0.5262,0.0555],[0.5412,0.0781],[0.6397,0.0],[0.6711,0.0393],[0.5683,0.0923],[0.5864,0.1186]],
  amritsar: [0.3244, 0.2953],
  ludhiana: [0.6465, 0.5422],
};
const clamp01 = (v, a, b) => Math.max(a, Math.min(b, v));

const q = new URLSearchParams(location.search);
const frozen = q.has('t') ? parseFloat(q.get('t')) : null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const calmWind = q.has('still') || reducedMotion || frozen !== null;
const nowSec = () => (frozen !== null ? frozen : performance.now() / 1000);
const realNow = () => performance.now() / 1000;

// ---------- state ----------
let text = '';
let style = 'cut'; // 'cut' | 'flowers'
let colour = 0;
let written = []; // flowers spelling the typed word
const strokes = []; // hand drawing: {k:'f'|'c', c, pts:[[x,y]], fl:[flowers], t0, dur}
let seqCounter = 0; // addition order for strokes (map stamps are ordinary strokes)
let lay = null;
let cutStart = -1e3, cutTook = 0.001;
let revealEndReal = Infinity;
let flowersDirty = true, cutDirty = true;
let wantSave = false;
let stir = 0;
let isGift = false;

const canvas = document.getElementById('c');
const editEl = document.getElementById('edit');
const giftBox = document.getElementById('gift');
const say = document.getElementById('say');
const stageEl = document.getElementById('stage');
const wrapEl = document.getElementById('canvasWrap');
const ghostEl = document.getElementById('ghost');
let punjabPathD = '';
const punjabBtn = document.getElementById('punjabMapBtn');
const punjabCard = document.getElementById('punjabCard');
const stampHintEl = document.getElementById('stampHint');
let stampArmed = false;
let armMode = null; // {type:'map'} | null

// ---------- flowers ----------
function tintOf(c) {
  const rgb = COLOURS[c]?.rgb;
  return rgb || COLOURS[Math.floor(Math.random() * (COLOURS.length - 1))].rgb;
}
function makeFlower(x, y, born, size, c) {
  const t = tintOf(c);
  return [x, y, Math.random(), Math.random(), Math.random(), Math.random(), born, size, t[0], t[1], t[2]];
}

// ---------- the word, set big on a hidden canvas ----------
const MW = 1400, MH = Math.round(MW / ASPECT);
const mask = document.createElement('canvas'); mask.width = MW; mask.height = MH;
const mx = mask.getContext('2d', { willReadFrequently: true });
const font = px => `${S.weight} ${px}px ${FONT_STACKS[style === 'cut' ? S.cutFont : S.flowerFont]}`;

function layout(t) {
  t = t.trim().replace(/\s+/g, ' ');
  if (!t) return null;
  const words = t.split(' ');
  mx.font = font(100); mx.textAlign = 'center'; mx.textBaseline = 'middle';
  const wide = s => {
    const m = mx.measureText(s);
    return Math.max(m.width, (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || 0) * 1.04;
  };
  let best = null;
  const tryLines = lines => {
    const w = Math.max(...lines.map(wide));
    const px = Math.min(100 * MW * 0.8 / w, MH * 0.84 / (lines.length * 1.5), MH * 0.46);
    if (!best || px > best.px) best = { lines, px, widths: lines.map(l => wide(l) * px / 100) };
  };
  tryLines([t]);
  for (let i = 1; i < words.length; i++) {
    tryLines([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    for (let j = i + 1; j < words.length && words.length <= 10; j++)
      tryLines([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]);
  }
  best.lh = best.px * 1.5;
  best.top = MH / 2 - (best.lines.length - 1) * best.lh / 2 - best.px * 0.04;
  best.took = Math.min(2.6, 0.7 + t.length * 0.17);
  return best;
}

function plantWord(start) {
  const { lines, px, lh, top, took } = lay;
  const rad = Math.min(0.021, Math.max(0.011, px / MH * 0.055)) * flowerMult();
  const gap = rad * MH * 0.78;
  mx.clearRect(0, 0, MW, MH);
  mx.font = font(px); mx.textAlign = 'center'; mx.textBaseline = 'middle';
  mx.fillStyle = mx.strokeStyle = '#000'; mx.lineJoin = 'round';
  mx.lineWidth = Math.max(0, rad * MH * 1.1 - px * 0.09);
  lines.forEach((l, i) => {
    mx.fillText(l, MW / 2, top + i * lh);
    if (mx.lineWidth > 0.5) mx.strokeText(l, MW / 2, top + i * lh);
  });
  const a = mx.getImageData(0, 0, MW, MH).data;
  const spots = [];
  for (let y = 0; y < MH; y += 3)
    for (let x = 0; x < MW; x += 3)
      if (a[(y * MW + x) * 4 + 3] > 140) spots.push(x, y);
  const n = spots.length / 2;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const s = order[i]; order[i] = order[j]; order[j] = s; }
  const cols = Math.ceil(MW / gap), grid = new Map();
  for (let k = 0; k < n && written.length < MAX_FLOWERS - 1000; k++) {
    const x = spots[order[k] * 2], y = spots[order[k] * 2 + 1];
    const gx = Math.floor(x / gap), gy = Math.floor(y / gap);
    let free = true;
    for (let dy = -1; dy <= 1 && free; dy++) for (let dx = -1; dx <= 1 && free; dx++) {
      const cell = grid.get((gy + dy) * cols + gx + dx);
      if (cell) for (const p of cell) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < gap * gap) { free = false; break; }
    }
    if (!free) continue;
    const key = gy * cols + gx;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([x, y]);
    const line = Math.min(lines.length - 1, Math.max(0, Math.round((y - top) / lh)));
    const along = (line + (x - (MW - lay.widths[line]) / 2) / lay.widths[line]) / lines.length;
    const born = frozen !== null ? -10 : start + Math.min(1, Math.max(0, along)) * took + Math.random() * 0.12;
    written.push(makeFlower(x / MH, y / MH, born, rad, colour));
  }
}

// ---------- the cut canvas: green = how much cut, red = when its turn comes ----------
const CW = 1024, CH = Math.round(CW / ASPECT);
const cutCanvas = document.createElement('canvas'); cutCanvas.width = CW; cutCanvas.height = CH;
const cx2d = cutCanvas.getContext('2d');
const when = ord => `rgb(${Math.round((0.02 + 0.98 * Math.min(1, Math.max(0, ord))) * 255)},255,0)`;
const NOW = 'rgb(0,255,0)';
function swathe(a, b, paint) {
  cx2d.strokeStyle = cx2d.fillStyle = paint;
  cx2d.lineWidth = SWATHE * cutMult() * CH; cx2d.lineCap = cx2d.lineJoin = 'round';
  cx2d.beginPath(); cx2d.moveTo(a[0] * CH, a[1] * CH); cx2d.lineTo(b[0] * CH + 0.01, b[1] * CH); cx2d.stroke();
}
function paintCut() {
  cx2d.globalCompositeOperation = 'source-over';
  cx2d.fillStyle = '#000'; cx2d.fillRect(0, 0, CW, CH);
  cx2d.globalCompositeOperation = 'lighten';
  if (lay && style === 'cut') {
    const k = CW / MW, { lines, px, lh, top, took, widths } = lay;
    cx2d.font = font(px * k); cx2d.textAlign = 'center'; cx2d.textBaseline = 'middle';
    cx2d.lineJoin = 'round'; cx2d.lineWidth = px * k * 0.05 * cutMult();
    lines.forEach((l, i) => {
      const w = widths[i] * k, x0 = CW / 2 - w / 2;
      const g = cx2d.createLinearGradient(x0, 0, x0 + w, 0);
      g.addColorStop(0, when(i / lines.length * took / cutTook));
      g.addColorStop(1, when((i + 1) / lines.length * took / cutTook));
      cx2d.fillStyle = cx2d.strokeStyle = g;
      cx2d.fillText(l, CW / 2, (top + i * lh) * k);
      cx2d.strokeText(l, CW / 2, (top + i * lh) * k);
    });
  }
  for (const s of strokes) if (s.k === 'c')
    s.pts.forEach((p, i) => swathe(s.pts[Math.max(0, i - 1)], p, s.t0 == null ? NOW : when((s.t0 + s.dur * i / s.pts.length) / cutTook)));
  cx2d.globalCompositeOperation = 'source-over';
  cutDirty = true;
}

function compose({ gift = false, delay = 0 } = {}) {
  const start = nowSec() + delay;
  lay = layout(text);
  written = [];
  if (lay && style === 'flowers') plantWord(start);
  let at = lay ? lay.took : 0;
  for (const s of strokes) {
    if (gift) {
      s.dur = Math.min(1.4, 0.2 + s.pts.length * 0.02);
      s.t0 = at + 0.2; at = s.t0 + s.dur;
      s.fl.forEach((f, i) => { f[6] = frozen !== null ? -10 : start + s.t0 + s.dur * i / Math.max(1, s.fl.length); });
    } else s.t0 = null;
  }
  cutTook = Math.max(at, 0.001);
  cutStart = frozen !== null ? -1e9 : start;
  revealEndReal = realNow() + delay + at + 1.0;
  paintCut();
  flowersDirty = true;
}

// ---------- the link (format-compatible with garden.koshish.dev) ----------
const b36 = v => Math.max(0, Math.min(1295, Math.round((v + 0.15) / 1.3 * 1295))).toString(36).padStart(2, '0');
const un36 = s => parseInt(s, 36) / 1295 * 1.3 - 0.15;
function perpDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = clamp01(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2, 0, 1);
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
// Cut strokes are polylines: drop points a straight swathe would cover anyway (Douglas–Peucker).
function simplifyPath(pts, eps) {
  if (pts.length <= 2 || !(eps > 0)) return pts.slice();
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let dmax = 0, idx = -1;
    for (let i = a + 1; i < b; i++) { const d = perpDist(pts[i], pts[a], pts[b]); if (d > dmax) { dmax = d; idx = i; } }
    if (dmax > eps && idx > 0) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// Flower strokes are one bloom per point: thin to a minimum spacing (blooms overlap anyway).
function thinPath(pts, gap) {
  if (pts.length <= 2 || !(gap > 0)) return pts.slice();
  const out = [pts[0]]; let last = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) { out.push(p); last = p; }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function linkData(eps = 0, gap = 0) {
  const d = strokes.filter(s => s.pts.length).map(s => {
    const pts = s.k === 'c' ? simplifyPath(s.pts, eps) : thinPath(s.pts, gap);
    return [s.k === 'c' ? 1 : 0, s.c, pts.map(p => b36(p[0] / ASPECT) + b36(p[1])).join('')];
  });
  const fnDef = S.flowerFont === 'script' && S.cutFont === 'script' && S.weight === 400 && S.flowerSize === 1 && S.cutWidth === 1;
  const fn = fnDef ? null : [FONT_KEYS.indexOf(S.flowerFont), FONT_KEYS.indexOf(S.cutFont), S.weight, S.flowerSize, S.cutWidth];
  return { t: text.trim(), s: style === 'cut' ? 1 : 0, c: colour, d, ...(fn ? { fn } : {}) };
}
function b64urlBytes(bytes) {
  let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64urlBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, ch => ch.charCodeAt(0));
}
function encodeObj(obj) { return b64urlBytes(new TextEncoder().encode(JSON.stringify(obj))); }
function pack() { return encodeObj(linkData()); }
async function deflateBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflateBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
// The share link, shrunk without a server: simplify/thin strokes, deflate the JSON,
// and only tighten further if it still won't fit a friendly length (~1800 chars,
// safe for chat apps). Falls back to the plain format when that is shorter.
async function packShared() {
  let best = null;
  for (const [eps, gap] of [[0.004, 0.024], [0.008, 0.036], [0.014, 0.05], [0.022, 0.07]]) {
    const obj = linkData(eps, gap);
    let cand = encodeObj(obj);
    try {
      const enc = 'v2.' + b64urlBytes(await deflateBytes(new TextEncoder().encode(JSON.stringify(obj))));
      if (enc.length < cand.length) cand = enc;
    } catch {}
    if (!best || cand.length < best.length) best = cand;
    if (cand.length <= 1800) break;
  }
  return best;
}
function unpackData(o) {
  return {
      t: String(o.t || '').slice(0, 48), s: o.s ? 'cut' : 'flowers',
      c: Math.min(COLOURS.length - 1, Math.max(0, o.c | 0)),
      d: (Array.isArray(o.d) ? o.d : []).slice(0, 80).map(([k, c, str]) => {
        const pts = [];
        for (let i = 0; i + 4 <= String(str).length && pts.length < MAX_POINTS; i += 4)
          pts.push([un36(str.slice(i, i + 2)) * ASPECT, un36(str.slice(i + 2, i + 4))]);
        return { k: k ? 'c' : 'f', c: Math.min(COLOURS.length - 1, Math.max(0, c | 0)), pts };
      }),
      fn: (Array.isArray(o.fn) && o.fn.length === 5) ? o.fn : null,
  };
}
function unpack(m) {
  try {
    const bin = atob(m.replace(/-/g, '+').replace(/_/g, '/'));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
    return unpackData(o);
  } catch { return null; }
}
async function unpackAny(m) {
  if (m && m.startsWith('v2.')) {
    try {
      const bytes = await inflateBytes(unb64urlBytes(m.slice(3)));
      return unpackData(JSON.parse(new TextDecoder().decode(bytes)));
    } catch { return null; }
  }
  return unpack(m);
}
let giftData = null;
const giftReady = (async () => {
  if (q.has('m')) giftData = await unpackAny(q.get('m'));
  if (!giftData && q.has('say'))
    giftData = {
      t: q.get('say').slice(0, 48), s: q.get('s') === 'cut' ? 'cut' : 'flowers',
      c: Math.max(0, COLOURS.findIndex(c => c.name.toLowerCase() === (q.get('c') || '').toLowerCase())), d: [],
    };
  isGift = !!giftData;
  document.documentElement.classList.toggle('gift', isGift);
})();

// ---------- controls ----------
let typingTimer = 0, trackWordTimer = 0, lastTrackedWord = '';
say.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => { text = say.value; compose(); }, 300);
  clearTimeout(trackWordTimer);
  trackWordTimer = setTimeout(() => {
    const w = say.value.trim();
    if (w && w !== lastTrackedWord) { lastTrackedWord = w; track('write-word', { style, text: w }); }
  }, 1500);
});
say.addEventListener('keydown', e => e.stopPropagation());
addEventListener('keydown', e => {
  if (e.key === 'Escape' && stampArmed) { setStampArmed(false); return; }
  if (isGift) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && document.activeElement !== say) { e.preventDefault(); undo(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || (e.key.length !== 1 && e.key !== 'Backspace')) return;
  if (document.activeElement === say) return;
  if (document.activeElement?.tagName === 'BUTTON' && e.key === ' ') return;
  say.focus();
});

function chips(boxId, names, get, set) {
  const el = document.getElementById(boxId);
  const show = () => [...el.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === get())));
  names.forEach((name, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name;
    b.onclick = () => { set(i); show(); };
    el.appendChild(b);
  });
  show();
  return show;
}
const showColours = () => {
  document.getElementById('colourField').hidden = style !== 'flowers';
  document.getElementById('flowerSizeRow').hidden = style !== 'flowers';
  document.getElementById('cutWidthRow').hidden = style === 'flowers';
  refreshWordFont();
};
const refreshStyles = chips('styles', ['Cut grass', 'Flowers'], () => (style === 'cut' ? 0 : 1), i => { style = i ? 'flowers' : 'cut'; showColours(); compose(); });
const refreshColours = chips('colours', COLOURS.map(c => c.name), () => colour, i => { colour = i; compose(); });
[...document.getElementById('colours').children].forEach((b, i) => {
  const rgb = COLOURS[i].rgb;
  if (rgb) b.style.setProperty('--sw', `rgb(${rgb.map(v => Math.round(v * 255)).join(',')})`);
  else b.classList.add('mixed');
});

// ---------- settings ----------
const settingChanged = () => { saveSettings(); compose(); };
// One Font row: it sets the font for whichever mode is active (flowers or cut).
const refreshWordFont = chips('wordFont', ['Script', 'Serif', 'Sans', 'Mono'],
  () => FONT_KEYS.indexOf(style === 'cut' ? S.cutFont : S.flowerFont),
  i => { if (style === 'cut') S.cutFont = FONT_KEYS[i]; else S.flowerFont = FONT_KEYS[i]; settingChanged(); });
const refreshWeight = chips('weightGroup', ['Regular', 'Bold'], () => (S.weight === 400 ? 0 : 1), i => { S.weight = i ? 700 : 400; settingChanged(); });
const refreshFlowerSize = chips('flowerSizeGroup', ['Small', 'Medium', 'Large'], () => S.flowerSize, i => { S.flowerSize = i; settingChanged(); });
const refreshCutWidth = chips('cutWidthGroup', ['Small', 'Medium', 'Large'], () => S.cutWidth, i => { S.cutWidth = i; settingChanged(); });
function refreshSettingsUI() { refreshWordFont(); refreshWeight(); refreshFlowerSize(); refreshCutWidth(); }


function undo() {
  if (!strokes.length) return;
  strokes.pop();
  paintCut();
  flowersDirty = true;
}
const pendingEvents = [];
function flushEvents() {
  if (!window.umami?.track) return;
  while (pendingEvents.length) {
    const [ev, data] = pendingEvents.shift();
    try { window.umami.track(ev, data); } catch {}
  }
}
const track = (ev, data) => {
  try {
    if (window.umami?.track) { window.umami.track(ev, data); return; }
    pendingEvents.push([ev, data]);
  } catch {}
};
const umamiScript = document.querySelector('script[data-website-id]');
if (umamiScript) umamiScript.addEventListener('load', flushEvents, { once: true });
const eventMeta = (extra = {}) => ({ style, ...(text.trim() ? { text: text.trim() } : {}), ...extra });
document.getElementById('undo').onclick = undo;
document.getElementById('save').onclick = () => { wantSave = true; track('save-picture', eventMeta()); };

const linkBtn = document.getElementById('link');
const canShare = typeof navigator.share === 'function';
const LINK_LABEL = canShare ? 'Send to a friend' : 'Copy link for a friend';
linkBtn.textContent = LINK_LABEL;
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
}
linkBtn.onclick = async () => {
  const label = t => { linkBtn.textContent = t; setTimeout(() => { linkBtn.textContent = LINK_LABEL; }, 1800); };
  text = say.value;
  if (!text.trim() && !strokes.length) return label('Write something first');
  const u = new URL(location.href); u.search = ''; u.hash = '';
  const url = `${u.href}?m=${await packShared()}`;
  if (canShare) {
    try { await navigator.share({ title: 'A letter in the grass', url }); track('share-link', eventMeta({ method: 'share' })); return; }
    catch (e) { if (e?.name === 'AbortError') return; }
  }
  const copied = await copyText(url);
  if (copied) track('share-link', eventMeta({ method: 'copy' }));
  label(copied ? 'Copied. Send it to them' : 'Could not copy');
};

document.getElementById('again').onclick = () => { track('watch-again'); giftBox.classList.remove('done'); compose({ gift: true, delay: 0.5 }); };
document.getElementById('reply').onclick = () => {
  track('write-back');
  setStampArmed(false);
  isGift = false; giftData = null; text = ''; say.value = ''; strokes.length = 0;
  style = 'cut'; document.documentElement.classList.remove('gift');
  giftBox.hidden = true; giftBox.classList.remove('done'); editEl.hidden = false;
  history.replaceState(null, '', location.pathname);
  refreshStyles(); showColours();
  compose(); fit();
  if (matchMedia('(hover: hover)').matches) say.focus();
};

// ---------- drawing by hand ----------
const spot = e => {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * (ASPECT + 2 * MARGIN) - MARGIN,
          (e.clientY - r.top) / r.height * (1 + 2 * MARGIN) - MARGIN];
};
const totalPts = () => strokes.reduce((n, s) => n + s.pts.length, 0);
const totalFlowers = () => written.length + strokes.reduce((n, s) => n + s.fl.length, 0);
const onLawn = (p, k) => { const e = k === 'c' ? SWATHE * cutMult() * 0.5 : handSize() * 1.3; return p[0] >= e && p[0] <= ASPECT - e && p[1] >= e && p[1] <= 1 - e; };
let stroke = null, lastSpot = null;
function begin() { stroke = { k: style === 'cut' ? 'c' : 'f', c: colour, pts: [], fl: [], t0: null, seq: ++seqCounter }; strokes.push(stroke); }
function mark(p) {
  if (!room()) return;
  if (!onLawn(p, stroke.k)) { stroke.off = true; return; }
  if (stroke.off) { if (stroke.pts.length) begin(); else stroke.off = false; }
  const prev = stroke.pts[stroke.pts.length - 1] || p;
  stroke.pts.push(p);
  if (stroke.k === 'c') {
    cx2d.globalCompositeOperation = 'lighten';
    swathe(prev, p, NOW);
    cx2d.globalCompositeOperation = 'source-over';
    cutDirty = true;
  } else {
    const j = () => (Math.random() - 0.5) * HAND * 0.5;
    stroke.fl.push(makeFlower(p[0] + j(), p[1] + j(), nowSec(), handSize(), stroke.c));
    flowersDirty = true;
  }
}
function room() { return totalPts() < MAX_POINTS && totalFlowers() < MAX_FLOWERS; }
canvas.addEventListener('pointerdown', e => {
  stir = Math.min(stir + 0.15, 1.2);
  if (isGift) return;
  if (stampArmed) { stampAt(spot(e)); setArm(null); return; }
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  begin();
  lastSpot = spot(e); mark(lastSpot);
});
canvas.addEventListener('pointermove', e => {
  if (stampArmed) { updateGhost(spot(e)); return; }
  if (!stroke) return;
  const p = spot(e), stepLen = stroke.k === 'c' ? 0.012 : HAND * 0.95;
  let d = Math.hypot(p[0] - lastSpot[0], p[1] - lastSpot[1]);
  let guard = 0;
  while (d >= stepLen && guard++ < 90) {
    lastSpot = [lastSpot[0] + (p[0] - lastSpot[0]) * stepLen / d, lastSpot[1] + (p[1] - lastSpot[1]) * stepLen / d];
    mark(lastSpot); d -= stepLen;
  }
});
const lift = () => { stroke = null; for (let i = strokes.length - 1; i >= 0; i--) if (!strokes[i].pts.length) strokes.splice(i, 1); paintCut(); flowersDirty = true; };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { ghostEl.hidden = true; });

// ---------- Punjab map: panel emblem + lawn stamp ----------
function renderPunjabSvg() {
  const svg = document.getElementById('punjabSvg');
  const h = 100 / PUNJAB.aspect;
  svg.setAttribute('viewBox', `0 0 100 ${h.toFixed(1)}`);
  punjabPathD = PUNJAB.pts.map((p, i) => `${i ? 'L' : 'M'}${(p[0] * 100).toFixed(1)},${(p[1] * h).toFixed(1)}`).join(' ') + 'Z';
  document.getElementById('punjabPath').setAttribute('d', punjabPathD);
  for (const [id, pt] of [['punjabAmritsar', PUNJAB.amritsar], ['punjabLudhiana', PUNJAB.ludhiana]]) {
    const el = document.getElementById(id);
    el.setAttribute('cx', (pt[0] * 100).toFixed(1));
    el.setAttribute('cy', (pt[1] * h).toFixed(1));
  }
}
renderPunjabSvg();

function setArm(mode) {
  armMode = (!mode || isGift) ? null : mode;
  stampArmed = !!armMode;
  punjabBtn.setAttribute('aria-pressed', String(armMode?.type === 'map'));
  punjabCard.classList.toggle('armed', armMode?.type === 'map');
  stampHintEl.hidden = !armMode;
  if (armMode) {
    stampHintEl.textContent = 'Tap the lawn to stamp Punjab · Esc to cancel';
    ghostEl.style.color = ghostColor();
    ghostEl.innerHTML = `<svg viewBox="0 0 100 ${(100 / PUNJAB.aspect).toFixed(1)}"><path d="${punjabPathD}"/></svg>`;
  } else ghostEl.hidden = true;
  canvas.classList.toggle('stamping', stampArmed);
}
const ghostColor = () => style === 'cut' ? '#eef3d0'
  : (COLOURS[colour].rgb ? `rgb(${COLOURS[colour].rgb.map(v => Math.round(v * 255)).join(',')})` : '#e8a33d');
// Live ghost of the stamp under the cursor, at the exact size/place it will land.
function updateGhost(p) {
  if (!armMode) return;
  const wrapW = wrapEl.clientWidth, wrapH = wrapEl.clientHeight;
  if (!wrapW) return;
  const toPct = (x, y) => [((x + MARGIN) / (ASPECT + 2 * MARGIN) * 100).toFixed(2) + '%', ((y + MARGIN) / (1 + 2 * MARGIN) * 100).toFixed(2) + '%'];
  const H = 0.54, W = H * PUNJAB.aspect;
  const cx = clamp01(p[0], W / 2 + 0.04, ASPECT - W / 2 - 0.04);
  const cy = clamp01(p[1], H / 2 + 0.04, 1 - H / 2 - 0.04);
  ghostEl.style.width = (W / (ASPECT + 2 * MARGIN) * wrapW) + 'px';
  const [lx, ty] = toPct(cx, cy); ghostEl.style.left = lx; ghostEl.style.top = ty;
  ghostEl.hidden = false;
}
function setStampArmed(v) { setArm(v ? { type: 'map' } : null); }
punjabBtn.onclick = () => setArm(armMode?.type === 'map' ? null : { type: 'map' });

// Stamp the Punjab outline on the lawn as one ordinary stroke (cut swathe or a ring of
// flowers, by the current style), so Undo and the share link treat it like hand drawing.
function stampAt(p) {
  const H = 0.54, W = H * PUNJAB.aspect;
  const cx = clamp01(p[0], W / 2 + 0.04, ASPECT - W / 2 - 0.04);
  const cy = clamp01(p[1], H / 2 + 0.04, 1 - H / 2 - 0.04);
  const poly = PUNJAB.pts.map(([x, y]) => [cx + (x - 0.5) * W, cy + (y - 0.5) * H]);
  const step = style === 'cut' ? 0.012 : HAND * 0.95;
  const pts = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  if (totalPts() + pts.length > MAX_POINTS) return;
  if (style === 'flowers' && totalFlowers() + pts.length > MAX_FLOWERS) return;
  const s = { k: style === 'cut' ? 'c' : 'f', c: colour, pts, fl: [], t0: null, seq: ++seqCounter };
  if (s.k === 'f') s.fl = pts.map(q => makeFlower(q[0], q[1], nowSec(), handSize(), colour));
  strokes.push(s);
  if (s.k === 'c') paintCut(); else flowersDirty = true;
  track('stamp-punjab', { style });
}

// ---------- sizing: fit the lawn into the stage area ----------
let cssW = 0, cssH = 0;
function fit() {
  const cs = getComputedStyle(stageEl);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const availW = Math.max(180, stageEl.clientWidth - padX);
  const availH = Math.max(180, stageEl.clientHeight - padY);
  const h = Math.min(isGift ? 920 : 780, availH / (1 + 2 * MARGIN), availW / (ASPECT + 2 * MARGIN));
  cssW = Math.round(h * (ASPECT + 2 * MARGIN));
  cssH = Math.round(h * (1 + 2 * MARGIN));
  wrapEl.style.width = cssW + 'px';
  wrapEl.style.height = cssH + 'px';
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  renderer?.resize(cssW, cssH);
}
let resizeTimer = 0;
const scheduleFit = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fit, 120); };
addEventListener('resize', scheduleFit);
new ResizeObserver(scheduleFit).observe(stageEl);

// ---------- WebGL2 renderer ----------
const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
vec2 vnoise2(vec2 p){ return vec2(vnoise(p), vnoise(p + vec2(31.7, 11.3))) - 0.5; }
`;
const GLSL_WIND = `
uniform float t; uniform float amp;
${GLSL_NOISE}
const vec2 WDIR = vec2(0.970, 0.243);
float gust01(vec2 p){
  float al = dot(p, WDIR), ac = dot(p, vec2(-WDIR.y, WDIR.x));
  float g1 = vnoise(vec2(al * 1.5 - t * 0.32, ac * 0.75 + t * 0.02));
  float g2 = vnoise(vec2(al * 3.8 - t * 0.95, ac * 2.0 - t * 0.06) + 17.0);
  return smoothstep(0.25, 0.85, g1 * 0.72 + g2 * 0.28);
}
vec2 windAt(vec2 p){
  float lull = 0.80 + 0.20 * sin(t * 0.15 + 1.3 * sin(t * 0.05));
  float sp = (0.15 + 0.50 * gust01(p)) * lull;
  float veer = (vnoise(p * 1.1 + vec2(-t * 0.16, t * 0.04) + 40.0) - 0.5) * 0.7;
  vec2 d = vec2(WDIR.x * cos(veer) - WDIR.y * sin(veer), WDIR.x * sin(veer) + WDIR.y * cos(veer));
  vec2 eddy = vnoise2(p * 13.0 - WDIR * t * 2.6 + vec2(0.0, t * 0.3))
            + 0.6 * vnoise2(p * 29.0 - WDIR * t * 5.5 - vec2(t * 0.5, 0.0));
  return (d + eddy * 0.5) * sp;
}`;
const GLSL_LIGHT = `
float lightAt(vec2 p){
  float diag = clamp(1.18 - (p.x / 1.333333 * 0.58 + (1.0 - p.y) * 0.48), 0.0, 1.0);
  float big = vnoise(p * vec2(1.7, 2.3) + vec2(-t * 0.030, t * 0.014));
  float dap1 = vnoise(p * 4.6 + vec2(-t * 0.055, t * 0.022));
  float dap2 = vnoise(p * 9.5 + vec2(t * 0.065, -t * 0.030) + 7.0);
  float ptn = big * 0.34 + dap1 * 0.38 + dap2 * 0.17;
  float l = ptn * (0.22 + 0.85 * diag);
  return smoothstep(0.06, 0.66, l);
}`;
const GLSL_CUT = `
uniform sampler2D cutTex; uniform float uCutT, uTook;
float cutAt(vec2 uv, float lod){
  vec4 m = textureLod(cutTex, uv, lod);
  float ord = m.r / max(m.g, 0.004);
  float turn = ord < 0.012 ? 1.0 : smoothstep(0.0, 0.9, uCutT - (ord - 0.02) / 0.98 * uTook);
  return m.g * turn;
}
float rimAt(vec2 uv, float cut){ return cut * (1.0 - smoothstep(0.1, 0.8, cutAt(uv - vec2(0.006, 0.011), 3.0))); }`;
const GLSL_PROJ = `
const float MARGIN = 0.09;
vec2 proj(vec2 pos){
  vec2 c = (pos + MARGIN) / vec2(1.333333 + 2.0 * MARGIN, 1.0 + 2.0 * MARGIN);
  return vec2(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0);
}`;
const HEAD = '#version 300 es\nprecision highp float;\n';

const SIM_VERT = HEAD + GLSL_WIND + `
in vec2 a_root; in vec4 a_r; in vec4 a_state;
uniform float dt;
out vec4 o_state;
void main(){
  vec2 x = a_state.xy, v = a_state.zw;
  float om = 6.2832 * mix(4.4, 2.1, a_r.z) * (0.85 + 0.3 * a_r.w);
  vec2 rel = windAt(a_root) * amp - v * 0.03;
  vec2 acc = 160.0 * rel * length(rel) - om * om * x * (1.0 + 1.5 * dot(x, x)) - 0.22 * om * v;
  v += acc * dt; x += v * dt;
  o_state = vec4(x, v);
  gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
}`;
const EMPTY_FRAG = HEAD + 'out vec4 o; void main(){ o = vec4(0.0); }';

const BLADE_VERT = HEAD + GLSL_WIND + GLSL_LIGHT + GLSL_CUT + GLSL_PROJ + `
in vec2 a_sv; in vec2 a_root; in vec4 a_r; in vec4 a_state;
uniform float uPx;
out vec3 v_col; out vec3 v_svr;
void main(){
  vec2 root = a_root;
  vec2 cuv = vec2(root.x / 1.333333, root.y);
  float cut = smoothstep(0.16, 0.70, cutAt(cuv, 2.2) + (a_r.y - 0.5) * 0.42);
  vec2 lean = a_state.xy;
  float L = clamp(lightAt(root) + (a_r.x - 0.5) * 0.16 + 0.07 * min(length(lean), 1.0), 0.0, 1.0);
  vec3 dark = vec3(0.030, 0.16, 0.060), mid = vec3(0.16, 0.42, 0.13), sun = vec3(0.56, 0.71, 0.28);
  vec3 col = (L < 0.5 ? mix(dark, mid, L * 2.0) : mix(mid, sun, L * 2.0 - 1.0)) * (0.92 + 0.16 * a_r.z);
  vec3 pale = mix(vec3(0.44, 0.60, 0.25), vec3(0.94, 0.96, 0.60), L) * (0.90 + 0.20 * a_r.z) * (1.0 - 0.45 * rimAt(cuv, cut));
  v_col = mix(col, pale, cut * 0.95);
  float ang = 0.10 + (a_r.y - 0.5) * 0.85 + (vnoise(root * 2.3 + 5.0) - 0.5) * 0.6;
  vec2 dir = vec2(sin(ang), -cos(ang)), nrm = vec2(dir.y, -dir.x);
  float s = a_sv.x, sc = s - 0.5;
  float len = 0.060 * (0.55 + 0.9 * a_r.z) * mix(1.0, 0.17 + 0.11 * a_r.x, cut);
  vec2 pos = root + dir * sc * len + nrm * (a_r.w - 0.5) * 2.0 * 0.22 * len * (sc * sc * 4.0);
  vec2 bent = lean * 0.020 * 2.4 * (0.55 + 0.9 * a_r.z) * s * s * (3.0 - s) * 0.5;
  pos += bent - dir * 0.6 * dot(bent, bent) / len;
  float w = max(0.0021 * (0.6 + 0.8 * a_r.x), 1.3 / max(uPx, 1.0)) * (1.0 - pow(abs(sc * 2.0), 2.5));
  pos += nrm * a_sv.y * w * 0.5;
  v_svr = vec3(s, a_sv.y, a_r.w);
  gl_Position = vec4(proj(pos), 0.0, 1.0);
}`;
const BLADE_FRAG = HEAD + `
in vec3 v_col; in vec3 v_svr; out vec4 o;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  float alpha = 0.85 * smoothstep(1.0, 0.4, abs(v_svr.y));
  float bumps = hash12(floor(gl_FragCoord.xy * 0.42)) * 0.6 + hash12(floor(gl_FragCoord.xy * 1.1)) * 0.4;
  alpha *= mix(1.0, smoothstep(0.30, 0.58, bumps), 0.15);
  o = vec4(v_col, alpha);
}`;

const GROUND_VERT = HEAD + GLSL_PROJ + `
in vec2 a_q; out vec2 v_p;
void main(){
  vec2 pos = (a_q * 0.5 + 0.5) * vec2(1.333333, 1.0);
  v_p = pos;
  gl_Position = vec4(proj(pos), 0.0, 1.0);
}`;
const GROUND_FRAG = HEAD + GLSL_WIND + GLSL_LIGHT + GLSL_CUT + `
in vec2 v_p; out vec4 o;
void main(){
  vec2 uv = vec2(v_p.x / 1.333333, v_p.y);
  float L = lightAt(v_p);
  float speck = 0.90 + 0.20 * hash12(floor(v_p * vec2(320.0, 440.0)));
  // the turf itself: dark soil-green under the blades, so gaps never show paper
  vec3 col = mix(vec3(0.040, 0.175, 0.060), vec3(0.40, 0.56, 0.21), L) * speck;
  float cut = smoothstep(0.18, 0.74, cutAt(uv, 2.2));
  vec3 stub = mix(vec3(0.44, 0.58, 0.25), vec3(0.92, 0.94, 0.58), L) * speck * (1.0 - 0.45 * rimAt(uv, cut));
  col = mix(col, stub, cut);
  o = vec4(col, 1.0);
}`;

const FLOWER_VERT = HEAD + GLSL_WIND + GLSL_LIGHT + GLSL_PROJ + `
in vec2 a_q; in vec2 a_pos; in vec4 a_r; in vec2 a_bs; in vec3 a_tint;
uniform float uClock, uPass;
out vec2 v_uv; out vec4 v_r; out vec3 v_tint; out float v_L; out float v_grow; out float v_g;
void main(){
  float g = clamp((uClock - a_bs.x) / 0.6, 0.0, 1.0), k = g - 1.0;
  float grow = g <= 0.0 ? 0.0 : 1.0 + 2.70158 * k * k * k + 1.70158 * k * k;
  float size = a_bs.y * (0.80 + 0.40 * a_r.x) * grow;
  vec2 nod = WDIR * (gust01(a_pos) - 0.25) * 0.0045 * amp
           + 0.0011 * amp * vec2(sin(t * 1.9 + a_r.w * 6.283), cos(t * 1.4 + a_r.z * 6.283));
  vec2 pos = a_pos + nod;
  if (uPass < 0.5) { pos += vec2(0.34, 0.46) * size - nod * 0.7; size *= 1.5; }
  pos += a_q * size;
  v_uv = a_q; v_r = a_r; v_tint = a_tint; v_grow = grow; v_g = g;
  v_L = lightAt(a_pos);
  gl_Position = vec4(proj(pos), 0.0, 1.0);
}`;
const FLOWER_FRAG = HEAD + `
in vec2 v_uv; in vec4 v_r; in vec3 v_tint; in float v_L; in float v_grow; in float v_g;
uniform float uPass;
out vec4 o;
void main(){
  float r = length(v_uv);
  if (uPass < 0.5) {
    o = vec4(0.02, 0.09, 0.04, smoothstep(1.0, 0.15, r) * 0.42 * min(v_grow, 1.0) * smoothstep(0.0, 0.7, v_g));
    return;
  }
  float aa = fwidth(r) * 1.5 + 0.01;
  float ang = atan(v_uv.y, v_uv.x) + v_r.y * 6.2832;
  vec3 col = vec3(0.0); float cover = 0.0;
  for (int k2 = 0; k2 < 3; k2++) {
    float fk = float(k2);
    float n = 11.0 - fk * 2.0 + floor(v_r.z * 3.0);
    float p = abs(cos((ang + fk * 1.9 + v_r.w * 3.0) * n * 0.5));
    float edge = (0.94 - 0.26 * fk) * (0.66 + 0.34 * pow(p, 0.55));
    // unfurl: the rim ring opens first, then the rings inside it, like the real head
    float rg = clamp((v_g - fk * 0.20) / 0.55, 0.0, 1.0);
    rg = rg * rg * (3.0 - 2.0 * rg);
    edge *= 0.10 + 0.90 * rg;
    float inside = smoothstep(edge, edge - aa, r);
    float sh = mix(0.72, 1.0, pow(p, 0.6)) * mix(0.85, 1.0, smoothstep(edge, edge * 0.45, r)) * (0.90 + 0.05 * fk);
    col = mix(col, v_tint * sh, inside);
    cover = max(cover, inside);
  }
  float heart = smoothstep(0.17, 0.17 - aa, r) * smoothstep(0.65, 0.95, v_g);
  col = mix(col, mix(v_tint, vec3(1.0, 0.86, 0.42), 0.75) * 0.97, heart);
  vec3 lit = mix(vec3(0.64, 0.76, 0.75), vec3(1.04, 1.03, 0.98), smoothstep(0.0, 0.9, v_L));
  o = vec4(col * lit, cover);
}`;

function mulberry(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let renderer = null;
let failedGL = null;

function pickBladeCount(gl) {
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || innerWidth < 700;
  const cores = navigator.hardwareConcurrency || 4;
  let n = mobile ? 55000 : cores >= 8 ? 150000 : cores >= 6 ? 120000 : 90000;
  if ((navigator.deviceMemory || 8) <= 3) n = Math.min(n, 50000);
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    if (/swiftshader|llvmpipe|software/i.test(r)) n = Math.min(n, 45000);
  } catch {}
  return n;
}

function initWebGL() {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  failedGL = gl;
  const shader = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (vert, frag, attrs, feedback) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vert));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, frag));
    for (const n in attrs) gl.bindAttribLocation(p, attrs[n], n);
    if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const ATTR = { a_sv: 0, a_root: 1, a_r: 2, a_state: 3 };
  const FATTR = { a_q: 0, a_pos: 1, a_r: 2, a_bs: 3, a_tint: 4 };
  const sim = program(SIM_VERT, EMPTY_FRAG, ATTR, ['o_state']);
  const bladeProg = program(BLADE_VERT, BLADE_FRAG, ATTR);
  const groundProg = program(GROUND_VERT, GROUND_FRAG, { a_q: 0 });
  const flowerProg = program(FLOWER_VERT, FLOWER_FRAG, FATTR);
  const U = p => n => gl.getUniformLocation(p, n);
  const bu = U(bladeProg), gu = U(groundProg), fu = U(flowerProg), su = U(sim);

  const BLADES = pickBladeCount(gl);
  let drawBlades = BLADES;
  let pixelScale = 1;

  const strip = [];
  for (let i = 0; i <= SEGS; i++) strip.push(i / SEGS, -1, i / SEGS, 1);
  const stripBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, stripBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);

  const rnd = mulberry(20261203);
  const bladeData = new Float32Array(BLADES * 6);
  for (let i = 0; i < BLADES; i++) bladeData.set([rnd() * ASPECT, rnd(), rnd(), rnd(), rnd(), rnd()], i * 6);
  const bladeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, bladeData, gl.STATIC_DRAW);

  const stateBufs = [0, 1].map(() => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(BLADES * 4), gl.DYNAMIC_COPY);
    return b;
  });
  const attr = (loc, buf, size, stride, off, div) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
    gl.vertexAttribDivisor(loc, div);
  };
  const makeVao = (state, instanced) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    if (instanced) attr(ATTR.a_sv, stripBuf, 2, 0, 0, 0);
    attr(ATTR.a_root, bladeBuf, 2, 24, 0, instanced);
    attr(ATTR.a_r, bladeBuf, 4, 24, 8, instanced);
    attr(ATTR.a_state, state, 4, 0, 0, instanced);
    return v;
  };
  const simVaos = stateBufs.map(b => makeVao(b, false));
  const drawVaos = stateBufs.map(b => makeVao(b, true));

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const groundVao = gl.createVertexArray(); gl.bindVertexArray(groundVao); attr(0, quadBuf, 2, 0, 0, 0);

  const FL = 11;
  const flowerBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, flowerBuf);
  gl.bufferData(gl.ARRAY_BUFFER, MAX_FLOWERS * FL * 4, gl.DYNAMIC_DRAW);
  const flowerVao = gl.createVertexArray(); gl.bindVertexArray(flowerVao);
  attr(FATTR.a_q, quadBuf, 2, 0, 0, 0);
  attr(FATTR.a_pos, flowerBuf, 2, FL * 4, 0, 1);
  attr(FATTR.a_r, flowerBuf, 4, FL * 4, 8, 1);
  attr(FATTR.a_bs, flowerBuf, 2, FL * 4, 24, 1);
  attr(FATTR.a_tint, flowerBuf, 3, FL * 4, 32, 1);
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);

  // cut texture, unit 0
  gl.activeTexture(gl.TEXTURE0);
  const cutTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, cutTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cutCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);

  gl.useProgram(bladeProg); gl.uniform1i(bu('cutTex'), 0);
  gl.useProgram(groundProg); gl.uniform1i(gu('cutTex'), 0);
  gl.useProgram(sim); gl.uniform1f(su('dt'), 1 / 120);

  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(1, 1, 1, 1);

  let cur = 0, simT = null, flowerCount = 0;
  const DT = 1 / 120;
  function stepSim(n, amp) {
    gl.useProgram(sim);
    gl.uniform1f(su('amp'), amp);
    gl.enable(gl.RASTERIZER_DISCARD);
    for (let i = 0; i < n; i++) {
      gl.uniform1f(su('t'), simT);
      gl.bindVertexArray(simVaos[cur]);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, stateBufs[1 - cur]);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, BLADES);
      gl.endTransformFeedback();
      cur = 1 - cur; simT += DT;
    }
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.disable(gl.RASTERIZER_DISCARD);
  }
  function uploadFlowers() {
    const all = written.concat(...strokes.map(s => s.fl)).slice(0, MAX_FLOWERS).sort((a, b) => a[1] - b[1]);
    const data = new Float32Array(all.length * FL);
    all.forEach((f, i) => data.set(f, i * FL));
    gl.bindBuffer(gl.ARRAY_BUFFER, flowerBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    flowerCount = all.length;
    flowersDirty = false;
  }
  const setTA = (u, a) => { gl.uniform1f(u('t'), simT); gl.uniform1f(u('amp'), a); };
  const setCut = u => { gl.uniform1f(u('uCutT'), nowSec() - cutStart); gl.uniform1f(u('uTook'), cutTook); };

  return {
    kind: 'webgl2', bladeCount: BLADES,
    resize(w, h) {
      const dpr = Math.min(devicePixelRatio || 1, 2) * pixelScale;
      canvas.width = Math.max(2, Math.round(w * dpr));
      canvas.height = Math.max(2, Math.round(h * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(bladeProg);
      gl.uniform1f(bu('uPx'), canvas.height / (1 + 2 * MARGIN));
    },
    setQuality(level) {
      const fracs = [1, 0.75, 0.55, 0.4], scales = [1, 1, 0.85, 0.7];
      drawBlades = Math.round(BLADES * fracs[Math.min(3, level)]);
      const s = scales[Math.min(3, level)];
      if (s !== pixelScale) { pixelScale = s; fit(); }
    },
    frame(now, amp) {
      if (simT === null) { simT = now - 2.5; stepSim(Math.round(2.5 / DT), amp); }
      else if (now - simT > 0.5) simT = now - DT;
      stepSim(Math.min(8, Math.max(0, Math.floor((now - simT) / DT))), amp);

      if (cutDirty) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cutTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cutCanvas);
        gl.generateMipmap(gl.TEXTURE_2D);
        cutDirty = false;
      }
      if (flowersDirty) uploadFlowers();

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(groundProg); setTA(gu, amp); setCut(gu);
      gl.bindVertexArray(groundVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.useProgram(bladeProg); setTA(bu, amp); setCut(bu);
      gl.bindVertexArray(drawVaos[cur]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, drawBlades);

      if (flowerCount) {
        gl.useProgram(flowerProg); setTA(fu, amp);
        gl.uniform1f(fu('uClock'), now);
        gl.bindVertexArray(flowerVao);
        gl.uniform1f(fu('uPass'), 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flowerCount);
        gl.uniform1f(fu('uPass'), 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flowerCount);
        gl.useProgram(bladeProg); setTA(bu, amp); setCut(bu);
        gl.bindVertexArray(drawVaos[cur]);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, Math.round(drawBlades * 0.022));
      }
    },
  };
}

// ---------- 2D fallback renderer (no WebGL2) ----------
function init2D() {
  const ctx2d = canvas.getContext('2d');
  const field = document.createElement('canvas');
  const cutSmall = document.createElement('canvas'); cutSmall.width = 256; cutSmall.height = Math.round(256 / ASPECT);
  const cutImg = ctx2d.createImageData(cutSmall.width, cutSmall.height);
  const ccx = cutSmall.getContext('2d', { willReadFrequently: true });
  let fieldW = 0, fieldH = 0, quality = 0;
  const rnd = mulberry(987654321);
  const lightJS = (x, y, t) => {
    const diag = Math.max(0, Math.min(1, 1.18 - (x / ASPECT * 0.58 + (1 - y) * 0.48)));
    const v = diag * 0.52
      + (0.5 + 0.5 * Math.sin(x * 4.1 + y * 2.7 + t * 0.1)) * 0.3
      + (0.5 + 0.5 * Math.sin(x * 11.3 - y * 7.1)) * 0.2;
    return Math.max(0, Math.min(1, v));
  };
  function buildField(w, h) {
    fieldW = w; fieldH = h; field.width = w; field.height = h;
    const c = field.getContext('2d');
    c.fillStyle = '#5da32c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 90;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() > 0.45;
      g.addColorStop(0, dark ? 'rgba(18,72,22,0.20)' : 'rgba(178,220,105,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    const W = w / (ASPECT + 2 * MARGIN), H = h / (1 + 2 * MARGIN);
    const blades = Math.round(W * H / 90 * (quality ? 0.5 : 1));
    c.lineWidth = 1;
    for (let i = 0; i < blades; i++) {
      const x = rnd() * w, y = rnd() * h;
      const lx = (x / W) - MARGIN, ly = (y / H) - MARGIN;
      const L = lightJS(lx, ly, 0);
      const r = Math.round(20 + L * 130), g = Math.round(80 + L * 130), b = Math.round(25 + L * 55);
      c.strokeStyle = `rgba(${r},${g},${b},0.75)`;
      const len = 5 + rnd() * 9, dx = (rnd() - 0.5) * 5;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * 0.4, y - len * 0.6, x + dx, y - len); c.stroke();
    }
  }
  function rebuildCut(now) {
    ccx.clearRect(0, 0, cutSmall.width, cutSmall.height);
    ccx.drawImage(cutCanvas, 0, 0, cutSmall.width, cutSmall.height);
    const src = ccx.getImageData(0, 0, cutSmall.width, cutSmall.height).data;
    const elapsed = now - (frozen !== null ? -1e9 : cutStart);
    for (let i = 0; i < src.length; i += 4) {
      const g = src[i + 1] / 255;
      if (g < 0.01) { cutImg.data[i + 3] = 0; continue; }
      const ord = src[i] / 255 / Math.max(g, 0.004);
      let turn = 1;
      if (ord >= 0.012) {
        const v = Math.max(0, Math.min(1, (elapsed - (ord - 0.02) / 0.98 * cutTook) / 0.9));
        turn = v * v * (3 - 2 * v);
      }
      cutImg.data[i] = 235; cutImg.data[i + 1] = 242; cutImg.data[i + 2] = 168;
      cutImg.data[i + 3] = Math.round(255 * Math.min(1, g * turn * 1.6));
    }
    cutDirty = false;
  }
  const growJS = (now, born) => {
    const g = Math.max(0, Math.min(1, (now - born) / 0.6));
    return g <= 0 ? 0 : 1 + 2.70158 * (g - 1) ** 3 + 1.70158 * (g - 1) ** 2;
  };
  cutSmall.getContext('2d').putImageData(cutImg, 0, 0);
  return {
    kind: '2d',
    resize(cssWpx, cssHpx) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5) * (quality ? 0.75 : 1);
      canvas.width = Math.round(cssWpx * dpr); canvas.height = Math.round(cssHpx * dpr);
      buildField(canvas.width, canvas.height);
      cutDirty = true;
    },
    setQuality(level) { quality = level; if (cssW) this.resize(cssW, cssH); },
    frame(now, amp) {
      if (!fieldW) return;
      const revealing = now < cutStart + cutTook + 1;
      if (cutDirty || revealing) rebuildCut(now);
      ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      ctx2d.fillStyle = '#fff'; ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      const W = canvas.width / (ASPECT + 2 * MARGIN), H = canvas.height / (1 + 2 * MARGIN);
      const px = ([x, y]) => [(x + MARGIN) * W, (y + MARGIN) * H];
      ctx2d.drawImage(field, 0, 0);
      // slow drifting shade
      ctx2d.save();
      ctx2d.globalCompositeOperation = 'multiply';
      const drift = ((now * 0.012) % 1.4) - 0.2;
      const grad = ctx2d.createRadialGradient(canvas.width * (0.25 + drift * 0.2), canvas.height * 0.3, 10, canvas.width * (0.25 + drift * 0.2), canvas.height * 0.3, canvas.width * 0.55);
      grad.addColorStop(0, `rgba(120,160,140,${0.20 * amp})`); grad.addColorStop(1, 'rgba(120,160,140,0)');
      ctx2d.fillStyle = grad; ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      ctx2d.restore();
      // cut overlay (small canvas scaled up, soft edges are fine here)
      const tmp = document.createElement('canvas'); tmp.width = cutSmall.width; tmp.height = cutSmall.height;
      tmp.getContext('2d').putImageData(cutImg, 0, 0);
      const [cx0, cy0] = px([0, 0]), [cx1, cy1] = px([ASPECT, 1]);
      ctx2d.drawImage(tmp, cx0, cy0, cx1 - cx0, cy1 - cy0);
      // flowers
      const all = written.concat(...strokes.map(s => s.fl));
      const colCss = f => `rgb(${Math.round(f[8] * 255)},${Math.round(f[9] * 255)},${Math.round(f[10] * 255)})`;
      ctx2d.fillStyle = 'rgba(10,50,20,0.25)';
      for (const f of all) {
        const g = growJS(now, f[6]); if (g <= 0) continue;
        const [x, y] = px([f[0], f[1]]); const r = f[7] * H * g;
        ctx2d.beginPath(); ctx2d.ellipse(x + r * 0.4, y + r * 0.5, r, r * 0.7, 0, 0, 7); ctx2d.fill();
      }
      for (const f of all) {
        const g = growJS(now, f[6]); if (g <= 0) continue;
        const [x, y] = px([f[0], f[1]]); const r = f[7] * H * g;
        const gRaw = Math.max(0, Math.min(1, (now - f[6]) / 0.6));
        const open = 0.3 + 0.7 * gRaw; // petals unfurl before the centre shows
        ctx2d.fillStyle = colCss(f);
        for (let p = 0; p < 8; p++) {
          const a = p / 8 * Math.PI * 2 + f[2] * 3;
          ctx2d.beginPath();
          ctx2d.ellipse(x + Math.cos(a) * r * 0.55 * open, y + Math.sin(a) * r * 0.55 * open, r * 0.55 * open, r * 0.34 * open, a, 0, 7);
          ctx2d.fill();
        }
        if (gRaw > 0.6) {
          ctx2d.fillStyle = '#f2c94c';
          ctx2d.beginPath(); ctx2d.arc(x, y, r * 0.32 * ((gRaw - 0.6) / 0.4), 0, 7); ctx2d.fill();
        }
      }
      flowersDirty = false;
    },
  };
}

// ---------- boot ----------
try { renderer = initWebGL(); } catch { renderer = null; }
if (!renderer && failedGL) { try { failedGL.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} failedGL = null; }
if (!renderer) renderer = init2D();
fit();

function applyGift() {
  if (Array.isArray(giftData.fn)) {
    const [fi, ci, w, fs, cw] = giftData.fn;
    if (FONT_KEYS[fi]) S.flowerFont = FONT_KEYS[fi];
    if (FONT_KEYS[ci]) S.cutFont = FONT_KEYS[ci];
    if ([400, 600, 700].includes(w)) S.weight = w;
    if ([0, 1, 2].includes(fs)) S.flowerSize = fs;
    if ([0, 1, 2].includes(cw)) S.cutWidth = cw;
  }
  text = giftData.t; style = giftData.s; colour = giftData.c;
  refreshSettingsUI();
  strokes.length = 0;
  for (const s of giftData.d)
    strokes.push({ ...s, fl: s.k === 'f' ? s.pts.map(p => makeFlower(p[0], p[1], 0, handSize(), s.c)) : [], t0: null });
  editEl.hidden = true; giftBox.hidden = false;
  document.documentElement.classList.add('gift');
}

let fontReady = false;
let booted = false;
const fontPromise = (async () => {
  try {
    const fs = await document.fonts.load('40px Pacifico', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    try { await Promise.all([document.fonts.load('600 40px "EB Garamond"', 'Punjab'), document.fonts.load('700 40px "EB Garamond"', 'Punjab')]); } catch {}
    if (fs.length) { await Promise.all(fs.map(f => f.loaded.catch(() => {}))); fontReady = true; }
  } catch {}
})();

(async function boot() {
  await giftReady;
  await Promise.race([fontPromise, new Promise(r => setTimeout(r, 3000))]);
  if (isGift && giftData) {
    applyGift();
    fit();
    compose({ gift: true, delay: 1.4 }); // a moment of plain lawn first
    track('gift-open', eventMeta());
  } else {
    compose();
    if (matchMedia('(hover: hover)').matches) say.focus();
  }
  booted = true;
  showColours();
  refreshStyles(); refreshColours();
})();

// if the script font arrives after the race, re-set the word in it
fontPromise.then(() => {
  if (!booted || !fontReady) return;
  if (isGift && giftData) compose({ gift: true, delay: 0.4 });
  else if (!isGift) compose();
});

// ---------- main loop ----------
let amp = calmWind ? 0 : 1;
let lastMs = null;
let emaDt = 16, frameCount = 0, lastAdaptMs = 0, qualityLevel = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const now = frozen !== null ? frozen : ms / 1000;
  const fdt = lastMs === null ? 0 : Math.min(0.1, Math.max(0, (ms - lastMs) / 1000));
  lastMs = ms;
  stir *= Math.exp(-fdt / 6);
  const target = (calmWind ? 0 : 1) + stir;
  amp += (target - amp) * (1 - Math.exp(-fdt / 0.5));

  renderer.frame(now, amp);

  if (wantSave) {
    wantSave = false;
    canvas.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `${text.trim().replace(/[^\w]+/g, '-').toLowerCase() || 'garden'}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  if (isGift && !giftBox.classList.contains('done') && realNow() > revealEndReal) giftBox.classList.add('done');

  // adaptive quality: shed blades / pixels before the frame rate sheds frames
  if (fdt > 0) emaDt = emaDt * 0.8 + fdt * 1000 * 0.2;
  frameCount++;
  if (ms - lastAdaptMs > 2500 && frameCount >= 5) {
    frameCount = 0; lastAdaptMs = ms;
    if (emaDt > 26 && qualityLevel < 3) { qualityLevel++; renderer.setQuality?.(qualityLevel); }
    else if (emaDt < 13 && qualityLevel > 0) { qualityLevel--; renderer.setQuality?.(qualityLevel); }
  }
}
requestAnimationFrame(frame);

window.__garden = { pack, packShared, unpack, unpackAny, compose, stampAt, getState: () => ({ text, style, colour, settings: { ...S }, flowers: written.length + strokes.reduce((n, s) => n + s.fl.length, 0), strokes: strokes.length, stampArmed, renderer: renderer.kind, blades: renderer.bladeCount || null, qualityLevel }), drawNow: () => renderer.frame(nowSec(), amp), revealInfo: () => ({ now: nowSec(), cutStart, cutTook, took: lay?.took ?? 0, bornMin: written.length ? Math.min(...written.map(f => f[6])) : null, bornMax: written.length ? Math.max(...written.map(f => f[6])) : null }) };
