'use strict';
// Облачные асы — ядро: холст, касания, атласы, звук, сохранение.

const W = 720;          // логическая ширина
let H = 1280;           // логическая высота (зависит от экрана)
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let VIEW = { scale: 1, dpr: 1, ox: 0, oy: 0 };
const QS = new URLSearchParams(location.search);

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth, vh = window.innerHeight;
  let s = vw / W;
  H = Math.round(vh / s);
  if (H < 1100) { H = 1100; s = vh / H; }
  if (H > 1600) { H = 1600; }
  const cw = Math.round(W * s), ch = Math.round(Math.min(vh, H * s));
  cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  cv.style.left = Math.round((vw - cw) / 2) + 'px'; cv.style.top = Math.round((vh - ch) / 2) + 'px';
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  VIEW = { scale: s, dpr, ox: (vw - cw) / 2, oy: (vh - ch) / 2 };
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
}
window.addEventListener('resize', resize);
resize();

// ---------- математика ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; t = clamp(t, 0, 1); return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

// ---------- атласы ----------
const ATLAS = { pages: [], white: [], spr: {}, ready: false, missing: new Set(), errors: [] };
const IMAGES = {};   // отдельные картинки (фоны, комикс, обложка)

function loadImage(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => { ATLAS.errors.push('img:' + src); res(null); };
    im.src = src;
  });
}

function makeWhite(img) {
  // белый силуэт страницы атласа — для вспышки при попадании
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

async function loadAssets(onProgress) {
  const man = await fetch('assets/atlas.json').then(r => r.json());
  const total = man.pages.length + Object.keys(man.images).length;
  let done = 0;
  const step = () => onProgress && onProgress(++done / total);
  ATLAS.pages = await Promise.all(man.pages.map(p => loadImage('assets/' + p).then(im => { step(); return im; })));
  ATLAS.white = ATLAS.pages.map(im => im ? makeWhite(im) : null);
  ATLAS.spr = man.sprites;
  await Promise.all(Object.entries(man.images).map(([k, p]) => loadImage('assets/' + p).then(im => { IMAGES[k] = im; step(); })));
  ATLAS.ready = true;
}

function frameOf(key, i) {
  const s = ATLAS.spr[key];
  if (!s) { ATLAS.missing.add(key); return null; }
  return s[((i % s.length) + s.length) % s.length];
}
function has(key) { return !!ATLAS.spr[key]; }
function nFrames(key) { const s = ATLAS.spr[key]; return s ? s.length : 1; }

// Рисует кадр по центру (x,y). size — высота в логических пикселях (или null — родной масштаб кадра).
// opts: rot, sx, sy (растяжение), flip, alpha, white (0..1 вспышка)
function spr(key, i, x, y, size, opts) {
  const f = frameOf(key, i);
  if (!f) return;
  const o = opts || {};
  const k = size ? size / f.H : f.s;   // f.H — опорная высота спрайта (по листу), f.s — родной масштаб
  const w = f.w * k, h = f.h * k;
  const img = ATLAS.pages[f.p];
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  if (o.rot) ctx.rotate(o.rot);
  const sx = (o.sx || 1) * (o.flip ? -1 : 1), sy = o.sy || 1;
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  const dx = -w / 2 + f.ox * k, dy = -h / 2 + f.oy * k;
  ctx.drawImage(img, f.x, f.y, f.w, f.h, dx, dy, w, h);
  if (o.white) {
    ctx.globalAlpha *= o.white;
    ctx.drawImage(ATLAS.white[f.p], f.x, f.y, f.w, f.h, dx, dy, w, h);
  }
  ctx.restore();
}
// размеры кадра в логических пикселях для заданной высоты
function sprSize(key, i, size) {
  const f = frameOf(key, i);
  if (!f) return { w: size || 50, h: size || 50 };
  const k = size ? size / f.H : f.s;
  return { w: f.w * k, h: f.h * k };
}

// ---------- текст ----------
const FONT_T = '"Lobster", "Georgia", serif';
const FONT_N = '"Russo One", "Arial Black", sans-serif';
function text(str, x, y, size, color, opts) {
  const o = opts || {};
  ctx.save();
  ctx.font = (o.font === 'n' ? '' : '') + size + 'px ' + (o.font === 'n' ? FONT_N : FONT_T);
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = 'middle';
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  const lw = o.stroke === undefined ? Math.max(3, size * 0.16) : o.stroke;
  if (lw > 0) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = o.strokeColor || '#2a1608';
    ctx.lineWidth = lw;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color || '#fff6df';
  ctx.fillText(str, x, y);
  ctx.restore();
}
function wrapText(str, x, y, size, maxW, color, lineH, opts) {
  ctx.save();
  ctx.font = size + 'px ' + ((opts && opts.font === 'n') ? FONT_N : FONT_T);
  const words = str.split(' ');
  const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  ctx.restore();
  lines.forEach((l, i) => text(l, x, y + i * (lineH || size * 1.25), size, color, opts));
  return lines.length;
}

// ---------- сохранение ----------
const SAVE_KEY = 'skyaces_v1';
const SAVE = Object.assign({
  unlocked: 1, stars: [0, 0, 0], best: [0, 0, 0], coins: 0, pilot: 'tosha',
  music: 0.7, sfx: 0.9, seenStory: false, won: false, plays: 0
}, (() => {
  // на телефоне прогресс дублируется в SharedPreferences (мост SkySave из APK)
  try { if (window.SkySave) { const a = JSON.parse(window.SkySave.all()); if (a[SAVE_KEY]) return JSON.parse(a[SAVE_KEY]); } } catch (e) { }
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; }
})());
function saveGame() {
  const s = JSON.stringify(SAVE);
  try { localStorage.setItem(SAVE_KEY, s); } catch (e) { }
  try { if (window.SkySave) window.SkySave.set(SAVE_KEY, s); } catch (e) { }
}

