'use strict';
// Облачные асы — экраны, интерфейс и главный цикл.

let SCENE = { name: 'loading', t: 0, data: {} };
let LOAD_P = 0;
function go(name, data) {
  SCENE = { name, t: 0, data: data || {} };
  STATS.log.push({ scene: name, at: +(performance.now() / 1000).toFixed(1) });
  if (['title', 'map', 'hangar', 'settings', 'credits', 'shop', 'diff'].includes(name)) { playMusic('mus_menu'); engineStop(); }
  SOFT = []; INPUT.wheel = 0;
}

// фон-картинка «по ширине», с обрезкой по высоте
function drawCover(img, dim, oy) {
  if (!img) { ctx.fillStyle = '#9fd3e8'; ctx.fillRect(0, 0, W, H); return; }
  // запекается один раз на экран: масштаб большой картинки + затемнение каждый кадр — главный тормоз меню на телефоне
  if (!img._bid) img._bid = 'img' + (drawCover.n = (drawCover.n || 0) + 1);
  const c = baked('cover' + img._bid + ':' + (dim || 0) + ':' + oy + ':' + H, W, H, g => {
    const s = Math.max(W / img.width, H / img.height);
    const w = img.width * s, h = img.height * s;
    g.drawImage(img, (W - w) / 2, (H - h) * (oy === undefined ? 0.5 : oy), w, h);
    if (dim) { g.fillStyle = 'rgba(30,15,5,' + dim + ')'; g.fillRect(0, 0, W, H); }
    return true;
  });
  blit(c, 0, 0, W, H);
}

// ---------------- загрузка ----------------
function drawLoading() {
  ctx.fillStyle = '#f6d98a'; ctx.fillRect(0, 0, W, H);
  text('Облачные асы', W / 2, H * 0.4, 72, '#e2432a');
  ctx.fillStyle = '#3b2210'; roundRect(W / 2 - 220, H * 0.52, 440, 34, 16); ctx.fill();
  ctx.fillStyle = '#ffb23e'; roundRect(W / 2 - 214, H * 0.52 + 6, 428 * LOAD_P, 22, 11); ctx.fill();
  text('Заводим моторы…', W / 2, H * 0.52 + 80, 34, '#3b2210', { stroke: 0 });
}

// ---------------- главное меню ----------------
function drawTitle() {
  const t = SCENE.t;
  drawCover(IMAGES.cover, 0, 0.6);
  const lf = frameOf('logo_title', 0);
  const bob = Math.sin(t * 2) * 6;
  if (lf) spr('logo_title', 0, W / 2, H * 0.17 + bob, 300, { rot: Math.sin(t * 1.3) * 0.02 });
  else text('Облачные асы', W / 2, H * 0.17, 80, '#e2432a');
  const by = H - 380;
  button('play', W / 2, by, 380, 120, 'Играть!', { size: 54 });
  button('hangar', W / 2 - 135, by + 135, 250, 96, 'Ангар');
  button('shop', W / 2 + 135, by + 135, 250, 96, 'Магазин');
  const modes = ['Один', 'С другом-ботом', 'Вдвоём на экране'];
  button('coop', W / 2, by + 245, 420, 84, modes[SAVE.coop], { size: 32 });
  button('settings', 70, H - 60, 90, 90, null, { icon: 5 });
  button('credits', W - 70, H - 60, 90, 90, null, { icon: 15 });
  text('Тур ' + Math.min(300, SAVE.tour) + ' из 300', W / 2, H - 50, 24, '#fff3c4', { font: 'n' });
}
function tapTitle(id) {
  if (id === 'play') { if (!SAVE.seenStory) go('story', { page: 0, panel: 0, next: 'map' }); else go('map'); }
  if (id === 'hangar') go('hangar', { back: 'title' });
  if (id === 'shop') go('shop', { back: 'title' });
  if (id === 'coop') { SAVE.coop = (SAVE.coop + 1) % 3; saveGame(); }
  if (id === 'settings') go('settings', { back: 'title' });
  if (id === 'credits') go('credits', { back: 'title' });
}

// ---------------- комикс ----------------
function drawStory() {
  const d = SCENE.data, page = STORY[d.page];
  const img = IMAGES[page.img];
  ctx.fillStyle = '#2a1a0e'; ctx.fillRect(0, 0, W, H);
  const capH = 260;
  if (img) {
    const s = Math.min(W / img.width, (H - capH) / img.height);
    const w = img.width * s, h = img.height * s, x = (W - w) / 2, y = 10;
    ctx.drawImage(img, x, y, w, h);
    // приглушаем ещё не открытые панели
    for (let i = d.panel + 1; i < 3; i++) { ctx.fillStyle = 'rgba(20,10,4,0.82)'; ctx.fillRect(x, y + h * i / 3, w, h / 3 + 1); }
    // подсветка текущей
    const a = Math.min(1, SCENE.t * 3);
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 6;
    ctx.strokeRect(x + 3, y + h * d.panel / 3 + 3, w - 6, h / 3 - 6); ctx.restore();
  }
  panel(W / 2, H - capH / 2 - 10, W - 40, capH - 30);
  wrapText(page.caps[d.panel], W / 2, H - capH + 60, 36, W - 120, '#3b2210', 44, { stroke: 0 });
  text('нажмите, чтобы продолжить', W / 2, H - 82, 22, '#7a5a3a', { stroke: 0, alpha: 0.5 + 0.5 * Math.sin(SCENE.t * 4) });
  button('skip', W - 90, 50, 150, 60, 'Пропустить', { size: 24 });
}
function tapStory(id) {
  const d = SCENE.data;
  if (id === 'skip') { SAVE.seenStory = true; saveGame(); go(d.next || 'map'); return; }
  sfx('page');
  d.panel++;
  SCENE.t = 0;
  if (d.panel >= 3) { d.panel = 0; d.page++; if (d.page >= STORY.length) { SAVE.seenStory = true; saveGame(); go(d.next || 'map'); } }
}

