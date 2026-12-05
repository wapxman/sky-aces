'use strict';
// Облачные асы — экраны большой игры: карта путешествия (100 миров × 3 тура), ангар, магазин, сложность.

// ---------- прокрутка и «тап по отпусканию» для списков ----------
// мягкие кнопки (карточки списков) срабатывают, когда палец отпущен без сдвига — чтобы список можно было тянуть
let SOFT = [];
function soft(id, x, y, w, h) { SOFT.push({ id, x: x - w / 2, y: y - h / 2, w, h }); }
function softHit(t) {
  for (let i = SOFT.length - 1; i >= 0; i--) { const b = SOFT[i]; if (t.x >= b.x && t.x <= b.x + b.w && t.y >= b.y && t.y <= b.y + b.h) return b.id; }
  return null;
}
// прокрутка: d.scroll — сдвиг, 0..max
function scrollUpdate(d, max, key) {
  key = key || 'scroll';
  if (d[key] === undefined) d[key] = 0;
  const vk = '_v' + key;
  if (INPUT.down && !INPUT.onUi) {
    if (d._lastY !== undefined && INPUT.moved) { const dy = INPUT.y - d._lastY; d[key] -= dy; d[vk] = dy * 0.7 + (d[vk] || 0) * 0.3; }
    else { if (Math.abs(d[vk] || 0) > 1.5) INPUT.stopTap = true; d[vk] = 0; } // палец остановил катящийся список — это не выбор
    d._lastY = INPUT.y;
  } else {
    d._lastY = undefined;
    // инерция: список докатывается после того, как палец отпущен
    if (Math.abs(d[vk] || 0) > 0.4) { d[key] -= d[vk]; d[vk] *= 0.93; } else d[vk] = 0;
  }
  if (INPUT.wheel) { d[key] += INPUT.wheel * 0.8; INPUT.wheel = 0; }
  const cl = clamp(d[key], 0, Math.max(0, max)); if (cl !== d[key]) d[vk] = 0; d[key] = cl;
  return d[key];
}

// ---------- общие кусочки ----------
function card(x, y, w, h, sel, locked) {
  const f = frameOf('ui_parts', 3);
  if (f && ATLAS.pages[f.p]) {
    const c = baked('card' + w + 'x' + h + (sel ? 's' : '') + (locked ? 'l' : ''), w, h, g => {
      g.drawImage(ATLAS.pages[f.p], f.x, f.y, f.w, f.h, 0, 0, w, h);
      g.translate(w / 2, h / 2); cardMarks(g, w, h, sel, locked); return true;
    });
    blit(c, x - w / 2, y - h / 2, w, h); return;
  }
  panel(x, y, w, h);
  ctx.save(); ctx.translate(x, y); cardMarks(ctx, w, h, sel, locked); ctx.restore();
}
function cardMarks(g, w, h, sel, locked) {
  const x = 0, y = 0;
  const rr = (X, Y, W_, H_, r) => { g.beginPath(); g.moveTo(X + r, Y); g.arcTo(X + W_, Y, X + W_, Y + H_, r); g.arcTo(X + W_, Y + H_, X, Y + H_, r); g.arcTo(X, Y + H_, X, Y, r); g.arcTo(X, Y, X + W_, Y, r); g.closePath(); };
  if (sel) { g.save(); g.strokeStyle = '#ffb23e'; g.lineWidth = 7; rr(x - w / 2 + 6, y - h / 2 + 6, w - 12, h - 12, 18); g.stroke(); g.restore(); }
  if (locked) { g.save(); g.globalAlpha = 0.35; g.fillStyle = '#2a1608'; rr(x - w / 2 + 8, y - h / 2 + 8, w - 16, h - 16, 16); g.fill(); g.restore(); }
}
function priceTag(price, x, y, size) {
  const col = price >= 1000 ? '#ff7ab8' : price >= 35 ? '#ffd34d' : '#9fe3ff';
  ctx.save(); ctx.fillStyle = 'rgba(40,20,8,0.85)'; roundRect(x - size * 1.3, y - size * 0.55, size * 2.6, size * 1.1, size * 0.5); ctx.fill(); ctx.restore();
  text(price + ' $', x, y, size, col, { font: 'n' });
}
function lockInfo(kind, it) {
  if (it.price) return 'Магазин · ' + it.price + ' $';
  if (it.unlock) return 'Тур ' + it.unlock;
  return '';
}
function goldText(str, x, y, size) { text(str, x, y, size, '#ffd34d'); }

// ---------- карта путешествия ----------
const MAP_STEP = 300;          // расстояние между мирами по высоте
function mapNodePos(n) {       // мир n → координаты на длинной карте (мир 1 внизу)
  return { x: W / 2 + Math.sin(n * 1.25) * 205, y: (100 - n) * MAP_STEP + 380 };
}
const MAP_H = 99 * MAP_STEP + 760;
function worldOpen(n) { return n <= tourWorld(Math.min(300, SAVE.tour)) || ALL_OPEN; }
function tourOpen(num) { return num <= SAVE.tour || ALL_OPEN; }
function worldStars(n) { let s = 0; for (let k = 1; k <= 3; k++) s += SAVE.stars[(n - 1) * 3 + k] || 0; return s; }