// ---------- звук ----------
const AUDIO = {
  ctx: null, buf: {}, music: null, musicKey: null, engine: null, engineGain: null,
  sfxGain: null, musicGain: null, played: {}, errors: [], unlocked: false, last: {}
};
function audioInit() {
  if (AUDIO.ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  AUDIO.ctx = new AC();
  AUDIO.sfxGain = AUDIO.ctx.createGain(); AUDIO.sfxGain.gain.value = SAVE.sfx;
  AUDIO.musicGain = AUDIO.ctx.createGain(); AUDIO.musicGain.gain.value = SAVE.music * 0.55;
  const comp = AUDIO.ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.ratio.value = 4;
  AUDIO.sfxGain.connect(comp); AUDIO.musicGain.connect(comp); comp.connect(AUDIO.ctx.destination);
}
async function loadSounds(list) {
  audioInit();
  if (!AUDIO.ctx) return;
  await Promise.all(Object.entries(list).map(async ([k, files]) => {
    const arr = Array.isArray(files) ? files : [files];
    AUDIO.buf[k] = [];
    for (const f of arr) {
      try {
        const ab = await fetch('sounds/' + f).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
        const b = await new Promise((res, rej) => AUDIO.ctx.decodeAudioData(ab, res, rej));
        AUDIO.buf[k].push(b);
      } catch (e) { AUDIO.errors.push(k + ':' + f); }
    }
  }));
}
function unlockAudio() {
  audioInit();
  if (AUDIO.ctx && AUDIO.ctx.state !== 'running') AUDIO.ctx.resume();
  AUDIO.unlocked = true;
}
// sfx(name, {vol, rate, vary}) — с защитой от «пулемёта» одинаковых звуков
function sfx(name, o) {
  if (name.startsWith('voice_')) {
    const pid = (typeof G !== 'undefined' && G) ? G.pilotId : SAVE.pilot;
    if (AUDIO.buf[name + '_' + pid] || !AUDIO.buf[name]) name = name + '_' + pid;
  }
  AUDIO.played[name] = (AUDIO.played[name] || 0) + 1;
  if (!AUDIO.ctx || !AUDIO.buf[name] || !AUDIO.buf[name].length) return;
  const now = AUDIO.ctx.currentTime;
  const minGap = (o && o.gap !== undefined) ? o.gap : 0.035;
  if (AUDIO.last[name] && now - AUDIO.last[name] < minGap) return;
  AUDIO.last[name] = now;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = pick(AUDIO.buf[name]);
  const vary = (o && o.vary !== undefined) ? o.vary : 0.08;
  src.playbackRate.value = ((o && o.rate) || 1) * (1 + rnd(-vary, vary));
  const g = AUDIO.ctx.createGain();
  g.gain.value = (o && o.vol !== undefined) ? o.vol : 1;
  src.connect(g); g.connect(AUDIO.sfxGain);
  src.start();
}
function playMusic(name) {
  if (AUDIO.musicKey === name) return;
  stopMusic();
  AUDIO.musicKey = name;
  AUDIO.played['music:' + name] = 1;
  if (!AUDIO.ctx || !AUDIO.buf[name] || !AUDIO.buf[name].length) return;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = AUDIO.buf[name][0];
  src.loop = true;
  const g = AUDIO.ctx.createGain();
  g.gain.value = 0;
  g.gain.linearRampToValueAtTime(1, AUDIO.ctx.currentTime + 1.2);
  src.connect(g); g.connect(AUDIO.musicGain);
  src.start();
  AUDIO.music = { src, g };
}
function stopMusic() {
  if (AUDIO.music && AUDIO.ctx) {
    const m = AUDIO.music, t = AUDIO.ctx.currentTime;
    try { m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(m.g.gain.value, t); m.g.gain.linearRampToValueAtTime(0, t + 0.5); m.src.stop(t + 0.55); } catch (e) { }
  }
  AUDIO.music = null; AUDIO.musicKey = null;
}
function engineStart(name) {
  engineStop();
  AUDIO.played['engine:' + name] = 1;
  if (!AUDIO.ctx || !AUDIO.buf[name] || !AUDIO.buf[name].length) return;
  const src = AUDIO.ctx.createBufferSource();
  src.buffer = AUDIO.buf[name][0]; src.loop = true;
  const g = AUDIO.ctx.createGain(); g.gain.value = 0.0;
  g.gain.linearRampToValueAtTime(0.22, AUDIO.ctx.currentTime + 0.8);
  src.connect(g); g.connect(AUDIO.sfxGain); src.start();
  AUDIO.engine = src; AUDIO.engineGain = g;
}
function engineSet(rate, vol) {
  if (!AUDIO.engine) return;
  const t = AUDIO.ctx.currentTime;
  AUDIO.engine.playbackRate.setTargetAtTime(rate, t, 0.08);
  if (vol !== undefined) AUDIO.engineGain.gain.setTargetAtTime(vol, t, 0.1);
}
function engineStop() {
  if (AUDIO.engine) { try { AUDIO.engine.stop(); } catch (e) { } }
  AUDIO.engine = null;
}
function applyVolumes() {
  if (AUDIO.sfxGain) AUDIO.sfxGain.gain.value = SAVE.sfx;
  if (AUDIO.musicGain) AUDIO.musicGain.gain.value = SAVE.music * 0.55;
}
document.addEventListener('visibilitychange', () => {
  if (!AUDIO.ctx) return;
  if (document.hidden) AUDIO.ctx.suspend(); else if (AUDIO.unlocked) AUDIO.ctx.resume();
});

// ---------- ввод ----------
const INPUT = { down: false, x: 0, y: 0, sx: 0, sy: 0, id: null, taps: [], keys: {} };
function toLogical(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointerdown', e => {
  unlockAudio();
  const p = toLogical(e);
  INPUT.taps.push({ x: p.x, y: p.y, t: performance.now() });
  INPUT.onUi = BUTTONS.some(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (INPUT.id === null) {
    INPUT.id = e.pointerId; INPUT.down = true; INPUT.x = INPUT.sx = p.x; INPUT.y = INPUT.sy = p.y; INPUT.moved = false;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
  }
  e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== INPUT.id) return;
  const p = toLogical(e);
  INPUT.x = p.x; INPUT.y = p.y;
  if (dist2(p.x, p.y, INPUT.sx, INPUT.sy) > 100) INPUT.moved = true;
  e.preventDefault();
});
const pointerUp = e => {
  if (e.pointerId !== INPUT.id) return;
  INPUT.id = null; INPUT.down = false;
};
cv.addEventListener('pointerup', pointerUp);
cv.addEventListener('pointercancel', pointerUp);
window.addEventListener('keydown', e => { INPUT.keys[e.code] = true; unlockAudio(); });
window.addEventListener('keyup', e => { INPUT.keys[e.code] = false; });
document.addEventListener('contextmenu', e => e.preventDefault());