// ---------------- настройки и титры ----------------
function drawSettings() {
  drawCover(IMAGES.cover, 0.55, 0.6);
  panel(W / 2, H / 2, 620, 700);
  text('Настройки', W / 2, H / 2 - 280, 52, '#e2432a');
  const rows = [['Музыка', 'music'], ['Звуки', 'sfx']];
  rows.forEach(([n, k], i) => {
    const y = H / 2 - 150 + i * 150;
    text(n, W / 2, y - 45, 38, '#3b2210', { stroke: 0 });
    button(k + '-', W / 2 - 200, y + 20, 90, 90, '−', { round: true, size: 54 });
    button(k + '+', W / 2 + 200, y + 20, 90, 90, '+', { round: true, size: 54 });
    ctx.fillStyle = '#3b2210'; roundRect(W / 2 - 130, y + 8, 260, 26, 13); ctx.fill();
    ctx.fillStyle = '#ffb23e'; roundRect(W / 2 - 126, y + 12, 252 * SAVE[k], 18, 9); ctx.fill();
  });
  button('testopen', W / 2, H / 2 + 80, 480, 84, 'Тест: всё открыто — ' + (SAVE.testOpen ? 'да' : 'нет'), { size: 30 });
  if (QS.get('dev')) button('diff', W / 2, H / 2 - 290, 300, 60, 'Сложность (dev)', { size: 24 });
  button('reset', W / 2, H / 2 + 180, 380, 84, SCENE.data.confirm ? 'Точно сбросить?' : 'Сбросить прогресс', { size: 30 });
  button('back', W / 2, H / 2 + 280, 300, 100, 'Готово', { size: 44 });
}
function tapSettings(id) {
  const d = SCENE.data;
  for (const k of ['music', 'sfx']) {
    if (id === k + '-') SAVE[k] = Math.max(0, Math.round((SAVE[k] - 0.1) * 10) / 10);
    if (id === k + '+') SAVE[k] = Math.min(1, Math.round((SAVE[k] + 0.1) * 10) / 10);
    if (id && id.startsWith(k)) { applyVolumes(); saveGame(); sfx('click'); }
  }
  if (id === 'reset') {
    if (!d.confirm) d.confirm = true;
    else { const keep = { music: SAVE.music, sfx: SAVE.sfx, owned: SAVE.owned }; Object.assign(SAVE, SAVE_DEF(), keep, { migrated: true }); saveGame(); d.confirm = false; sfx('poof'); }
  }
  if (id === 'diff') go('diff', { back: 'settings', backData: d });
  if (id === 'testopen') { SAVE.testOpen = !SAVE.testOpen; ALL_OPEN = QS.get('dev') === 'all' || SAVE.testOpen; saveGame(); sfx('powerup'); popMsg(SAVE.testOpen ? 'Для теста открыто всё: миры, туры, самолёты, оружие' : 'Замки снова на месте'); }
  if (id === 'back') { if (d.fromPause) { SCENE = d.fromPause; } else go(d.back || 'title'); }
}
const CREDITS = [
  'ОБЛАЧНЫЕ АСЫ — 100 миров, 300 туров',
  '',
  'Идея и заказ — Создатель',
  'Код и сборка — Клауди',
  'Вся графика — ChatGPT (6.2 Astra Pro) на Маке',
  '',
  'Музыка: Kevin MacLeod (incompetech.com)',
  '«Hep Cats», «The Show Must Be Go», «Hot Swing»,',
  '«Maple Leaf Rag», «DarxieLand», «Sweeter Vermouth»',
  'Лицензия Creative Commons BY 4.0',
  '',
  'Звуки: Kenney.nl (CC0), Mixkit (Free License),',
  'OpenGameArt: Joe DeShon, copyc4t, dklon,',
  'AntumDeluge, jakobthiesen (CC BY 3.0) и CC0',
  'Голоса: Microsoft Edge TTS',
  'Шрифты: Lobster, Russo One (SIL OFL)'
];
function drawCredits() {
  drawCover(IMAGES.cover, 0.65, 0.6);
  CREDITS.forEach((l, i) => text(l, W / 2, 150 + i * 50, i === 0 ? 40 : 28, i === 0 ? '#ffd34d' : '#fff3d6'));
  button('back', W / 2, H - 110, 300, 100, 'Назад', { size: 44 });
}