function drawMap() {
  const d = SCENE.data;
  const cur = tourWorld(Math.min(300, SAVE.tour));
  if (d.scroll === undefined) { const p = mapNodePos(d.focus || cur); d.scroll = clamp(p.y - H * 0.55, 0, MAP_H - H); }
  const sc = d.sel === undefined && d.tour === undefined ? scrollUpdate(d, MAP_H - H) : d.scroll;
  // фон: плитка карты путешествия (своя от ChatGPT, пока — карта мира 1)
  const img = IMAGES.journey || IMAGES.map;
  if (img) {
    const th = W * img.height / img.width;
    const off = -((MAP_H - H - sc) % th);
    const c = baked('maptile:' + (IMAGES.journey ? 'j' : 'm'), W, Math.ceil(th) + 1, g => { g.drawImage(img, 0, 0, W, Math.ceil(th) + 1); return true; });
    for (let y = off - th; y < H + th; y += th) blit(c, 0, Math.floor(y), W, Math.ceil(th) + 1);
  }
  // полосы-регионы: каждые 10 миров меняется оттенок неба
  // дорожка
  const n0 = clamp(Math.floor((MAP_H - sc - H) / MAP_STEP) - 1, 1, 100), n1 = clamp(n0 + Math.ceil(H / MAP_STEP) + 2, 1, 100);
  ctx.save(); ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.setLineDash([4, 22]);
  for (let n = Math.max(1, n0 - 1); n < n1; n++) {
    const a = mapNodePos(n), b = mapNodePos(n + 1);
    ctx.strokeStyle = worldOpen(n + 1) ? 'rgba(255,240,200,0.95)' : 'rgba(60,40,20,0.55)';
    ctx.beginPath(); ctx.moveTo(a.x, a.y - sc); ctx.bezierCurveTo(a.x, a.y - sc - MAP_STEP * 0.5, b.x, b.y - sc + MAP_STEP * 0.5, b.x, b.y - sc); ctx.stroke();
  }
  ctx.restore();
  for (let n = n0; n <= n1; n++) {
    const p = mapNodePos(n), y = p.y - sc;
    if (y < -150 || y > H + 150) continue;
    const Wd = worldOf(n), open = worldOpen(n);
    const isCur = n === cur;
    const pulse = isCur ? 1 + Math.sin(SCENE.t * 4) * 0.06 : 1;
    const ic = 'mapi_' + ('00' + n).slice(-3);
    if (has(ic)) spr(ic, 0, p.x, y, 170 * pulse, { alpha: open ? 1 : 0.55 });
    else spr('ui_parts', 2, p.x, y, 120 * pulse, { alpha: open ? 1 : 0.6 });
    if (has(ic)) {
      spr('ui_parts', 2, p.x + 62, y + 58, 58);
      text('' + n, p.x + 62, y + 56, n > 99 ? 22 : 28, '#fff3d6', { font: 'n' });
      if (!open) spr('ui_parts', 8, p.x, y, 56);
    } else if (open) text('' + n, p.x, y - 2, n > 99 ? 40 : 50, '#fff3d6', { font: 'n' });
    else spr('ui_parts', 8, p.x, y, 60);
    const side = p.x > W / 2 ? -1 : 1;
    const lx = clamp(p.x + side * 150, 150, W - 150);
    text(Wd.name, lx, y - 26, 30, open ? '#fff3d6' : '#d9c9a8', { alpha: open ? 1 : 0.8 });
    if (open) for (let s = 0; s < 3; s++) { const st = SAVE.stars[(n - 1) * 3 + s + 1] || 0; spr('ui_parts', st > 0 ? 6 : 7, lx - 40 + s * 40, y + 18, 34); }
    soft('w' + n, p.x, y, 170, 170);
    if (isCur) {
      // самолёт игрока у текущего мира
      const P = planeDef(SAVE.plane);
      spr(P.fly, Math.floor(SCENE.t * 14) % 4, p.x - side * 120, y + 40 + Math.sin(SCENE.t * 2.4) * 8, 110, {});
    }
  }
  // шапка
  ctx.fillStyle = 'rgba(30,15,5,0.55)'; ctx.fillRect(0, 0, W, 110);
  text('Карта путешествия', W / 2, 40, 44, '#fff3d6');
  const done = Math.min(300, SAVE.tour - 1);
  text('Пройдено туров: ' + done + ' из 300', W / 2, 86, 24, '#ffd34d', { font: 'n' });
  button('back', 60, H - 70, 100, 100, null, { icon: 8 });
  button('hangar', W - 70, H - 70, 110, 110, null, { icon: 13 });
  button('tocur', W / 2, H - 70, 260, 84, 'К текущему', { size: 30 });
  if (d.sel !== undefined) drawWorldInfo(d.sel);
  if (d.tour !== undefined) drawTourInfo(d.tour);
}
function drawWorldInfo(n) {
  const Wd = worldOf(n);
  ctx.fillStyle = 'rgba(20,10,4,0.6)'; ctx.fillRect(0, 0, W, H);
  const y = H / 2;
  panel(W / 2, y, 660, 860);
  soft('wpanel', W / 2, y, 660, 860);
  text('Мир ' + n, W / 2, y - 370, 34, '#7a3a1a', { stroke: 0 });
  text(Wd.name, W / 2, y - 320, 48, '#e2432a');
  wrapText(Wd.theme, W / 2, y - 265, 26, 560, '#5a3a1a', 32, { stroke: 0 });
  for (let k = 1; k <= 3; k++) {
    const num = (n - 1) * 3 + k, T = Wd.tours[k - 1], open = tourOpen(num);
    const ty = y - 140 + (k - 1) * 175;
    card(W / 2, ty, 600, 160, num === SAVE.tour, !open);
    text('Тур ' + num, W / 2 - 250, ty - 50, 24, '#7a5a3a', { stroke: 0, align: 'left', font: 'n' });
    text(T.name, W / 2 - 250, ty - 12, 32, '#3b2210', { stroke: 0, align: 'left' });
    text('Босс: ' + T.boss.name, W / 2 - 250, ty + 30, 24, '#c2410c', { stroke: 0, align: 'left' });
    const st = SAVE.stars[num] || 0;
    for (let s = 0; s < 3; s++) spr('ui_parts', s < st ? 6 : 7, W / 2 + 160 + s * 40, ty - 46, 34);
    const rw = CONTENT.rewards[num - 1];
    if (rw && rw.kind !== 'coins') drawRewardIcon(rw, W / 2 + 230, ty + 22, 70, st > 0);
    else if (rw) text('+' + rw.coins, W / 2 + 230, ty + 22, 26, '#ffd34d', { font: 'n' });
    if (!open) spr('ui_parts', 8, W / 2 + 120, ty + 18, 56);
    soft('t' + num, W / 2, ty, 600, 160);
  }
  button('close', W / 2 + 290, y - 390, 80, 80, null, { icon: 8 });
}
function drawRewardIcon(rw, x, y, size, got) {
  const a = got ? 0.45 : 1;
  ctx.save(); ctx.globalAlpha = a;
  if (rw.kind === 'attack') attackIcon(attackDef(rw.id), x, y, size);
  else if (rw.kind === 'super') superIcon(superDef(rw.id), x, y, size);
  else if (rw.kind === 'plane') spr(planeDef(rw.id).fly, 0, x, y, size);
  else if (rw.kind === 'pilot') pilotPortrait(rw.id, x, y, size);
  ctx.restore();
}
function pilotPortrait(id, x, y, size) {
  const P = pilotDef(id);
  if (P.portrait && has(P.portrait[0])) sprIcon(P.portrait[0], P.portrait[1], x, y, size);
  else spr('portraits', (P.portrait && P.portrait[0] === 'portraits') ? P.portrait[1] : 0, x, y, size, { alpha: 0.6 });
}
function drawTourInfo(num) {
  const T = tourDef(num), Wd = worldOf(tourWorld(num));
  ctx.fillStyle = 'rgba(20,10,4,0.65)'; ctx.fillRect(0, 0, W, H);
  const y = H / 2;
  panel(W / 2, y, 660, 900);
  soft('tpanel', W / 2, y, 660, 900);
  text('Мир ' + tourWorld(num) + ' · Тур ' + num, W / 2, y - 390, 30, '#7a3a1a', { stroke: 0 });
  text(T.name, W / 2, y - 340, 50, '#e2432a');
  text(T.sub || Wd.name, W / 2, y - 290, 26, '#5a3a1a', { stroke: 0 });
  text('Босс: ' + T.boss.name, W / 2, y - 240, 32, '#c2410c', { stroke: 0 });
  const nl = wrapText(T.boss.char || '', W / 2, y - 200, 22, 560, '#7a5a3a', 28, { stroke: 0 });
  if (T.boss.r) wrapText(T.boss.r.about, W / 2, y - 200 + nl * 28 + 2, 20, 580, '#9a4a1a', 24, { stroke: 0, font: 'n' });
  // снаряжение
  const P = planeDef(SAVE.plane), A = attackDef(SAVE.attack);
  spr(P.fly, Math.floor(SCENE.t * 14) % 4, W / 2 - 200, y - 60, 150);
  pilotPortrait(SAVE.pilot, W / 2 - 200, y + 60, 90);
  text(P.name + ' · ' + planeLives(P) + ' ♥', W / 2 + 70, y - 110, 28, '#3b2210', { stroke: 0 });
  attackIcon(A, W / 2 - 40, y - 40, 60);
  text(A.name, W / 2 + 120, y - 40, 24, '#3b2210', { stroke: 0 });
  for (let s = 0; s < 3; s++) {
    const S = superDef(SAVE.supers[s]), x = W / 2 - 40 + s * 120;
    spr('ui_parts', 2, x, y + 45, 84, { alpha: 0.7 });
    if (S) superIcon(S, x, y + 45, 62);
  }
  // сложность
  // сложность невидима: подстраивается сама (adaptSkill); для нас — только с ?dev=1
  if (QS.get('dev')) text('dev: сложность ' + SAVE.skill, W / 2, y + 145, 26, '#7a5a3a', { stroke: 0, font: 'n' });
  const modes = ['Один', 'С другом-ботом', 'Вдвоём'];
  button('coop', W / 2, y + 230, 380, 76, modes[SAVE.coop], { size: 32 });
  if (SAVE.best[num]) text('Рекорд: ' + SAVE.best[num], W / 2, y + 290, 24, '#7a5a3a', { stroke: 0, font: 'n' });
  button('fly', W / 2 + 90, y + 360, 330, 104, 'Лететь!', { size: 48 });
  button('pilot', W / 2 - 200, y + 360, 100, 100, null, { icon: 13 });
  button('close', W / 2 + 290, y - 420, 80, 80, null, { icon: 8 });
}
function maxDiff() { if (ALL_OPEN) return 20; return Math.min(20, 4 + Math.floor((SAVE.tour - 1) / 3)); }
function tapMap(id, soft_) {
  const d = SCENE.data;
  if (d.tour !== undefined) {
    if (id === 'fly') { startTour(d.tour); return; }
    if (id === 'pilot') { go('hangar', { back: 'map', mapData: { tour: d.tour, sel: d.sel, scroll: d.scroll } }); return; }
    if (id === 'coop') { SAVE.coop = (SAVE.coop + 1) % 3; saveGame(); }
    if (id === 'close') { d.tour = undefined; sfx('click'); }
    return;
  }
  if (d.sel !== undefined) {
    if (id === 'close') { d.sel = undefined; return; }
    if (soft_ && id && id[0] === 't') { const num = +id.slice(1); if (tourOpen(num)) { d.tour = num; sfx('select'); } else { sfx('clank'); popMsg('Сначала пройдите тур ' + (num - 1)); } }
    return;
  }
  if (soft_ && id && id[0] === 'w') { const n = +id.slice(1); if (worldOpen(n)) { d.sel = n; sfx('select'); } else { sfx('clank'); popMsg('Мир откроется после мира ' + (n - 1)); } }
  if (id === 'back') go('title');
  if (id === 'hangar') go('hangar', { back: 'map', mapData: { scroll: d.scroll } });
  if (id === 'tocur') { const p = mapNodePos(tourWorld(Math.min(300, SAVE.tour))); d.scroll = clamp(p.y - H * 0.55, 0, MAP_H - H); }
}
// короткое всплывающее сообщение в меню
let MSG = null;
function popMsg(str) { MSG = { str, t: 0 }; }
function drawMsg(dt) {
  if (!MSG) return;
  MSG.t += dt;
  const a = Math.min(1, MSG.t * 4) * Math.min(1, (2.6 - MSG.t) * 2);
  if (a <= 0) { MSG = null; return; }
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(30,15,5,0.85)'; roundRect(40, H * 0.42 - 50, W - 80, 100, 26); ctx.fill(); ctx.restore();
  wrapText(MSG.str, W / 2, H * 0.42 - (MSG.str.length > 34 ? 16 : 0), 30, W - 140, '#fff3d6', 34, { alpha: a });
}

