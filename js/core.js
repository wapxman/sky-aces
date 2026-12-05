'use strict';
// Облачные асы — ядро: холст, касания, атласы, звук, сохранение.

const W = 720;          // логическая ширина
let H = 1280;           // логическая высота (зависит от экрана)
const QS = new URLSearchParams(location.search);
const cv = document.getElementById('c');
// непрозрачный холст: браузеру не нужно смешивать его со страницей (меньше работы на каждый кадр)
const ctx = cv.getContext('2d', { alpha: !!QS.get('alpha'), desynchronized: false });
let VIEW = { scale: 1, dpr: 1, ox: 0, oy: 0 };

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
  // 06.12: спрайты и надписи берутся из кэша почти 1:1 — дорогое «high» (бикубика) тут только тормозит
  ctx.imageSmoothingQuality = QS.get('hq') ? 'high' : 'low';
}
window.addEventListener('resize', () => { resize(); BAKE.clear(); if (typeof scClear === 'function') scClear(); });
resize();
// «всё открыто» для теста: ?dev=all или переключатель в Настройках (SAVE.testOpen). По умолчанию — замки видны.
let ALL_OPEN = QS.get('dev') === 'all';

// ---------- запечённые картинки ----------
// неподвижные куски интерфейса (фон с затемнением, панели, карточки) рисуются один раз в холст
// размером в пиксели экрана и дальше просто копируются — иначе телефон каждый кадр заново масштабирует большие картинки
const BAKE = new Map();
function baked(key, w, h, draw) {
  let c = BAKE.get(key);
  if (c) return c;
  const k = VIEW.scale * VIEW.dpr;
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.setTransform(k, 0, 0, k, 0, 0);
  if (!draw(g)) return null;    // нечего печь (атлас ещё не готов) — не кладём в кэш
  if (BAKE.size > 400) BAKE.clear();
  BAKE.set(key, c);
  return c;
}
// копия запечённого холста точно по пикселям экрана (без пересчёта масштаба — это и есть выигрыш)
function blit(c, x, y, w, h) {
  const m = ctx.getTransform();
  if (m.b || m.c || Math.abs(m.a - VIEW.scale * VIEW.dpr) > 1e-3 || Math.abs(m.d - VIEW.scale * VIEW.dpr) > 1e-3) { ctx.drawImage(c, x, y, w, h); return; }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(c, Math.round(m.a * x + m.e), Math.round(m.d * y + m.f));
  ctx.restore();
}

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
// Атлас собирается из групп: core (всегда), gear (ангар), w002…w100 (миры — по требованию).
const ATLAS = { pages: [], white: [], spr: {}, ready: false, missing: new Set(), errors: [], groups: {} };
const IMAGES = {};   // отдельные картинки (фоны, комикс, обложка)

function loadImage(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => { if (im.decode) im.decode().then(() => res(im), () => res(im)); else res(im); };
    im.onerror = () => { ATLAS.errors.push('img:' + src); res(null); };
    im.src = src;
  });
}