// ---------------- игра ----------------
// загрузка мира по требованию: атлас wNNN.json; остальные миры выгружаются (память телефона)
let LOADW = null;
async function ensureWorld(n) {
  for (const g of Object.keys(ATLAS.groups)) if (/^w\d{3}$/.test(g) && g !== wkey(n) && g !== 'w001') unloadGroup(g);
  if (!ATLAS.groups.w001) await loadGroup('w001', 'w001.json');
  if (n > 1) await loadGroup(wkey(n), wkey(n) + '.json', p => { if (LOADW) LOADW.p = p * 0.5; });
}
async function startTour(num, opts) {
  num = clamp(num, 1, 300);
  LOADW = { num, p: 0 }; go('loadw', { num });
  await ensureWorld(tourWorld(num));
  try { await loadBossVoices(worldOf(tourWorld(num)).tours.map(t => t.boss.id)); } catch (e) { }
  SAVE.plays++; saveGame();
  const o = Object.assign({}, opts || {});
  if (QS.get('pilot')) o.pilot = QS.get('pilot');
  if (QS.get('plane')) o.plane = QS.get('plane');
  if (QS.get('attack')) o.attack = QS.get('attack');
  if (QS.get('supers')) o.supers = QS.get('supers').split(',');
  if (QS.get('diff')) o.diff = +QS.get('diff');
  if (QS.get('coop') !== null) o.coop = +QS.get('coop');
  if (!o.supers && !SAVE.supers.some(x => x)) { SAVE.supers = defaultSupers(); SAVE.p2.supers = defaultSupers(); saveGame(); }
  newGame(num, o);
  await warmTour();
  LOADW = null;
  if (QS.get('power')) for (const p of G.players) p.power = +QS.get('power');
  if (QS.get('god')) for (const p of G.players) p.lives = 99;
  if (QS.get('charge')) for (const p of G.players) p.charge = [1, 1, 1];
  go('play');
}
// прогрев: кадры врагов, босса, самолётов, пуль, бонусов и HUD нужных размеров — пока на экране «Летим…»
async function warmTour() {
  const jobs = [];
  const add = (key, n, size, from) => { for (let i = from || 0; i < (from || 0) + n; i++) jobs.push([key, i, size]); };
  for (const d of Object.values(G.edefs)) add(d.key, 8, d.size);
  const bk = G.bossKey === 'gen' ? genBossDef() : BOSSES[G.bossKey];
  if (bk) for (const ph of bk.phases) add(ph.key, ph.key === bk.phases[0].key && G.bossKey === 'gen' ? nFrames(ph.key) : 4, ph.size);
  if (G.bossKey === 'goose') add('goose_moves', 6, 270);
  if (G.bossKey === 'baron') add('boss_extra', 6, 330);
  for (const p of G.players) { add(p.Pl.fly, 4, PLAYER_SIZE * (p.Pl.scale || 1)); add(p.Pl.moves, 6, PLAYER_SIZE * (p.Pl.scale || 1)); const ps = projSpr(p.A); add(ps[0], ps[2], p.A.size || 38, ps[1]); }
  for (const p of G.players) for (const S of p.supers) { if (!S) continue; const fs = superFxSpr(S); if (fs) add(fs[0], fs[2], 200, fs[1]); }
  for (const e of Object.values(EBUL)) add(e.sheet || 'shots_enemy', e.n || 2, e.size, e.f);
  add('pickups', 8, 40); add('pickups', 8, 62);
  add('ui_icons', 16, 36); add('ui_icons', 1, 80); add('ui_parts', 10, 26);
  add('fx_explosion', 8, 140); add('fx_small', 16, 46); add('fx_engine', 16, 32);
  add(G.lv.obj, nFrames(G.lv.obj), 200); add(G.lv.clouds, Math.min(5, nFrames(G.lv.clouds)), 220);
  let t0 = performance.now();
  for (let j = 0; j < jobs.length; j++) {
    try { warmSpr(jobs[j][0], jobs[j][1], jobs[j][2]); } catch (e) { }
    if (LOADW) LOADW.p = 0.5 + 0.5 * j / jobs.length;
    if (performance.now() - t0 > 12) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
  }
}
function startLevel(i, opts) { return startTour(i + 1, opts); }   // старое имя (автопрогоны)
function drawLoadW() {
  const n = tourWorld(SCENE.data.num || 1), Wd = worldOf(n);
  drawCover(IMAGES.cover, 0.55, 0.6);
  text('Мир ' + n, W / 2, H * 0.38, 44, '#fff3d6');
  text(Wd.name, W / 2, H * 0.38 + 64, 56, '#ffd34d');
  ctx.fillStyle = '#3b2210'; roundRect(W / 2 - 220, H * 0.55, 440, 34, 16); ctx.fill();
  ctx.fillStyle = '#ffb23e'; roundRect(W / 2 - 214, H * 0.55 + 6, 428 * (LOADW ? LOADW.p : 1), 22, 11); ctx.fill();
  text('Летим…', W / 2, H * 0.55 + 80, 32, '#fff3d6');
}
// кнопки суперов одного игрока: сильная внизу, над ней средняя и слабая
function superButtons(p, sx, side) {
  const sizes = [70, 82, 100], ys = [H - 300, H - 205, H - 96];
  for (let s = 0; s < 3; s++) {
    const S = p.supers[s]; if (!S) continue;
    const r = sizes[s] / 2, y = ys[s], full = p.charge[s] >= 1, x = sx + side * (2 - s) * 8;
    ctx.save();
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(40,20,8,0.7)';
    ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = full ? ['#c8f0ff', '#ffe14d', '#ff7ab8'][s] : '#ffa31a';
    ctx.beginPath(); ctx.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.charge[s]); ctx.stroke();
    ctx.restore();
    const k = full ? 1 + Math.sin(G.t * 8 + s) * 0.06 : 1;
    button('sup' + p.idx + s, x, y, sizes[s] * k, sizes[s] * k, null, { round: true });
    superIcon(S, x, y, sizes[s] * 0.72 * k);
    if (!full) { ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  }
  if (G.players.length > 1) {
    const y = H - 390, x = sx, ready = p.helpCd <= 0;
    button('help' + p.idx, x, y, 84, 84, null, { round: true, dim: !ready });
    text('SOS', x, y, 26, ready ? '#fff3d6' : '#9a8a70', { font: 'n' });
    if (!ready) text('' + Math.ceil(p.helpCd), x, y + 54, 22, '#fff3d6', { font: 'n' });
  }
}
function drawHud() {
  const p = G.player;
  const barW = 380, bx = W / 2, by = 64;
  let prog, label;
  if (G.boss) {
    const b = G.boss;
    const ph = b.def.phases.length;
    prog = b.state === 'enter' ? Math.min(1, b.stateT / 2) : Math.max(0, b.hp / b.maxHp);
    label = b.def.name + (b.R && b.R.ph.length > 1 ? ' · фаза ' + (b.rph + 1) + '/' + b.R.ph.length : ph > 1 ? ' · ' + (b.phase + 1) + '/' + ph : '');
  } else {
    const n = G.waves.length;
    prog = Math.max(0, G.wave + 1) / n;
    label = 'Волна ' + Math.max(1, G.wave + 1) + '/' + n;
  }
  text(label, bx, by - 34, Math.min(30, Math.floor(30 * 26 / Math.max(26, label.length))), '#fff3d6');
  ctx.fillStyle = 'rgba(40,20,8,0.85)'; roundRect(bx - barW / 2 + 8, by - 10, barW - 16, 26, 12); ctx.fill();
  ctx.fillStyle = G.boss ? (G.boss.anger ? '#ff3c2a' : '#d6336c') : '#ffa31a'; roundRect(bx - barW / 2 + 12, by - 6, (barW - 24) * prog, 18, 9); ctx.fill();
  const fb = frameOf('ui_parts', 4);
  if (fb && ATLAS.pages[fb.p]) { const c = baked('hudbar' + barW, barW + 28, 58, g => { g.drawImage(ATLAS.pages[fb.p], fb.x, fb.y, fb.w, fb.h, 0, 0, barW + 28, 58); return true; }); blit(c, bx - barW / 2 - 14, by - 26, barW + 28, 58); }
  const mult = 1 + Math.floor(G.combo / 4);
  if (mult > 1) text('×' + Math.min(mult, 12), bx + barW / 2 + 42, by + 2, 36, '#ffd34d', { font: 'n' });
  spr('ui_icons', 11, 40, 50, 50);
  const tt = Math.floor(G.t);
  text(Math.floor(tt / 60) + ':' + ('0' + tt % 60).slice(-2), 98, 52, 30, '#fff3d6', { font: 'n' });
  // жизни: по строке на игрока
  G.players.forEach((q, i) => {
    const y = 104 + i * 42;
    if (G.players.length > 1) text('' + (i + 1), 20, y, 22, i ? '#9fe3ff' : '#ffd34d', { font: 'n' });
    for (let k = 0; k < Math.min(q.lives, 8); k++) spr('ui_icons', 9, (G.players.length > 1 ? 50 : 34) + k * 36, y, 36);
  });
  const cy = 104 + G.players.length * 42;
  spr('ui_icons', 10, 34, cy, 34);
  text('' + G.coins, 62, cy + 2, 26, '#ffe27a', { font: 'n', align: 'left' });
  text('' + G.score, W - 30, 116, 30, '#fff3d6', { font: 'n', align: 'right' });
  if (QS.get('dev')) text('Сл. ' + G.D.lv, W - 30, 150, 22, '#ffd34d', { font: 'n', align: 'right' });
  button('pause', W - 56, 52, 80, 80, null, { icon: 0 });
  superButtons(G.players[0], W - 70, 1);
  if (G.players.length > 1 && G.players[1].ctrl === 'touch') superButtons(G.players[1], 70, -1);
  for (let i = 0; i < 4; i++) spr('ui_parts', i < p.power ? 6 : 7, W / 2 - 45 + i * 30, H - 30, 26);
  if (G.state === 'intro') {
    const a = Math.min(1, G.stateT * 2) * Math.min(1, (2.2 - G.stateT) * 2);
    text(G.checkpoint ? 'Снова к боссу!' : 'Мир ' + G.T.n + ' · Тур ' + G.num, W / 2, H * 0.33, 42, '#fff3d6', { alpha: a });
    text(G.lv.name, W / 2, H * 0.33 + 64, 60, '#ffd34d', { alpha: a });
    if (!G.checkpoint && G.lv.intro) wrapText(G.lv.intro, W / 2, H * 0.33 + 140, 30, 600, '#fff3d6', 38, { alpha: a });
    if (G.mech && G.mech.ru) text(G.mech.ru, W / 2, H * 0.33 + 250, 30, '#9fe3ff', { alpha: a });
  }
  if (G.state === 'waveGap' && G.wave >= 0) {
    const a = Math.min(1, G.stateT * 3);
    text('Волна ' + (G.wave + 2) + '!', W / 2, H * 0.4, 56, '#fff3d6', { alpha: a * (1 - G.stateT / 0.9) });
  }
  if (G.state === 'bossIntro' && G.boss) {
    const a = Math.min(1, G.boss.stateT * 2);
    if (Math.floor(G.t * 4) % 2) text('ВНИМАНИЕ!', W / 2, H * 0.45, 70, '#ff5a3c', { alpha: a });
    text(G.boss.def.title + ': ' + G.boss.def.name, W / 2, H * 0.45 + 80, 40, '#fff3d6', { alpha: a });
  }
  if (G.state === 'clear') {
    const a = Math.min(1, G.stateT * 2);
    text('Тур пройден!', W / 2, H * 0.38, 64, '#ffd34d', { alpha: a });
  }
  if (G.state === 'dead') text('Сбиты!', W / 2, H * 0.4, 80, '#ff5a3c', { alpha: Math.min(1, G.stateT * 2) });
}
function drawPause() {
  ctx.fillStyle = 'rgba(20,10,4,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2, H / 2, 560, 760);
  text('Пауза', W / 2, H / 2 - 300, 60, '#e2432a');
  button('resume', W / 2, H / 2 - 170, 380, 110, 'Продолжить', { size: 44 });
  button('restart', W / 2, H / 2 - 40, 380, 100, 'Заново', { size: 40 });
  button('music', W / 2 - 90, H / 2 + 90, 100, 100, null, { icon: SAVE.music > 0 ? 2 : 4 });
  button('sound', W / 2 + 90, H / 2 + 90, 100, 100, null, { icon: SAVE.sfx > 0 ? 3 : 4 });
  button('tomap', W / 2, H / 2 + 230, 380, 100, 'На карту', { size: 40 });
}
function tapPlay(id) {
  if (G.paused) {
    if (id === 'resume') { G.paused = false; if (AUDIO.ctx) AUDIO.ctx.resume(); sfx('click'); }
    if (id === 'restart') { G.paused = false; startTour(G.num); }
    if (id === 'music') { SAVE.music = SAVE.music > 0 ? 0 : 0.7; applyVolumes(); saveGame(); }
    if (id === 'sound') { SAVE.sfx = SAVE.sfx > 0 ? 0 : 0.9; applyVolumes(); saveGame(); }
    if (id === 'tomap') { G = null; engineStop(); go('map'); }
    return;
  }
  if (id === 'pause') { G.paused = true; engineSet(1, 0); sfx('click'); }
  if (id && id.startsWith('sup')) trySuper(G.players[+id[3]], +id[4]);
  if (id && id.startsWith('help')) tryHelp(G.players[+id[4]]);
}