// ---------- ангар ----------
const HANGAR_TABS = [['pilot', 'Пилот'], ['plane', 'Самолёт'], ['attack', 'Атака'], ['super', 'Суперы']];
function hangarCfg(d) { return d.who === 1 ? SAVE.p2 : SAVE; }
function hangarList(d) {
  const cfg = hangarCfg(d);
  if (d.tab === 'pilot') return CONTENT.pilots.map(it => ({ kind: 'pilots', it, sel: cfg.pilot === it.id }));
  if (d.tab === 'plane') return CONTENT.planes.map(it => ({ kind: 'planes', it, sel: cfg.plane === it.id }));
  if (d.tab === 'attack') return CONTENT.attacks.map(it => ({ kind: 'attacks', it, sel: cfg.attack === it.id }));
  return CONTENT.supers.filter(s => s.tier === d.slot + 1).map(it => ({ kind: 'supers', it, sel: cfg.supers[d.slot] === it.id }));
}
function drawHangar() {
  const d = SCENE.data;
  if (!d.tab) { d.tab = 'plane'; d.slot = 0; d.who = 0; }
  const cfg = hangarCfg(d);
  drawCover(IMAGES.hangar2 || IMAGES.hangar, 0.2);
  text(d.who ? 'Ангар · Игрок 2' : 'Ангар', W / 2, 46, 46, '#fff3d6');
  // витрина: самолёт и пилот
  const t = SCENE.t, P = planeDef(d.preview || cfg.plane);
  const bank = Math.sin(t * 0.9);
  const fr = Math.abs(bank) > 0.75 ? { k: P.moves, i: 1 } : Math.abs(bank) > 0.4 ? { k: P.moves, i: 0 } : { k: P.fly, i: Math.floor(t * 14) % 4 };
  const py = 250;
  if (P.price >= 35) spr('fx_engine', 12 + Math.floor(t * 8) % 4, W / 2, py, 330, { alpha: 0.35 + 0.15 * Math.sin(t * 3), rot: t * 0.5 });
  spr(fr.k, fr.i, W / 2, py + Math.sin(t * 2.4) * 8, 250, { flip: bank > 0 && fr.k === P.moves });
  pilotPortrait(cfg.pilot, 90, py + 40, 130);
  text(pilotDef(cfg.pilot).name, 90, py + 125, 26, '#fff3d6');
  text(P.name, W - 120, py - 40, 30, '#ffd34d');
  text(classRu(P.cls) + ' · ' + planeLives(P) + ' ♥', W - 120, py, 24, '#fff3d6', { font: 'n' });
  // слоты снаряжения
  const A = attackDef(cfg.attack);
  const sy = py + 175;
  attackIcon(A, 90, sy, 66); text('Атака', 90, sy + 46, 20, '#fff3d6');
  for (let s = 0; s < 3; s++) {
    const S = superDef(cfg.supers[s]), x = 230 + s * 120;
    button('slot' + s, x, sy, 88, 88, null, { round: true, dim: d.tab === 'super' && d.slot !== s });
    if (S) superIcon(S, x, sy - 2, 64);
    text(['Слабая', 'Средняя', 'Сильная'][s], x, sy + 54, 20, d.tab === 'super' && d.slot === s ? '#ffd34d' : '#fff3d6');
  }
  if (SAVE.coop) button('who', W - 80, sy, 130, 70, d.who ? 'Игрок 1' : 'Игрок 2', { size: 24 });
  // вкладки
  const ty = sy + 120;
  HANGAR_TABS.forEach(([k, n], i) => button('tab_' + k, 90 + i * 180, ty, 172, 74, n, { size: 28, dim: d.tab !== k }));
  // список карточек: самолёты, атаки, суперы — крупные строки с полосками и сравнением; пилоты — плитки
  let list = hangarList(d);
  const wide = d.tab !== 'pilot';
  if (wide) {
    // сортировка и фильтр (кнопки над списком)
    if (d.sort === 'power') list = list.slice().sort((p, q) => (q.it.rating || 0) - (p.it.rating || 0));
    if (d.only === 'open') list = list.filter(c => isOwned(c.kind, c.it));
  }
  const cols = wide ? 1 : 2, cw = (W - 40) / cols, ch = wide ? 176 : 210;
  const top = ty + (wide ? 104 : 50), bottom = H - 230, rows = Math.ceil(list.length / cols);
  if (wide) {
    button('sort', W / 2 - 150, ty + 70, 290, 56, d.sort === 'power' ? 'Сильные сверху' : 'По порядку', { size: 24 });
    button('only', W / 2 + 150, ty + 70, 290, 56, d.only === 'open' ? 'Только мои' : 'Все', { size: 24 });
  }
  const sc = scrollUpdate(d, rows * ch - (bottom - top));
  const cur = hangarCur(d);
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, bottom - top); ctx.clip();
  list.forEach((c, i) => {
    const x = 20 + cw * (i % cols) + cw / 2, y = top + ch * Math.floor(i / cols) + ch / 2 - sc;
    if (y < top - ch || y > bottom + ch) return;
    const own = isOwned(c.kind, c.it);
    card(x, y, cw - 10, ch - 10, c.sel || d.info === c.it.id, !own);
    if (wide) itemRow(c, x, y, cw - 10, ch - 10, own, cur);
    else {
      DARK_ICONS = !own;
      drawItemIcon(c.kind, c.it, x, y - 22, ch * 0.5);
      DARK_ICONS = false;
      wrapText(c.it.name, x, y + ch * 0.27, 21, cw - 30, own ? '#3b2210' : '#6a5a4a', 23, { stroke: 0 });
      if (!own) lockBadge(c, x, y, ch);
    }
    if (SAVE.newItems.includes(c.kind + ':' + c.it.id)) text('NEW', x - cw / 2 + 40, y - ch / 2 + 26, 20, '#ff5a3c', { font: 'n' });
    if (y > top - ch / 2 && y < bottom + ch / 2) soft('it:' + c.kind + ':' + c.it.id, x, clamp(y, top, bottom), cw - 10, ch - 10);
  });
  ctx.restore();
  // описание выбранного
  const infoIt = d.infoKind ? DEF[d.infoKind][d.info] : null;
  panel(W / 2, H - 150, W - 30, 130);
  if (infoIt) {
    text(infoIt.name, W / 2, H - 190, 28, '#c2410c', { stroke: 0 });
    wrapText(itemAbout(d.infoKind, infoIt), W / 2, H - 152, 21, W - 90, '#3b2210', 25, { stroke: 0 });
  } else text('Выберите, чем лететь', W / 2, H - 150, 28, '#3b2210', { stroke: 0 });
  button('back', 60, H - 50, 90, 90, null, { icon: 8 });
  button('shop', W - 80, H - 50, 150, 80, 'Магазин', { size: 28 });
}
// что сейчас стоит в слоте — с ним сравниваем
function hangarCur(d) {
  const cfg = hangarCfg(d);
  if (d.tab === 'plane') return planeDef(cfg.plane);
  if (d.tab === 'attack') return attackDef(cfg.attack);
  if (d.tab === 'super') return superDef(cfg.supers[d.slot]);
  return null;
}
function lockBadge(c, x, y, ch) {
  spr('ui_parts', 8, x + ch * 0.22, y + 2, Math.min(50, ch * 0.26));
  if (c.it.price) priceTag(c.it.price, x + 90, y - ch / 2 + 30, 22);
  else { ctx.save(); ctx.fillStyle = 'rgba(40,20,8,0.85)'; roundRect(x - 62, y - ch / 2 + 12, 124, 32, 14); ctx.fill(); ctx.restore(); text(lockInfo(c.kind, c.it), x, y - ch / 2 + 28, 21, '#ffd34d', { font: 'n' }); }
}
// полоска характеристики: v 0..1, подпись слева
function statBar(label, v, x, y, w, col) {
  text(label, x, y, 17, '#5a3a1a', { stroke: 0, align: 'left', font: 'n' });
  const bx = x + 104, bw = w - 104;
  ctx.fillStyle = 'rgba(60,35,15,0.25)'; roundRect(bx, y - 7, bw, 14, 7); ctx.fill();
  ctx.fillStyle = col || '#e8862a'; roundRect(bx, y - 7, Math.max(10, bw * clamp(v, 0, 1)), 14, 7); ctx.fill();
}
const PROP_RU = { homing: 'наводится', pierce: 'насквозь', area: 'по площади', long: 'далеко', rapid: 'быстро', guard: 'ловит пули', bounce: 'отскок' };
function chip(str, x, y, col) {
  TXT_MEASURE.font = '16px ' + FONT_N; const w = TXT_MEASURE.measureText(str).width + 18;
  ctx.fillStyle = col || 'rgba(194,65,12,0.85)'; roundRect(x, y - 13, w, 26, 13); ctx.fill();
  text(str, x + w / 2, y, 16, '#fff6df', { font: 'n', stroke: 0 });
  return w + 6;
}
let STATMAX = null;
function statMax() {
  if (STATMAX) return STATMAX;
  const A = CONTENT.attacks, S = CONTENT.supers;
  STATMAX = { dps1: Math.max(...A.map(a => a.dps1 || 1)), dpsN: Math.max(...A.map(a => a.dpsN || 1)),
    k: [0, 1, 2, 3].map(t => Math.max(1, ...S.filter(s => s.tier === t).map(s => s.k || 1))), dur: [0, 1, 2, 3].map(t => Math.max(1, ...S.filter(s => s.tier === t).map(s => s.dur || 1))),
    lives: 7, speed: 1.25, fire: 1.4 };
  return STATMAX;
}
// крупная строка: иконка, имя, уровень, сила со стрелкой сравнения, полоски, значки свойств
function itemRow(c, x, y, w, h, own, cur) {
  const it = c.it, L = x - w / 2, M = statMax();
  DARK_ICONS = !own;
  drawItemIcon(c.kind, it, L + 78, y - 6, c.kind === 'planes' ? 120 : 118);
  DARK_ICONS = false;
  if (!own) spr('ui_parts', 8, L + 120, y + 30, 46);
  const tx = L + 160;
  text(it.name, tx, y - h / 2 + 30, 25, own ? '#3b2210' : '#6a5a4a', { stroke: 0, align: 'left' });
  // уровень и сила
  const lv = it.lvl || 1;
  text('Ур. ' + lv, tx, y - h / 2 + 62, 19, '#7a3a1a', { stroke: 0, align: 'left', font: 'n' });
  for (let s = 0; s < 5; s++) spr('ui_parts', s < Math.ceil(lv / 2) ? 6 : 7, tx + 78 + s * 22, y - h / 2 + 62, 20);
  if (it.rating) {
    text('Сила ' + it.rating, x + w / 2 - 50, y - h / 2 + 32, 23, '#c2410c', { stroke: 0, align: 'right', font: 'n' });
    if (cur && cur.rating && cur.id !== it.id) {
      const dlt = it.rating / cur.rating - 1;
      if (Math.abs(dlt) >= 0.03) text((dlt > 0 ? '▲ +' : '▼ ') + Math.round(dlt * 100) + '%', x + w / 2 - 50, y - h / 2 + 62, 20, dlt > 0 ? '#1f9d3a' : '#d12a1a', { stroke: 0, align: 'right', font: 'n' });
      else text('= как ваше', x + w / 2 - 50, y - h / 2 + 62, 18, '#7a5a3a', { stroke: 0, align: 'right', font: 'n' });
    } else if (cur && cur.id === it.id) text('✓ стоит', x + w / 2 - 50, y - h / 2 + 62, 20, '#1f9d3a', { stroke: 0, align: 'right', font: 'n' });
  }
  const bw = w - 180, by = y - h / 2 + 90;
  if (c.kind === 'attacks') {
    statBar('Урон', it.dps1 / M.dps1, tx, by, bw * 0.5 - 8, '#d9472b');
    statBar('Скорость', Math.min(1, (it.rof || 1) / 20), tx + bw * 0.5, by, bw * 0.5 - 8, '#e8a02a');
    statBar('Площадь', Math.max(it.area || 0, (it.dpsN || 0) / M.dpsN), tx, by + 26, bw * 0.5 - 8, '#7b5cd6');
    statBar('Дальность', it.range || 0, tx + bw * 0.5, by + 26, bw * 0.5 - 8, '#2a8fbf');
    let px = tx; for (const pr of (it.props || [])) px += chip(PROP_RU[pr] || pr, px, by + 52);
  } else if (c.kind === 'supers') {
    statBar('Сила', it.k / M.k[it.tier], tx, by, bw * 0.5 - 8, '#d9472b');
    statBar('Время', it.dur / M.dur[it.tier], tx + bw * 0.5, by, bw * 0.5 - 8, '#2a8fbf');
    statBar('Заряд', ((it.chg || 1) - 0.8) / 1.0, tx, by + 26, bw * 0.5 - 8, '#e8a02a');
    chip(['', 'слабая', 'средняя', 'сильная'][it.tier], tx + bw * 0.5, by + 26, 'rgba(90,58,26,0.85)');
  } else if (c.kind === 'planes') {
    statBar('Жизни', planeLives(it) / M.lives, tx, by, bw * 0.5 - 8, '#d9472b');
    statBar('Скорость', (it.speed - 0.8) / (M.speed - 0.8), tx + bw * 0.5, by, bw * 0.5 - 8, '#2a8fbf');
    statBar('Огонь', (it.fire - 0.85) / (M.fire - 0.85), tx, by + 26, bw * 0.5 - 8, '#e8a02a');
    statBar('Броня', (it.armor || 0) / 0.3, tx + bw * 0.5, by + 26, bw * 0.5 - 8, '#8d99a6');
    let px = tx; px += chip(planeLives(it) + ' ♥', px, by + 52, 'rgba(209,42,26,0.85)');
    if (it.shield) px += chip('щит ' + it.shield + ' с', px, by + 52, 'rgba(42,143,191,0.85)');
    if (it.chg > 1) px += chip('заряд +' + Math.round((it.chg - 1) * 100) + '%', px, by + 52, 'rgba(232,160,42,0.9)');
  }
  if (!own) {
    if (it.price) priceTag(it.price, x + w / 2 - 62, by + 52, 22);
    else { ctx.save(); ctx.fillStyle = 'rgba(40,20,8,0.88)'; roundRect(x + w / 2 - 146, by + 36, 130, 32, 14); ctx.fill(); ctx.restore(); text(lockInfo(c.kind, it), x + w / 2 - 81, by + 52, 21, '#ffd34d', { font: 'n' }); }
  }
}
function classRu(c) { return { light: 'Лёгкий', medium: 'Средний', heavy: 'Тяжёлый', royal: 'Королевский', legend: 'Легенда' }[c] || c; }
function itemAbout(kind, it) {
  let s = it.about || '';
  if (kind === 'planes') s = classRu(it.cls) + ', ' + planeLives(it) + ' жизней. ' + s;
  if (kind === 'pilots' && it.help) s = (it.who ? it.who + '. ' : '') + 'Помощь другу: ' + it.help.name + ' — ' + it.help.about;
  if (!isOwned(kind, it)) s += it.price ? ' Цена ' + it.price + ' $.' : it.unlock ? ' Откроется в туре ' + it.unlock + '.' : '';
  return s;
}
function drawItemIcon(kind, it, x, y, size) {
  if (kind === 'planes') spr(it.fly, Math.floor(SCENE.t * 14) % 4, x, y, size * 1.15);
  else if (kind === 'pilots') pilotPortrait(it.id, x, y, size * 1.1);
  else if (kind === 'attacks') attackIcon(it, x, y, size * 0.9);
  else superIcon(it, x, y, size * 0.9);
}
function tapHangar(id, soft_) {
  const d = SCENE.data, cfg = hangarCfg(d);
  if (id && id.startsWith('tab_')) { d.tab = id.slice(4); d.scroll = 0; d.info = null; d.infoKind = null; sfx('whoosh'); }
  if (id && id.startsWith('slot')) { d.tab = 'super'; d.slot = +id.slice(4); d.scroll = 0; sfx('whoosh'); }
  if (id === 'who') { d.who = d.who ? 0 : 1; d.preview = null; }
  if (id === 'sort') { d.sort = d.sort === 'power' ? null : 'power'; d.scroll = 0; sfx('whoosh'); }
  if (id === 'only') { d.only = d.only === 'open' ? null : 'open'; d.scroll = 0; sfx('whoosh'); }
  if (id === 'shop') go('shop', { back: 'hangar', hd: d });
  if (id === 'back') { saveGame(); if (d.back === 'map') go('map', d.mapData || {}); else go(d.back || 'title'); }
  if (soft_ && id && id.startsWith('it:')) {
    const [, kind, iid] = id.split(':'), it = DEF[kind][iid];
    d.info = iid; d.infoKind = kind;
    SAVE.newItems = SAVE.newItems.filter(x => x !== kind + ':' + iid);
    if (kind === 'planes') d.preview = iid;
    if (!isOwned(kind, it)) { sfx('clank'); if (it.price) go('shop', { back: 'hangar', hd: d, focus: kind + ':' + iid }); return; }
    if (kind === 'pilots') cfg.pilot = iid;
    if (kind === 'planes') cfg.plane = iid;
    if (kind === 'attacks') cfg.attack = iid;
    if (kind === 'supers') cfg.supers[d.slot] = iid;
    saveGame(); sfx('powerup', { vol: 0.6 });
    if (kind === 'pilots') sfx('voice_power', { who: iid });
  }
}