function makeWhite(img) {
  // белый силуэт страницы атласа — для вспышки при попадании (делается по требованию)
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
function whitePage(p) {
  if (ATLAS.white[p] === undefined) ATLAS.white[p] = ATLAS.pages[p] ? makeWhite(ATLAS.pages[p]) : null;
  return ATLAS.white[p];
}

// загрузить группу атласа: man = {pages, sprites, images}
async function loadGroup(name, file, onProgress) {
  if (ATLAS.groups[name]) return true;
  if (ATLAS.avail && !ATLAS.avail.includes(name)) return false;
  let man;
  try { man = await fetch('assets/' + file).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  catch (e) { return false; }
  const total = man.pages.length + Object.keys(man.images || {}).length;
  let done = 0;
  const step = () => onProgress && onProgress(++done / Math.max(1, total));
  const imgs = await Promise.all(man.pages.map(p => loadImage('assets/' + p).then(im => { step(); return im; })));
  const base = ATLAS.pages.length;
  const pageIdx = [];
  imgs.forEach((im, i) => { ATLAS.pages.push(im); pageIdx.push(base + i); });
  const keys = [];
  for (const [k, frs] of Object.entries(man.sprites)) {
    ATLAS.spr[k] = frs.map(f => f ? Object.assign({}, f, { p: f.p + base }) : f);
    keys.push(k);
  }
  const ikeys = [];
  await Promise.all(Object.entries(man.images || {}).map(([k, p]) => loadImage('assets/' + p).then(im => { IMAGES[k] = im; ikeys.push(k); step(); })));
  ATLAS.groups[name] = { pages: pageIdx, keys, ikeys };
  return true;
}
// выгрузить группу (страницы обнуляются, индексы остальных не сдвигаются)
function unloadGroup(name) {
  const g = ATLAS.groups[name];
  if (!g) return;
  for (const p of g.pages) { ATLAS.pages[p] = null; ATLAS.white[p] = undefined; }
  for (const k of g.keys) { delete ATLAS.spr[k]; scClear(k + '|'); }
  for (const k of g.ikeys) delete IMAGES[k];
  delete ATLAS.groups[name];
}

async function loadAssets(onProgress) {
  try { ATLAS.avail = await fetch('assets/groups.json').then(r => r.json()); } catch (e) { ATLAS.avail = null; }
  if (ATLAS.avail) ATLAS.avail.push('core');
  await loadGroup('core', 'atlas.json', onProgress);
  ATLAS.ready = true;
}

function frameOf(key, i) {
  const s = ATLAS.spr[key];
  if (!s) { ATLAS.missing.add(key); return null; }
  return s[((i % s.length) + s.length) % s.length];
}
function has(key) { return !!ATLAS.spr[key]; }
function nFrames(key) { const s = ATLAS.spr[key]; return s ? s.length : 1; }

// ---------- кэш готовых спрайтов ----------
// 06.12: каждый кадр уменьшать спрайт из листа 2048² с качеством high — главный тормоз боя (8 мс на монетку при ×4).
// Кадр нужного размера рисуется один раз в маленький холст (по пикселям экрана, шаг размера 4 %) и дальше копируется.
// Белая вспышка попадания — тоже из маленького холста (раньше — белая копия всей страницы атласа, 100 мс рывок).
const SC = { map: new Map(), px: 0, budget: 14e6, hits: 0, miss: 0 };
const LOG_Q = Math.log(1.04);
const NOSC = !!QS.get('nosc'), NOTC = !!QS.get('notc');
function scGet(key) {
  const c = SC.map.get(key);
  if (c) { SC.hits++; if (SC.hits % 64 === 0) { SC.map.delete(key); SC.map.set(key, c); } }   // изредка освежаем порядок (LRU)
  return c;
}
function scPut(key, c) {
  SC.miss++;
  SC.map.set(key, c); SC.px += c.width * c.height;
  // холст → ImageBitmap: картинка один раз уходит в видеопамять, дальше копируется без перезаливки
  if (window.createImageBitmap && !QS.get('nobm')) createImageBitmap(c).then(bm => { if (SC.map.get(key) === c) { bm._k = c._k; bm._tw = c._tw; SC.map.set(key, bm); } }, () => { });
  if (SC.px > SC.budget) {
    for (const [k, v] of SC.map) { if (SC.px < SC.budget * 0.75) break; SC.map.delete(k); SC.px -= v.width * v.height; }
  }
}
function scClear(prefix) {
  for (const [k, v] of SC.map) if (!prefix || k.startsWith(prefix)) { SC.map.delete(k); SC.px -= v.width * v.height; }
}
// холст кадра: f — кадр атласа, ph — высота в пикселях экрана (уже округлена по шагу)
function frameCanvas(key, i, f, ph, white, sq) {
  sq = sq || 1;   // растяжка по ширине (лучи, лазеры) — тоже печётся заранее
  const ck = key + '|' + i + '|' + ph + (sq !== 1 ? 'x' + sq.toFixed(3) : '') + (white === 'd' ? 'd' : white ? 'w' : '');
  let c = scGet(ck);
  if (c) return c;
  if (white) {
    const base = frameCanvas(key, i, f, ph, false, sq); if (!base) return null;
    c = darkOrWhite(base, white === 'd');
  } else {
    const img = ATLAS.pages[f.p]; if (!img) return null;
    const k = ph / f.h;
    c = document.createElement('canvas'); c.width = Math.max(1, Math.round(f.w * k * sq)); c.height = Math.max(1, ph);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, c.width, c.height);
  }
  scPut(ck, c);
  return c;
}

// заранее приготовить кадр нужного размера (экран загрузки тура) — иначе первый показ босса/врага декодирует лист атласа (рывок 0,3 с)
function warmSpr(key, i, size, sy) {
  const f = frameOf(key, i);
  if (!f || !ATLAS.pages[f.p]) return;
  const h = f.h * (size ? size / f.H : f.s), m = VIEW.scale * VIEW.dpr * Math.abs(sy || 1);
  const ph = Math.max(2, Math.round(Math.exp(Math.round(Math.log(Math.max(2, h * m)) / LOG_Q) * LOG_Q)));
  if (ph <= 1400) frameCanvas(key, i, f, ph, false);
}

// белая (вспышка) или серая (закрыто) копия холста
function darkOrWhite(base, dark) {
  const c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
  const g = c.getContext('2d'); g.drawImage(base, 0, 0);
  if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(52,46,50,0.86)'; }
  else { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; }
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
// Рисует кадр по центру (x,y). size — высота в логических пикселях (или null — родной масштаб кадра).
// opts: rot, sx, sy (растяжение), flip, alpha, white (0..1 вспышка)
function spr(key, i, x, y, size, opts) {
  const f = frameOf(key, i);
  if (!f) return;
  const o = opts || {};
  const k = size ? size / f.H : f.s;   // f.H — опорная высота спрайта (по листу), f.s — родной масштаб
  const w = f.w * k, h = f.h * k;
  if (!ATLAS.pages[f.p]) return;
  // высота в пикселях экрана с учётом растяжения по вертикали, шаг 4 %
  const m = VIEW.scale * VIEW.dpr * Math.abs(o.sy || 1);
  const ph = Math.max(2, Math.round(Math.exp(Math.round(Math.log(Math.max(2, h * m)) / LOG_Q) * LOG_Q)));
  // растяжка по ширине без поворота — печём уже растянутый кадр (иначе каждый кадр растягивается заливка)
  const sxa = Math.abs(o.sx || 1), bsx = !o.rot && sxa > 1.04 && sxa < 9 && f.w * k * sxa * VIEW.scale * VIEW.dpr < 2400;
  const sq = bsx ? Math.exp(Math.round(Math.log(sxa) / LOG_Q) * LOG_Q) : 1;
  const c = ph <= 1400 && !NOSC ? frameCanvas(key, i, f, ph, false, sq) : null;
  const ws = c && bsx ? sxa : 1;
  const dx = (-w / 2 + f.ox * k) * ws, dy = -h / 2 + f.oy * k;
  const sx = (c && bsx ? 1 : (o.sx || 1)) * (o.flip ? -1 : 1), sy = o.sy || 1;
  const plain = !o.rot && sx === 1 && sy === 1;
  let a0;
  if (plain) { if (o.alpha !== undefined) { a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * o.alpha; } ctx.translate(x, y); }
  else {
    ctx.save(); ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  }
  if (c && (o.dark || DARK_ICONS)) ctx.drawImage(frameCanvas(key, i, f, ph, 'd', sq) || c, dx, dy, w * ws, h);
  else if (c) ctx.drawImage(c, dx, dy, w * ws, h);
  else ctx.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, dx, dy, w, h);
  if (o.white) {
    const wc = c ? frameCanvas(key, i, f, ph, true, sq) : null;
    if (!c) { const wp = whitePage(f.p); if (wp) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * o.white; ctx.drawImage(wp, f.x, f.y, f.w, f.h, dx, dy, w, h); ctx.globalAlpha = ga; } }
    if (wc) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * o.white; ctx.drawImage(wc, dx, dy, w * ws, h); ctx.globalAlpha = ga; }
  }
  if (plain) { ctx.translate(-x, -y); if (a0 !== undefined) ctx.globalAlpha = a0; }
  else ctx.restore();
}
let DARK_ICONS = false;   // рисовать иконки серыми силуэтами (закрытые карточки)
// неподвижная иконка: запекается под свой размер, дальше копируется по пикселям
function sprIcon(key, i, x, y, size, dark) {
  const f = frameOf(key, i);
  if (!f || !ATLAS.pages[f.p]) return;
  const k = size / f.H, w = f.w * k, h = f.h * k;
  dark = dark || DARK_ICONS;
  const c = baked('i:' + key + ':' + i + ':' + Math.round(size) + (dark ? 'd' : ''), w, h, g => {
    g.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, 0, 0, w, h);
    if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(52,46,50,0.86)'; g.fillRect(0, 0, w, h); }
    return true; });
  blit(c, x - w / 2 + f.ox * k, y - h / 2 + f.oy * k, w, h);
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
// 06.12: надпись печётся в маленький холст (шрифт, обводка, заливка — один раз) и дальше копируется.
// strokeText с толстой обводкой на каждый кадр (HUD, всплывающие очки) стоил 4–6 мс кадра.
function textCanvas(str, size, color, o) {
  const m = VIEW.scale * VIEW.dpr;
  const ps = Math.max(4, Math.round(Math.exp(Math.round(Math.log(size * m) / LOG_Q) * LOG_Q)));
  const lw = o.stroke === undefined ? Math.max(3, size * 0.16) : o.stroke;
  const ck = 't|' + str + '|' + ps + '|' + color + '|' + (o.font || '') + '|' + (lw > 0 ? (lw / size).toFixed(3) + (o.strokeColor || '') : '0');
  let c = scGet(ck);
  if (c) return c;
  const plw = lw * ps / size;
  const font = ps + 'px ' + (o.font === 'n' ? FONT_N : FONT_T);
  const mg = TXT_MEASURE; mg.font = font;
  const tw = mg.measureText(str).width;
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(tw + plw + 4)); c.height = Math.max(1, Math.ceil(ps * 1.45 + plw + 4));
  const g = c.getContext('2d');
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = c.width / 2, cy = c.height / 2;
  if (lw > 0) { g.lineJoin = 'round'; g.strokeStyle = o.strokeColor || '#2a1608'; g.lineWidth = plw; g.strokeText(str, cx, cy); }
  g.fillStyle = color || '#fff6df'; g.fillText(str, cx, cy);
  c._k = size / ps;          // логических пикселей на пиксель холста при заказанном размере
  c._tw = tw;
  scPut(ck, c);
  return c;
}
const TXT_MEASURE = document.createElement('canvas').getContext('2d');
function text(str, x, y, size, color, opts) {
  const o = opts || {};
  if (str === '' || str === undefined || str === null) return;
  str = '' + str;
  if (!o.raw && !NOTC) {
    const c = textCanvas(str, size, color, o);
    const k = size / Math.max(4, Math.round(Math.exp(Math.round(Math.log(size * VIEW.scale * VIEW.dpr) / LOG_Q) * LOG_Q)));
    const w = c.width * k, h = c.height * k, tw = c._tw * k;
    const al = o.align || 'center';
    const left = al === 'left' ? x - (w - tw) / 2 : al === 'right' ? x - tw - (w - tw) / 2 : x - w / 2;
    if (o.alpha !== undefined) { const a = ctx.globalAlpha; ctx.globalAlpha = a * o.alpha; ctx.drawImage(c, left, y - h / 2, w, h); ctx.globalAlpha = a; }
    else ctx.drawImage(c, left, y - h / 2, w, h);
    return;
  }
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
const WRAP = new Map();
function wrapText(str, x, y, size, maxW, color, lineH, opts) {
  str = '' + (str || '');
  const wk = str + '|' + size + '|' + maxW + '|' + ((opts && opts.font) || '');
  let lines = WRAP.get(wk);
  if (!lines) {
    const g = TXT_MEASURE;
    g.font = size + 'px ' + ((opts && opts.font === 'n') ? FONT_N : FONT_T);
    const words = str.split(' ');
    lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    if (WRAP.size > 3000) WRAP.clear();
    WRAP.set(wk, lines);
  }
  lines.forEach((l, i) => text(l, x, y + i * (lineH || size * 1.25), size, color, opts));
  return lines.length;
}

// ---------- сохранение ----------
// v2: туры 1..300, снаряжение, покупки, сложность. Старое сохранение v1 переносится.
const SAVE_KEY = 'skyaces_v2';
function readSave(key) {
  try { if (window.SkySave) { const a = JSON.parse(window.SkySave.all()); if (a[key]) return JSON.parse(a[key]); } } catch (e) { }
  try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
}
const SAVE_DEF = () => ({
  tour: 1, stars: {}, best: {}, coins: 0, music: 0.7, sfx: 0.9, seenStory: false, won: false, plays: 0,
  pilot: 'tosha', plane: 'ryzhik', attack: 'a01', supers: [null, null, null],
  p2: { pilot: 'murka', plane: 'lastochka', attack: 'a02', supers: [null, null, null] },
  owned: { planes: [], pilots: [], attacks: [], supers: [] }, newItems: [],
  diff: 3, adapt: 1.0, adaptOn: true, coop: 0, deaths: 0, wins: 0, mapY: null,
  skill: 2.5, loseStreak: 0, winStreak: 0, skillLog: {}
});
const SAVE = (() => {
  const s = Object.assign(SAVE_DEF(), readSave(SAVE_KEY) || {});
  const v1 = readSave('skyaces_v1');
  if (v1 && !s.migrated) {
    s.migrated = true;
    s.tour = Math.max(s.tour, v1.unlocked || 1);
    (v1.stars || []).forEach((v, i) => { if (v) s.stars[i + 1] = v; });
    (v1.best || []).forEach((v, i) => { if (v) s.best[i + 1] = v; });
    s.coins += v1.coins || 0; s.seenStory = s.seenStory || !!v1.seenStory; s.plays += v1.plays || 0;
    if (v1.pilot) { s.pilot = v1.pilot; s.plane = { tosha: 'ryzhik', murka: 'lastochka', kvak: 'puzyr' }[v1.pilot] || 'ryzhik'; s.attack = { tosha: 'a01', murka: 'a02', kvak: 'a03' }[v1.pilot] || 'a01'; }
  }
  return s;
})();
ALL_OPEN = ALL_OPEN || !!SAVE.testOpen;
if (SAVE.skill === undefined || SAVE.skill === null) SAVE.skill = Math.min(4, SAVE.diff || 3);
if (!SAVE.skillLog) SAVE.skillLog = {};
// невидимая сложность (06.12): дробный уровень 1…20, строка таблицы CONTENT.diff по нему плавно смешивается
const DIFF0 = { lv: 0, name: 'Штиль', hp: 0.55, fire: 0.5, bspeed: 0.72, boss: 0.55, dens: 0.65, reward: 1 };   // ниже 1-го: для тех, кто только учится
function diffAt(lv) {
  if (lv < 1) { const a = DIFF0, b = CONTENT.diff[0], f = Math.max(0, lv), o = { lv: Math.round(lv * 10) / 10, name: a.name }; for (const k of ['hp', 'fire', 'bspeed', 'boss', 'dens', 'reward']) o[k] = a[k] + (b[k] - a[k]) * f; return o; }
  const T = CONTENT.diff, x = Math.max(1, Math.min(T.length, lv)), i = Math.min(T.length - 2, Math.floor(x) - 1), f = x - 1 - i;
  const a = T[i], b = T[i + 1], o = { lv: Math.round(x * 10) / 10, name: f < 0.5 ? a.name : b.name };
  for (const k of ['hp', 'fire', 'bspeed', 'boss', 'dens', 'reward']) o[k] = a[k] + (b[k] - a[k]) * f;
  return o;
}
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
async function loadSounds(list, filter) {
  audioInit();
  if (!AUDIO.ctx) return;
  // голоса боссов (vb_*) грузятся по миру — иначе 1200 реплик съедят память телефона
  const ent = Object.entries(list).filter(([k]) => filter ? filter(k) : !k.startsWith('vb_'));
  await Promise.all(ent.map(async ([k, files]) => {
    if (AUDIO.buf[k]) return;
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
function loadBossVoices(ids) {
  for (const k of Object.keys(AUDIO.buf)) if (k.startsWith('vb_') && !ids.some(id => k.startsWith('vb_' + id + '_'))) delete AUDIO.buf[k];
  return loadSounds(SOUND_LIST, k => ids.some(id => k.startsWith('vb_' + id + '_')));
}
function unlockAudio() {
  audioInit();
  if (AUDIO.ctx && AUDIO.ctx.state !== 'running') AUDIO.ctx.resume();
  AUDIO.unlocked = true;
}
// sfx(name, {vol, rate, vary}) — с защитой от «пулемёта» одинаковых звуков
function sfx(name, o) {
  if (name.startsWith('voice_')) {
    const pid = (o && o.who) || ((typeof G !== 'undefined' && G && G.player) ? G.player.pilotId : SAVE.pilot);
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
// INPUT — первый палец (меню и игрок 1). INPUT.ptrs — все пальцы: для игры вдвоём на одном экране.
const INPUT = { down: false, x: 0, y: 0, sx: 0, sy: 0, id: null, taps: [], keys: {}, ptrs: {}, drag: { dy: 0, active: false } };
function toLogical(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointerdown', e => {
  unlockAudio();
  const p = toLogical(e);
  INPUT.taps.push({ x: p.x, y: p.y, t: performance.now() });
  const onUi = BUTTONS.some(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  INPUT.ptrs[e.pointerId] = { x: p.x, y: p.y, sx: p.x, sy: p.y, onUi, owner: null, t: performance.now() };
  if (INPUT.id === null) {
    INPUT.onUi = onUi;
    INPUT.id = e.pointerId; INPUT.down = true; INPUT.x = INPUT.sx = p.x; INPUT.y = INPUT.sy = p.y; INPUT.moved = false; INPUT.stopTap = false;
  }
  try { cv.setPointerCapture(e.pointerId); } catch (err) { }
  e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  const p = toLogical(e);
  const q = INPUT.ptrs[e.pointerId];
  if (q) { q.x = p.x; q.y = p.y; }
  if (e.pointerId !== INPUT.id) return;
  INPUT.x = p.x; INPUT.y = p.y;
  if (dist2(p.x, p.y, INPUT.sx, INPUT.sy) > 100) INPUT.moved = true;
  e.preventDefault();
});
const pointerUp = e => {
  delete INPUT.ptrs[e.pointerId];
  if (e.pointerId !== INPUT.id) return;
  INPUT.id = null; INPUT.down = false;
};
cv.addEventListener('pointerup', pointerUp);
cv.addEventListener('pointercancel', pointerUp);
cv.addEventListener('wheel', e => { INPUT.wheel = (INPUT.wheel || 0) + e.deltaY; e.preventDefault(); }, { passive: false });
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
    // запечённая кнопка нужного размера (растяжка из листа атласа каждый кадр стоила 18 мс на кадр боя)
    const c = baked('btn' + kind + ':' + Math.round(w) + 'x' + Math.round(h), w, h, g => { g.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, 0, 0, w, h); return true; });
    blit(c, x - w / 2, y - h / 2 + (pressed ? 3 : 0), w, h);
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
  if (f && ATLAS.pages[f.p]) {
    const c = baked('panel' + w + 'x' + h, w, h, g => { g.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, 0, 0, w, h); return true; });
    blit(c, x - w / 2, y - h / 2, w, h); return;
  }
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