// ---------------- итоги ----------------
function onLevelEnd(win) {
  engineStop();
  const num = G.num;
  const r = {
    win, li: G.li, num, score: G.score, coins: Math.round(G.coins * G.D.reward), kills: G.kills, spawned: G.spawned, hits: G.hits,
    combo: G.maxCombo, time: G.t, stars: 0, boss: !!G.boss || G.wave >= G.waves.length, pilot: G.player.pilotId, plane: G.player.Pl.id,
    events: G.events.slice(-60), allEvents: G.events.slice(), supers: G.superUsed, pickups: G.pickupsGot, diff: G.D.lv, adapt: G.D.lv,
    coop: G.coopMode, nWaves: G.waves.length
  };
  if (win) {
    const ratio = G.kills / Math.max(1, G.spawned);
    r.stars = 1 + (ratio >= 0.7 ? 1 : 0) + (G.hits <= 1 ? 1 : 0);
    SAVE.stars[num] = Math.max(SAVE.stars[num] || 0, r.stars);
    SAVE.best[num] = Math.max(SAVE.best[num] || 0, G.score);
    SAVE.coins += r.coins; SAVE.wins++;
    if (num >= SAVE.tour) {
      // первое прохождение: награда тура
      const rw = CONTENT.rewards[num - 1];
      if (rw) {
        r.reward = rw;
        if (rw.kind === 'coins') SAVE.coins += rw.coins;
        else grant({ attack: 'attacks', super: 'supers', plane: 'planes', pilot: 'pilots' }[rw.kind], rw.id);
      }
      SAVE.tour = Math.min(301, num + 1);
    }
    if (num === 300) SAVE.won = true;
    adaptSkill(true, G.hits, num);
    saveGame();
    playMusic('mus_win');
  } else {
    SAVE.deaths++;
    adaptSkill(false, G.hits, num);
    saveGame();
    sfx('lose');
    stopMusic();
  }
  r.adaptAfter = SAVE.skill;
  STATS.runs.push(r);
  go('results', r);
}
// невидимая сложность: растёт после побед (чистая победа — быстрее), падает после гибелей (серия — сильнее).
// Растёт, пока игрок не начнёт погибать, — и держит его на грани. Игрок её не видит.
function adaptSkill(win, hits, num) {
  if (!SAVE.adaptOn) return;
  const s0 = SAVE.skill;
  if (win) {
    SAVE.loseStreak = 0; SAVE.winStreak = (SAVE.winStreak || 0) + 1;
    SAVE.skill += hits === 0 ? TUNE.skillWinClean : hits <= 1 ? TUNE.skillWinClean * 0.75 : hits <= 3 ? TUNE.skillWinClean * 0.45 : TUNE.skillWinClean * 0.15;
  } else {
    SAVE.winStreak = 0; SAVE.loseStreak = (SAVE.loseStreak || 0) + 1;
    SAVE.skill -= TUNE.skillLose * (1 + 0.5 * Math.min(2, SAVE.loseStreak - 1));
  }
  SAVE.skill = Math.round(clamp(SAVE.skill, TUNE.skillMin, TUNE.skillMax) * 100) / 100;
  SAVE.skillLog[num] = SAVE.skill;
  G && G.events.push('skill:' + s0 + '>' + SAVE.skill);
}
const pick0 = (arr, n) => arr[(n || 0) % arr.length];
function rewardName(rw) {
  if (rw.kind === 'attack') return 'Новая атака: ' + attackDef(rw.id).name;
  if (rw.kind === 'super') { const S = superDef(rw.id); return ['', 'Слабая', 'Средняя', 'Сильная'][S.tier] + ' супер: ' + S.name; }
  if (rw.kind === 'plane') return 'Новый самолёт: ' + planeDef(rw.id).name;
  if (rw.kind === 'pilot') return 'Новый пилот: ' + pilotDef(rw.id).name;
  return 'Награда: ' + rw.coins + ' монет';
}
function drawResults() {
  if (G) drawGame();
  const r = SCENE.data, t = SCENE.t;
  ctx.fillStyle = 'rgba(20,10,4,' + Math.min(0.6, t) + ')'; ctx.fillRect(0, 0, W, H);
  const y0 = H / 2 - 40;
  panel(W / 2, y0, 640, 880);
  if (r.win) {
    text(r.num === 300 ? 'Победа!' : 'Тур ' + r.num + ' пройден!', W / 2, y0 - 365, 50, '#e2432a');
    for (let s = 0; s < 3; s++) {
      const appear = t - 0.5 - s * 0.45;
      const on = s < r.stars && appear > 0;
      if (on && !r['st' + s]) { r['st' + s] = 1; sfx('star', { rate: 1 + s * 0.12, vary: 0 }); }
      const k = on ? easeOutBack(Math.min(1, appear * 3)) : 1;
      spr('ui_parts', on ? 6 : 7, W / 2 - 150 + s * 150, y0 - 270 - (s === 1 ? 20 : 0), 110 * k);
    }
    const lines = [
      ['Очки', Math.floor(r.score * Math.min(1, t / 1.5))],
      ['Монеты', r.coins],
      ['Сбито врагов', r.kills + ' из ' + r.spawned],
      ['Попаданий по вам', r.hits],
      ['Время', Math.floor(r.time / 60) + ':' + ('0' + Math.floor(r.time % 60)).slice(-2)]
    ];
    lines.forEach(([n, v], i) => {
      text(n, W / 2 - 240, y0 - 160 + i * 48, 30, '#5a3a1a', { stroke: 0, align: 'left' });
      text('' + v, W / 2 + 240, y0 - 160 + i * 48, 30, '#3b2210', { stroke: 0, align: 'right', font: 'n' });
    });
    if (r.reward) {
      const a = Math.min(1, Math.max(0, t - 1.6) * 2);
      if (a > 0 && !r.rs) { r.rs = 1; sfx('powerup'); }
      ctx.save(); ctx.globalAlpha = a;
      card(W / 2, y0 + 165, 560, 150, true, false);
      if (r.reward.kind !== 'coins') drawRewardIcon(r.reward, W / 2 - 200, y0 + 165, 110, false);
      const nl = wrapText(rewardName(r.reward), W / 2 + 60, y0 + 145, 28, 380, '#c2410c', 32, { stroke: 0 });
      // насколько награда лучше того, что стоит сейчас
      const rw = r.reward, it = rw.kind === 'attack' ? attackDef(rw.id) : rw.kind === 'super' ? superDef(rw.id) : rw.kind === 'plane' ? planeDef(rw.id) : null;
      const cur = rw.kind === 'attack' ? attackDef(SAVE.attack) : rw.kind === 'super' && it ? superDef(SAVE.supers[it.tier - 1]) : rw.kind === 'plane' ? planeDef(SAVE.plane) : null;
      if (it && it.rating && cur && cur.rating && cur.id !== it.id) { const dl = Math.round((it.rating / cur.rating - 1) * 100); text((dl >= 0 ? '▲ +' : '▼ ') + dl + '% к вашей · Сила ' + it.rating, W / 2 + 60, y0 + 150 + nl * 32, 22, dl >= 0 ? '#1f9d3a' : '#d12a1a', { stroke: 0, font: 'n' }); }
      ctx.restore();
    } else text(r.stars < 3 ? (r.hits > 1 ? '★ за полёт почти без попаданий' : '★ за 70% сбитых врагов') : 'Идеально!', W / 2, y0 + 165, 26, '#7a5a3a', { stroke: 0 });
    if (r.num === 3) text('Барон сбежал в мир 2! В погоню!', W / 2, y0 + 265, 26, '#c2410c', { stroke: 0 });
    button('next', W / 2, y0 + 350, 360, 104, r.num === 300 ? 'Финал' : 'Дальше', { size: 46 });
    button('again', W / 2 - 230, y0 + 350, 90, 90, null, { icon: 7 });
    button('tomap', W / 2 + 230, y0 + 350, 90, 90, null, { icon: 6 });
  } else {
    text('Сбиты!', W / 2, y0 - 340, 70, '#e2432a');
    const Pl = planeDef(r.plane);
    spr(Pl.moves, 3, W / 2, y0 - 180, 200, { rot: Math.sin(t * 3) * 0.2 });
    text('Очки: ' + r.score, W / 2, y0 - 30, 36, '#3b2210', { stroke: 0, font: 'n' });
    const lastW = Math.max(1, (r.events.filter(e => e.startsWith('wave:')).pop() || 'wave:1').split(':')[1] * 1);
    text(r.boss ? 'Вы дошли до босса!' : 'Волна ' + lastW + ' из ' + r.nWaves, W / 2, y0 + 25, 32, '#5a3a1a', { stroke: 0 });
    text(pick0(['Не сдавайтесь, асы!', 'Ещё разок — и победа!', 'Солнышко ждёт, асы!'], r.num), W / 2, y0 + 80, 28, '#7a5a3a', { stroke: 0 });
    if (r.boss) {
      button('boss', W / 2, y0 + 190, 400, 104, 'Сразу к боссу', { size: 42 });
      button('again', W / 2, y0 + 310, 330, 90, 'С начала', { size: 36 });
    } else button('again', W / 2, y0 + 220, 360, 104, 'Ещё раз', { size: 46 });
    button('hangar', W / 2 + 240, y0 + 360, 80, 80, null, { icon: 13 });
    button('tomap', W / 2 - 240, y0 + 360, 80, 80, null, { icon: 6 });
  }
}
function tapResults(id) {
  const r = SCENE.data;
  if (id === 'next') { G = null; if (r.num === 300) go('final'); else { const nx = r.num + 1; go('map', { focus: tourWorld(nx), sel: tourWorld(nx), tour: nx }); } }
  if (id === 'again') startTour(r.num);
  if (id === 'boss') startTour(r.num, { atBoss: true });
  if (id === 'tomap') { G = null; go('map', { focus: tourWorld(r.num) }); }
  if (id === 'hangar') { G = null; go('hangar', { back: 'map', mapData: { focus: tourWorld(r.num), sel: tourWorld(r.num), tour: r.num } }); }
}
function drawFinal() {
  drawCover(IMAGES.win_story, 0);
  const a = Math.min(1, SCENE.t);
  panel(W / 2, H - 190, W - 40, 300);
  wrapText('Солнышко снова светит над всеми ста мирами! фон Тандербальд остался без зонтиков, а Облачные асы — герои неба.', W / 2, H - 290, 32, W - 120, '#3b2210', 40, { stroke: 0, alpha: a });
  if (SCENE.t > 1.5) button('ok', W / 2, H - 90, 320, 90, 'Ура!', { size: 44 });
}