// ---------- магазин ----------
function shopItems() {
  const out = [];
  for (const k of ['planes', 'pilots', 'attacks', 'supers']) for (const it of CONTENT[k]) if (it.price) out.push({ kind: k, it });
  out.sort((a, b) => (a.kind === 'planes' ? 0 : 1) - (b.kind === 'planes' ? 0 : 1) || b.it.price - a.it.price);
  return out;
}
function drawShop() {
  const d = SCENE.data;
  drawCover(IMAGES.shop || IMAGES.hangar, 0.35);
  text('Магазин', W / 2, 50, 52, '#ffd34d');
  const items = shopItems();
  const top = 100, bottom = H - 130;
  const hOf = c => c.kind === 'planes' ? 420 : 170;
  let total = 0; for (const c of items) total += hOf(c);
  if (d.focus && !d.focused) { d.focused = true; let y = 0; for (const c of items) { if (c.kind + ':' + c.it.id === d.focus) break; y += hOf(c); } d.scroll = y; }
  const sc = scrollUpdate(d, total - (bottom - top));
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, bottom - top); ctx.clip();
  let y = top - sc;
  const t = SCENE.t;
  for (const c of items) {
    const h = hOf(c), cy = y + h / 2;
    y += h;
    if (cy < top - h || cy > bottom + h) continue;
    const own = isOwned(c.kind, c.it), lux = c.it.price;
    card(W / 2, cy, W - 30, h - 14, d.focus === c.kind + ':' + c.it.id, false);
    if (c.kind === 'planes') {
      // витрина: чем дороже, тем богаче сияние
      if (lux >= 1000) { spr('fx_engine', 12 + Math.floor(t * 10) % 4, W / 2 - 120, cy - 10, 420, { alpha: 0.55, rot: t }); spr('fx_engine', 12 + Math.floor(t * 10 + 2) % 4, W / 2 - 120, cy - 10, 300, { alpha: 0.5, rot: -t * 1.5 }); }
      else if (lux >= 35) spr('fx_engine', 12 + Math.floor(t * 8) % 4, W / 2 - 120, cy - 10, 360, { alpha: 0.4, rot: t * 0.6 });
      const bank = Math.sin(t * 0.9 + lux);
      const fr = Math.abs(bank) > 0.8 ? { k: c.it.moves, i: 0 } : { k: c.it.fly, i: Math.floor(t * 14) % 4 };
      spr(fr.k, fr.i, W / 2 - 120, cy - 10 + Math.sin(t * 2.4) * 8, 300, { flip: bank > 0 && fr.k === c.it.moves });
      if (lux >= 35) for (let i = 0; i < (lux >= 1000 ? 5 : 3); i++) spr('fx_small', Math.floor(t * 12 + i) % 4, W / 2 - 120 + Math.cos(t * 1.5 + i * 2) * 150, cy - 10 + Math.sin(t * 2 + i * 1.3) * 110, 40, { rot: t * 4 });
      text(c.it.name, W / 2 + 160, cy - 140, 36, lux >= 1000 ? '#ff7ab8' : lux >= 35 ? '#ffd34d' : '#9fe3ff');
      text(classRu(c.it.cls) + ' · ' + planeLives(c.it) + ' ♥' + (c.it.rating ? ' · Сила ' + c.it.rating : ''), W / 2 + 145, cy - 95, 21, '#3b2210', { stroke: 0, font: 'n' });
      wrapText(c.it.about || '', W / 2 + 160, cy - 50, 21, 300, '#5a3a1a', 25, { stroke: 0 });
      if (own) text('Ваш! ✓', W / 2 + 160, cy + 140, 36, '#2a8a3a', { stroke: 0 });
      else { button('buy:' + c.kind + ':' + c.it.id, W / 2 + 160, cy + 140, 260, 86, 'Купить ' + lux + ' $', { size: 32 }); }
    } else {
      drawItemIcon(c.kind, c.it, 100, cy, 110);
      text(c.it.name, 200, cy - 45, 28, '#c2410c', { stroke: 0, align: 'left' });
      if (c.it.rating) text('Ур. ' + (c.it.lvl || 1) + ' · Сила ' + c.it.rating, W - 40, cy - 45, 20, '#7a3a1a', { stroke: 0, align: 'right', font: 'n' });
      wrapText(itemAboutShort(c.kind, c.it), 200 + 175, cy - 5, 20, 350, '#5a3a1a', 24, { stroke: 0 });
      if (own) text('✓', W - 80, cy, 44, '#2a8a3a', { stroke: 0 });
      else button('buy:' + c.kind + ':' + c.it.id, W - 100, cy + 40, 150, 64, lux + ' $', { size: 28 });
    }
  }
  ctx.restore();
  panel(W / 2, H - 70, W - 30, 110);
  text('Монеты: ' + SAVE.coins, W / 2 + 60, H - 70, 30, '#3b2210', { stroke: 0, font: 'n' });
  button('back', 60, H - 70, 90, 90, null, { icon: 8 });
  if (d.buy) drawBuyBox(d);
}
function itemAboutShort(kind, it) {
  if (kind === 'supers') return ['', 'Слабая', 'Средняя', 'Сильная'][it.tier] + ' суперспособность. ' + (it.about || '');
  if (kind === 'attacks') return 'Атака. ' + (it.about || '');
  if (kind === 'pilots') return (it.who || 'Пилот') + '. Помощь: ' + (it.help ? it.help.name : '');
  return it.about || '';
}
function drawBuyBox(d) {
  const [kind, id] = d.buy, it = DEF[kind][id];
  ctx.fillStyle = 'rgba(20,10,4,0.7)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2, H / 2, 620, 560);
  drawItemIcon(kind, it, W / 2, H / 2 - 140, 170);
  text(it.name, W / 2, H / 2 - 20, 38, '#c2410c', { stroke: 0 });
  wrapText('Покупки откроются после выхода в Google Play. Цена: ' + it.price + ' $.', W / 2, H / 2 + 45, 28, 520, '#3b2210', 34, { stroke: 0 });
  if (QS.get('dev')) button('devgrant', W / 2, H / 2 + 160, 360, 84, 'Отладка: выдать', { size: 30 });
  button('buyok', W / 2, H / 2 + (QS.get('dev') ? 245 : 190), 260, 84, 'Понятно', { size: 34 });
}
function tapShop(id) {
  const d = SCENE.data;
  if (d.buy) {
    if (id === 'devgrant') { grant(d.buy[0], d.buy[1]); saveGame(); sfx('powerup'); d.buy = null; }
    else if (id === 'buyok') d.buy = null;
    return;
  }
  if (id && id.startsWith('buy:')) { const [, k, i] = id.split(':'); d.buy = [k, i]; sfx('select'); }
  if (id === 'back') { if (d.back === 'hangar') { const hd = d.hd || {}; go('hangar', hd); SCENE.data = Object.assign(hd, {}); } else go(d.back || 'title'); }
}