// ---------- кнопки интерфейса (на холсте) ----------
// Каждый кадр экран регистрирует кнопки; тап проверяется по прямоугольникам.
let BUTTONS = [];
function button(id, x, y, w, h, label, opts) {
  const o = opts || {};
  BUTTONS.push({ id, x: x - w / 2, y: y - h / 2, w, h, cb: o.cb });
  const pressed = INPUT.down && INPUT.sx > x - w / 2 && INPUT.sx < x + w / 2 && INPUT.sy > y - h / 2 && INPUT.sy < y + h / 2;
  if (o.icon !== undefined) {
    spr('ui_icons', o.icon, x, y + (pressed ? 3 : 0), h * (pressed ? 0.92 : 1));
    return;
  }
  const kind = o.round ? 2 : (pressed ? 1 : 0);
  const f = frameOf('ui_parts', kind);
  if (f && ATLAS.pages[f.p]) {
    ctx.save();
    ctx.translate(x, y + (pressed ? 3 : 0));
    ctx.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, -w / 2, -h / 2, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = '#a0522d'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  }
  if (o.dim) { ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#000'; roundRect(x - w / 2 + 6, y - h / 2 + 6, w - 12, h - 12, 16); ctx.fill(); ctx.restore(); }
  if (label) text(label, x, y + (pressed ? 3 : 0) - 2, o.size || Math.min(44, h * 0.42), o.color || '#fff3d6');
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h) {
  const f = frameOf('ui_parts', 3);
  if (f && ATLAS.pages[f.p]) { ctx.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, x - w / 2, y - h / 2, w, h); return; }
  ctx.fillStyle = '#f3e2b8'; roundRect(x - w / 2, y - h / 2, w, h, 20); ctx.fill();
}
function takeTap() {
  // возвращает id нажатой кнопки (по тапам этого кадра)
  let hit = null;
  for (const t of INPUT.taps) {
    for (let i = BUTTONS.length - 1; i >= 0; i--) {
      const b = BUTTONS[i];
      if (t.x >= b.x && t.x <= b.x + b.w && t.y >= b.y && t.y <= b.y + b.h) { hit = b.id; break; }
    }
    if (hit) break;
  }
  return hit;
}