// ---------------- главный цикл ----------------
let lastT = performance.now();
const FT = [];
const SCENES = {
  loading: [drawLoading], title: [drawTitle, tapTitle], story: [drawStory, tapStory, true], map: [drawMap, tapMap, true],
  hangar: [drawHangar, tapHangar], shop: [drawShop, tapShop], diff: [drawDiff, tapDiff], loadw: [drawLoadW],
  settings: [drawSettings, tapSettings], credits: [drawCredits, () => go(SCENE.data.back || 'title')],
  final: [drawFinal, () => go('credits', { back: 'title' })]
};
let wasDown = false;
function frame(now) {
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.1) dt = 0.1;
  FT.push(dt); if (FT.length > 120) FT.shift();
  const ts = +(QS.get('ts') || 1);
  SCENE.t += dt;
  ctx.setTransform(VIEW.scale * VIEW.dpr, 0, 0, VIEW.scale * VIEW.dpr, 0, 0);
  BUTTONS = []; SOFT = [];
  const sc0 = SCENE;
  try {
    if (SCENES[SCENE.name]) SCENES[SCENE.name][0]();
    else if (SCENE.name === 'results') { if (G) updateFx(G.fx, 0); drawResults(); }
    else if (SCENE.name === 'play' && G) {
      // медленный кадр (<30 к/с) догоняем несколькими шагами, а не замедляем игру
      const sub = Math.min(4, Math.ceil(dt * 30 - 1e-6) || 1);
      for (let i = 0; i < ts; i++) for (let j = 0; j < sub; j++) updateGame(dt / sub);
      if (SCENE.name === 'play' && G) { drawGame(); if (G.paused) drawPause(); }
    }
    if (SCENE.name !== 'play') drawMsg(dt);
  } catch (e) {
    STATS.err = (STATS.err || []); STATS.err.push(String(e && e.stack || e)); console.error(e);
  }
  const id = INPUT.taps.length ? takeTap() : null;
  const hadTap = INPUT.taps.length > 0;
  INPUT.taps = [];
  // отпускание пальца без сдвига — «мягкий» тап по карточкам списков
  const release = wasDown && !INPUT.down && !INPUT.moved && !INPUT.stopTap && SCENE === sc0;
  wasDown = INPUT.down;
  const relId = release ? softHit({ x: INPUT.x, y: INPUT.y }) : null;
  try {
    const sc = SCENES[SCENE.name];
    if (hadTap && id) {
      sfx('click', { vol: 0.6 });
      if (sc && sc[1]) sc[1](id, false);
      else if (SCENE.name === 'play') tapPlay(id);
      else if (SCENE.name === 'results' && SCENE.t > 0.6) tapResults(id);
    } else if (hadTap && sc && sc[2] && SCENE.name === 'story') sc[1](null, false);
    if (relId && sc && sc[1]) sc[1](relId, true);
    else if (release && sc && sc[1] && SCENE.name === 'map' && !relId && (SCENE.data.sel !== undefined || SCENE.data.tour !== undefined) && !INPUT.onUi) {
      // тап мимо окна — закрыть его
      const d = SCENE.data; if (d.tour !== undefined) d.tour = undefined; else d.sel = undefined;
    }
  } catch (e) { STATS.err = (STATS.err || []); STATS.err.push(String(e && e.stack || e)); console.error(e); }
  if (INPUT.keys.Escape && SCENE.name === 'play' && G && !G.paused) { G.paused = true; }
  requestAnimationFrame(frame);
}