// ---------- таблица сложности (для нас и для любопытных) ----------
function drawDiff() {
  const d = SCENE.data;
  drawCover(IMAGES.cover, 0.6, 0.6);
  text('Сложность', W / 2, 50, 50, '#ffd34d');
  const top = 100, bottom = H - 150, rh = 64;
  const sc = scrollUpdate(d, CONTENT.diff.length * rh + 60 - (bottom - top));
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, bottom - top); ctx.clip();
  text('ур.   название          враги  стрельба  пули  боссы', W / 2, top + 24 - sc, 20, '#fff3d6', { font: 'n' });
  CONTENT.diff.forEach((D, i) => {
    const y = top + 70 + i * rh - sc;
    const on = SAVE.diff === D.lv, open = D.lv <= maxDiff();
    if (on) { ctx.fillStyle = 'rgba(255,178,62,0.35)'; ctx.fillRect(10, y - rh / 2 + 4, W - 20, rh - 8); }
    text('' + D.lv, 40, y, 26, open ? '#fff3d6' : '#9a8a70', { font: 'n' });
    text(D.name, 70, y, 24, open ? '#ffd34d' : '#9a8a70', { align: 'left' });
    [D.hp, D.fire, D.bspeed, D.boss].forEach((v, k) => text('×' + v.toFixed(2), 330 + k * 100, y, 22, '#fff3d6', { font: 'n' }));
    soft('d' + D.lv, W / 2, y, W - 20, rh - 6);
  });
  ctx.restore();
  button('adapt', W / 2 + 90, H - 70, 400, 84, 'Сама: ' + (SAVE.adaptOn ? 'вкл, ур. ' + SAVE.skill : 'выкл'), { size: 26 });
  button('back', 60, H - 70, 90, 90, null, { icon: 8 });
}
function tapDiff(id, soft_) {
  const d = SCENE.data;
  if (soft_ && id && id[0] === 'd') { const lv = +id.slice(1); if (lv <= maxDiff() || QS.get('dev')) { SAVE.diff = lv; SAVE.skill = lv; saveGame(); sfx('select'); } else { sfx('clank'); popMsg('Откроется дальше по карте'); } }
  if (id === 'adapt') { SAVE.adaptOn = !SAVE.adaptOn; saveGame(); }
  if (id === 'back') go(d.back || 'settings', d.backData || {});
}