async function boot() {
  requestAnimationFrame(frame);
  try { await document.fonts.load('40px Lobster'); await document.fonts.load('40px "Russo One"'); } catch (e) { }
  scClear('t|'); WRAP.clear();   // надписи, испечённые запасным шрифтом до загрузки, — заново
  await loadAssets(p => LOAD_P = p * 0.5);
  await loadGroup('gear', 'gear.json', p => LOAD_P = 0.5 + p * 0.2);
  loadGroup('mapi', 'mapi.json');
  try { SOUND_LIST = await fetch('sounds/manifest.json').then(r => r.json()); } catch (e) { SOUND_LIST = {}; }
  audioInit();
  await loadSounds(SOUND_LIST);
  LOAD_P = 1;
  if (QS.get('dev') === 'all' && !ALL_OPEN) { for (const k of ['planes', 'pilots', 'attacks', 'supers']) for (const it of CONTENT[k]) grant(k, it.id); SAVE.newItems = []; }
  if (!SAVE.supers.some(x => x)) { SAVE.supers = defaultSupers(); SAVE.p2.supers = defaultSupers(); }
  if (QS.get('qa')) QA.on = true;
  if (QS.get('bot')) BOT.setup(QS.get('bot'));
  if (QS.get('tour')) { SAVE.tour = Math.max(SAVE.tour, +QS.get('tour')); startTour(+QS.get('tour'), { atBoss: !!QS.get('atboss') }); }
  else if (QS.get('level')) { startTour(+QS.get('level'), { atBoss: !!QS.get('atboss') }); }
  else if (QS.get('scene')) go(QS.get('scene'), JSON.parse(QS.get('data') || '{}'));
  else go('title');
  window.SA_READY = true;
}
// кнопка «Назад» Android: true — игра обработала сама
window.androidBack = function () {
  const n = SCENE.name, d = SCENE.data;
  if (n === 'play' && G) { if (!G.paused) { G.paused = true; engineSet(1, 0); } else { G.paused = false; } return true; }
  if (n === 'map') { if (d.tour !== undefined) d.tour = undefined; else if (d.sel !== undefined) d.sel = undefined; else go('title'); return true; }
  if (n === 'hangar') { tapHangar('back'); return true; }
  if (n === 'shop') { if (d.buy) d.buy = null; else tapShop('back'); return true; }
  if (n === 'diff') { tapDiff('back'); return true; }
  if (n === 'settings' || n === 'credits') { go(d.back || 'title'); return true; }
  if (n === 'story') { SAVE.seenStory = true; saveGame(); go('map'); return true; }
  if (n === 'results') { G = null; go('map'); return true; }
  if (n === 'final') { go('title'); return true; }
  return false;
};
document.addEventListener('visibilitychange', () => { if (document.hidden && SCENE.name === 'play' && G) G.paused = true; });
window.SA = { get G() { return G; }, get scene() { return SCENE; }, STATS, QA, AUDIO, ATLAS, SAVE, go, startLevel, startTour, BOT, BOT2, CONTENT, TUNE, trySuper: (i, s) => trySuper(G.players[i || 0], s) };
window.addEventListener('error', e => { STATS.err = (STATS.err || []); STATS.err.push(String(e.message)); });
boot();
