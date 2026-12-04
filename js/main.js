'use strict';
// Облачные асы — экраны, интерфейс и главный цикл.

let SCENE = { name: 'loading', t: 0, data: {} };
let LOAD_P = 0;
function go(name, data) {
  SCENE = { name, t: 0, data: data || {} };
  STATS.log.push({ scene: name, at: +(performance.now() / 1000).toFixed(1) });
  if (name === 'title' || name === 'map' || name === 'hangar' || name === 'settings' || name === 'credits') { playMusic('mus_menu'); engineStop(); }
}

// фон-картинка «по ширине», с обрезкой по высоте
function drawCover(img, dim, oy) {
  if (!img) { ctx.fillStyle = '#9fd3e8'; ctx.fillRect(0, 0, W, H); return; }
  const s = Math.max(W / img.width, H / img.height);
  const w = img.width * s, h = img.height * s;
  ctx.drawImage(img, (W - w) / 2, (H - h) * (oy === undefined ? 0.5 : oy), w, h);
  if (dim) { ctx.fillStyle = 'rgba(30,15,5,' + dim + ')'; ctx.fillRect(0, 0, W, H); }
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
  const by = H - 330;
  button('play', W / 2, by, 380, 120, 'Играть!', { size: 54 });
  button('hangar', W / 2 - 110, by + 135, 260, 96, 'Ангар');
  button('settings', W / 2 + 90, by + 135, 96, 96, null, { icon: 5 });
  button('credits', W / 2 + 200, by + 135, 96, 96, null, { icon: 15 });
  if (SAVE.won) text('Солнышко спасено! ★', W / 2, H - 40, 28, '#fff3c4');
}
function tapTitle(id) {
  if (id === 'play') { if (!SAVE.seenStory) go('story', { page: 0, panel: 0, next: 'map' }); else go('map'); }
  if (id === 'hangar') go('hangar', { back: 'title' });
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

// ---------------- карта мира ----------------
const MAP_NODES = [{ x: 0.5, y: 0.8 }, { x: 0.42, y: 0.5 }, { x: 0.56, y: 0.2 }];
function drawMap() {
  drawCover(IMAGES.map, 0);
  text('Мир 1 — Небо', W / 2, 60, 52, '#fff3d6');
  for (let i = 0; i < LEVELS.length; i++) {
    const n = MAP_NODES[i], x = W * n.x, y = H * n.y;
    const open = i < SAVE.unlocked;
    const pulse = open && i === SAVE.unlocked - 1 ? 1 + Math.sin(SCENE.t * 4) * 0.06 : 1;
    button('lv' + i, x, y, 130 * pulse, 130 * pulse, null, { round: true });
    if (open) text('' + (i + 1), x, y - 2, 60, '#fff3d6', { font: 'n' });
    else spr('ui_parts', 8, x, y, 70);
    for (let s = 0; s < 3; s++) spr('ui_parts', s < SAVE.stars[i] ? 6 : 7, x - 44 + s * 44, y + 82, 40);
    text(LEVELS[i].name, x, y - 92, 30, '#fff3d6');
  }
  button('back', 70, H - 70, 100, 100, null, { icon: 8 });
  button('hangar', W - 80, H - 70, 110, 110, null, { icon: 13 });
  const P = PILOTS[SAVE.pilot];
  spr('portraits', P.portrait, W - 80, H - 190, 110);
  if (SCENE.data.sel !== undefined) drawLevelInfo(SCENE.data.sel);
}
function drawLevelInfo(i) {
  const L = LEVELS[i];
  ctx.fillStyle = 'rgba(20,10,4,0.55)'; ctx.fillRect(0, 0, W, H);
  const y = H / 2;
  panel(W / 2, y, 620, 640);
  text('Уровень ' + (i + 1), W / 2, y - 250, 40, '#7a3a1a', { stroke: 0 });
  text(L.name, W / 2, y - 195, 50, '#e2432a');
  text(L.sub, W / 2, y - 140, 30, '#5a3a1a', { stroke: 0 });
  const P = PILOTS[SAVE.pilot];
  spr('portraits', P.portrait, W / 2 - 150, y + 10, 190);
  text(P.name, W / 2 + 80, y - 30, 44, '#3b2210', { stroke: 0 });
  text('«' + P.plane + '»', W / 2 + 80, y + 20, 30, '#7a5a3a', { stroke: 0 });
  if (SAVE.best[i]) text('Рекорд: ' + SAVE.best[i], W / 2 + 80, y + 70, 26, '#7a5a3a', { stroke: 0, font: 'n' });
  button('fly', W / 2, y + 200, 330, 110, 'Лететь!', { size: 50 });
  button('pilot', W / 2 - 200, y + 200, 90, 90, null, { icon: 13 });
  button('close', W / 2 + 260, y - 280, 80, 80, null, { icon: 8 });
}
function tapMap(id) {
  const d = SCENE.data;
  if (d.sel !== undefined) {
    if (id === 'fly') { startLevel(d.sel); return; }
    if (id === 'pilot') { go('hangar', { back: 'map', sel: d.sel }); return; }
    if (id === 'close' || !id) { d.sel = undefined; sfx('click'); }
    return;
  }
  if (id && id.startsWith('lv')) {
    const i = +id.slice(2);
    if (i < SAVE.unlocked) { d.sel = i; sfx('select'); } else { sfx('clank'); }
  }
  if (id === 'back') go('title');
  if (id === 'hangar') go('hangar', { back: 'map' });
}

// ---------------- ангар ----------------
function drawHangar() {
  drawCover(IMAGES.hangar, 0.15);
  const d = SCENE.data;
  if (d.i === undefined) d.i = PILOT_ORDER.indexOf(SAVE.pilot);
  const id = PILOT_ORDER[d.i], P = PILOTS[id];
  text('Ангар', W / 2, 60, 56, '#fff3d6');
  const t = SCENE.t;
  // самолёт крупно, с покачиванием и креном туда-сюда
  const bank = Math.sin(t * 0.9);
  const fr = Math.abs(bank) > 0.75 ? { k: P.moves, i: 1 } : Math.abs(bank) > 0.4 ? { k: P.moves, i: 0 } : { k: P.fly, i: Math.floor(t * 14) % 4 };
  const pyy = Math.min(H * 0.36, H - 900);
  spr(fr.k, fr.i, W / 2, pyy + Math.sin(t * 2.4) * 10, 330, { flip: bank > 0 && fr.k === P.moves });
  spr('fx_engine', Math.floor(t * 12) % 4, W / 2, pyy + 190, 60, { alpha: 0.8 });
  const py = H - 520;
  panel(W / 2, py + 40, 660, 560);
  spr('portraits', P.portrait, W / 2 - 200, py - 70, 200);
  text(P.name, W / 2 + 70, py - 160, 50, P.color);
  text('Самолёт «' + P.plane + '»', W / 2 + 70, py - 110, 28, '#5a3a1a', { stroke: 0 });
  const st = [['Скорострельность', P.stats.fire], ['Мощь', P.stats.power], ['Скорость', P.stats.speed]];
  st.forEach(([n, v], k) => {
    const yy = py - 60 + k * 40;
    text(n, W / 2 - 60, yy, 24, '#5a3a1a', { stroke: 0, align: 'left' });
    for (let j = 0; j < 5; j++) spr('ui_parts', j < v ? 6 : 7, W / 2 + 160 + j * 30, yy, 28);
  });
  wrapText(P.about, W / 2, py + 90, 27, 560, '#3b2210', 34, { stroke: 0 });
  text('Супер: ' + P.super, W / 2, py + 180, 30, '#c2410c', { stroke: 0 });
  text(P.superAbout, W / 2, py + 220, 22, '#7a5a3a', { stroke: 0 });
  button('prev', 70, H * 0.36, 100, 100, null, { icon: 8 });
  ctx.save(); ctx.translate(W - 70, H * 0.36); ctx.scale(-1, 1); spr('ui_icons', 8, 0, 0, 100); ctx.restore();
  BUTTONS.push({ id: 'next', x: W - 120, y: H * 0.36 - 50, w: 100, h: 100 });
  const chosen = SAVE.pilot === id;
  button('choose', W / 2, H - 90, 380, 110, chosen ? 'Выбран ✓' : 'Выбрать', { size: 46, dim: chosen });
  button('back', 70, H - 90, 100, 100, null, { icon: 8 });
}
function tapHangar(id) {
  const d = SCENE.data;
  if (id === 'prev') { d.i = (d.i + 2) % 3; sfx('whoosh'); SCENE.t = 0; }
  if (id === 'next') { d.i = (d.i + 1) % 3; sfx('whoosh'); SCENE.t = 0; }
  if (id === 'choose') {
    SAVE.pilot = PILOT_ORDER[d.i]; saveGame(); sfx('powerup'); sfx('voice_power');
    if (d.back === 'map') { go('map', { sel: d.sel }); }
  }
  if (id === 'back') go(d.back || 'title', d.back === 'map' ? { sel: d.sel } : {});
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
  button('reset', W / 2, H / 2 + 170, 380, 90, SCENE.data.confirm ? 'Точно сбросить?' : 'Сбросить прогресс', { size: 30 });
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
    else { Object.assign(SAVE, { unlocked: 1, stars: [0, 0, 0], best: [0, 0, 0], coins: 0, seenStory: false, won: false }); saveGame(); d.confirm = false; sfx('poof'); }
  }
  if (id === 'back') { if (d.fromPause) { SCENE = d.fromPause; } else go(d.back || 'title'); }
}
const CREDITS = [
  'ОБЛАЧНЫЕ АСЫ — мир 1 «Небо»',
  '',
  'Идея и заказ — Создатель',
  'Код и сборка — Клауди',
  'Вся графика — ChatGPT (6.2 Astra Pro)',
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
function startLevel(i, opts) {
  SAVE.plays++; saveGame();
  newGame(i, QS.get('pilot') || SAVE.pilot, opts);
  if (QS.get('power')) G.player.power = +QS.get('power');
  if (QS.get('god')) G.player.lives = 99;
  go('play');
}
function drawHud() {
  const p = G.player;
  // верх: волна и комбо
  const barW = 380, bx = W / 2, by = 64;
  let prog, label;
  if (G.boss) {
    const b = G.boss;
    const ph = b.def.phases.length;
    prog = b.state === 'enter' ? Math.min(1, b.stateT / 2) : Math.max(0, b.hp / b.maxHp);
    label = b.def.name + (ph > 1 ? ' · ' + (b.phase + 1) + '/' + ph : '');
  } else {
    const n = G.lv.waves.length;
    prog = Math.max(0, G.wave + 1) / n;
    label = 'Волна ' + Math.max(1, G.wave + 1) + '/' + n;
  }
  text(label, bx, by - 34, 32, '#fff3d6');
  ctx.fillStyle = 'rgba(40,20,8,0.85)'; roundRect(bx - barW / 2 + 8, by - 10, barW - 16, 26, 12); ctx.fill();
  ctx.fillStyle = G.boss ? '#d6336c' : '#ffa31a'; roundRect(bx - barW / 2 + 12, by - 6, (barW - 24) * prog, 18, 9); ctx.fill();
  const fb = frameOf('ui_parts', 4);
  if (fb && ATLAS.pages[fb.p]) ctx.drawImage(ATLAS.pages[fb.p], fb.x, fb.y, fb.w, fb.h, bx - barW / 2 - 14, by - 26, barW + 28, 58);
  const mult = 1 + Math.floor(G.combo / 4);
  if (mult > 1) text('×' + Math.min(mult, 12), bx + barW / 2 + 42, by + 2, 36, '#ffd34d', { font: 'n' });
  // слева: время, жизни, монеты
  spr('ui_icons', 11, 40, 50, 50);
  const tt = Math.floor(G.t);
  text(Math.floor(tt / 60) + ':' + ('0' + tt % 60).slice(-2), 98, 52, 30, '#fff3d6', { font: 'n' });
  for (let i = 0; i < Math.min(p.lives, 6); i++) spr('ui_icons', 9, 34 + i * 40, 104, 40);
  spr('ui_icons', 10, 34, 148, 36);
  text('' + G.coins, 64, 150, 26, '#ffe27a', { font: 'n', align: 'left' });
  text('' + G.score, W - 30, 116, 30, '#fff3d6', { font: 'n', align: 'right' });
  // пауза
  button('pause', W - 56, 52, 80, 80, null, { icon: 0 });
  // супер
  const sx = W - 80, sy = H - 96, full = p.charge >= 1;
  ctx.save();
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(40,20,8,0.7)';
  ctx.beginPath(); ctx.arc(sx, sy, 56, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = full ? '#ffe14d' : '#ffa31a';
  ctx.beginPath(); ctx.arc(sx, sy, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.charge); ctx.stroke();
  ctx.restore();
  button('super', sx, sy, 96 * (full ? 1 + Math.sin(G.t * 8) * 0.06 : 1), 96, null, { icon: 14 });
  if (!full) { ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(sx, sy, 44, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  // сила пушек
  for (let i = 0; i < 4; i++) spr('ui_parts', i < p.power ? 6 : 7, 30 + i * 30, H - 40, 28);
  // надписи состояний
  if (G.state === 'intro') {
    const a = Math.min(1, G.stateT * 2) * Math.min(1, (2.2 - G.stateT) * 2);
    text(G.checkpoint ? 'Снова к боссу!' : 'Уровень ' + G.lv.id, W / 2, H * 0.33, 44, '#fff3d6', { alpha: a });
    text(G.lv.name, W / 2, H * 0.33 + 64, 64, '#ffd34d', { alpha: a });
    if (!G.checkpoint) wrapText(G.lv.intro, W / 2, H * 0.33 + 140, 30, 600, '#fff3d6', 38, { alpha: a });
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
    text(G.lv.boss === 'baron' ? 'Барон повержен!' : 'Уровень пройден!', W / 2, H * 0.38, 64, '#ffd34d', { alpha: a });
  }
  if (G.state === 'dead') text('Сбит!', W / 2, H * 0.4, 80, '#ff5a3c', { alpha: Math.min(1, G.stateT * 2) });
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
    if (id === 'restart') { G.paused = false; startLevel(G.li); }
    if (id === 'music') { SAVE.music = SAVE.music > 0 ? 0 : 0.7; applyVolumes(); saveGame(); }
    if (id === 'sound') { SAVE.sfx = SAVE.sfx > 0 ? 0 : 0.9; applyVolumes(); saveGame(); }
    if (id === 'tomap') { G = null; engineStop(); go('map'); }
    return;
  }
  if (id === 'pause') { G.paused = true; engineSet(1, 0); sfx('click'); }
  if (id === 'super') trySuper();
}

// ---------------- итоги ----------------
function onLevelEnd(win) {
  engineStop();
  const r = {
    win, li: G.li, score: G.score, coins: G.coins, kills: G.kills, spawned: G.spawned, hits: G.hits,
    combo: G.maxCombo, time: G.t, stars: 0, boss: !!G.boss || G.wave >= G.lv.waves.length, pilot: G.pilotId,
    events: G.events.slice(-60), allEvents: G.events.slice(), supers: G.superUsed, pickups: G.pickupsGot
  };
  if (win) {
    const ratio = G.kills / Math.max(1, G.spawned);
    r.stars = 1 + (ratio >= 0.7 ? 1 : 0) + (G.hits <= 1 ? 1 : 0);
    SAVE.stars[G.li] = Math.max(SAVE.stars[G.li], r.stars);
    SAVE.best[G.li] = Math.max(SAVE.best[G.li], G.score);
    SAVE.coins += G.coins;
    SAVE.unlocked = Math.max(SAVE.unlocked, Math.min(LEVELS.length, G.li + 2));
    if (G.li === LEVELS.length - 1) SAVE.won = true;
    saveGame();
    playMusic('mus_win');
  } else {
    sfx('lose');
    stopMusic();
  }
  STATS.runs.push(r);
  go('results', r);
}
function drawResults() {
  if (G) drawGame();
  const r = SCENE.data, t = SCENE.t;
  ctx.fillStyle = 'rgba(20,10,4,' + Math.min(0.6, t) + ')'; ctx.fillRect(0, 0, W, H);
  const y0 = H / 2 - 40;
  panel(W / 2, y0, 640, 820);
  if (r.win) {
    text(r.li === LEVELS.length - 1 ? 'Победа!' : 'Уровень пройден!', W / 2, y0 - 330, 54, '#e2432a');
    for (let s = 0; s < 3; s++) {
      const appear = t - 0.5 - s * 0.45;
      const on = s < r.stars && appear > 0;
      if (on && !r['st' + s]) { r['st' + s] = 1; sfx('star', { rate: 1 + s * 0.12, vary: 0 }); }
      const k = on ? easeOutBack(Math.min(1, appear * 3)) : 1;
      spr('ui_parts', on ? 6 : 7, W / 2 - 150 + s * 150, y0 - 220 - (s === 1 ? 20 : 0), 120 * k);
    }
    const lines = [
      ['Очки', Math.floor(r.score * Math.min(1, t / 1.5))],
      ['Монеты', r.coins],
      ['Сбито врагов', r.kills + ' из ' + r.spawned],
      ['Лучшее комбо', '×' + r.combo],
      ['Попаданий по вам', r.hits],
      ['Время', Math.floor(r.time / 60) + ':' + ('0' + Math.floor(r.time % 60)).slice(-2)]
    ];
    lines.forEach(([n, v], i) => {
      text(n, W / 2 - 240, y0 - 90 + i * 52, 32, '#5a3a1a', { stroke: 0, align: 'left' });
      text('' + v, W / 2 + 240, y0 - 90 + i * 52, 32, '#3b2210', { stroke: 0, align: 'right', font: 'n' });
    });
    const hint = r.stars < 3 ? (r.hits > 1 ? '★ за полёт почти без попаданий' : '★ за 70% сбитых врагов') : 'Идеально!';
    text(hint, W / 2, y0 + 245, 26, '#7a5a3a', { stroke: 0 });
    button('next', W / 2, y0 + 330, 360, 104, r.li === LEVELS.length - 1 ? 'Финал' : 'Дальше', { size: 46 });
    button('again', W / 2 - 230, y0 + 330, 90, 90, null, { icon: 7 });
    button('tomap', W / 2 + 230, y0 + 330, 90, 90, null, { icon: 6 });
  } else {
    text('Сбит!', W / 2, y0 - 320, 70, '#e2432a');
    const P = PILOTS[r.pilot];
    spr(P.moves, 3, W / 2, y0 - 160, 200, { rot: Math.sin(t * 3) * 0.2 });
    text('Очки: ' + r.score, W / 2, y0 - 10, 36, '#3b2210', { stroke: 0, font: 'n' });
    text(r.boss ? 'Вы дошли до босса!' : 'Волна ' + Math.max(1, (r.events.filter(e => e.startsWith('wave:')).pop() || 'wave:1').split(':')[1] * 1) + ' из ' + LEVELS[r.li].waves.length, W / 2, y0 + 45, 32, '#5a3a1a', { stroke: 0 });
    text('Не сдавайтесь, асы!', W / 2, y0 + 100, 30, '#7a5a3a', { stroke: 0 });
    if (r.boss) {
      button('boss', W / 2, y0 + 190, 400, 104, 'Сразу к боссу', { size: 42 });
      button('again', W / 2, y0 + 310, 330, 90, 'С начала', { size: 36 });
    } else button('again', W / 2, y0 + 220, 360, 104, 'Ещё раз', { size: 46 });
    button('tomap', W / 2 - 240, y0 + 340, 80, 80, null, { icon: 6 });
  }
}
function tapResults(id) {
  const r = SCENE.data;
  if (id === 'next') { G = null; if (r.li === LEVELS.length - 1) go('final'); else go('map', { sel: r.li + 1 }); }
  if (id === 'again') startLevel(r.li);
  if (id === 'boss') startLevel(r.li, { atBoss: true });
  if (id === 'tomap') { G = null; go('map'); }
}
function drawFinal() {
  drawCover(IMAGES.win_story, 0);
  const a = Math.min(1, SCENE.t);
  panel(W / 2, H - 190, W - 40, 300);
  wrapText('Солнышко снова светит над Пушистыми островами! Барон Громобой остался без зонтиков, а Облачные асы — герои неба.', W / 2, H - 290, 32, W - 120, '#3b2210', 40, { stroke: 0, alpha: a });
  if (SCENE.t > 1.5) button('ok', W / 2, H - 90, 320, 90, 'Ура!', { size: 44 });
}

// ---------------- главный цикл ----------------
let lastT = performance.now();
const FT = [];
function frame(now) {
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.1) dt = 0.1;
  FT.push(dt); if (FT.length > 120) FT.shift();
  const ts = +(QS.get('ts') || 1);
  SCENE.t += dt;
  ctx.setTransform(VIEW.scale * VIEW.dpr, 0, 0, VIEW.scale * VIEW.dpr, 0, 0);
  BUTTONS = [];
  try {
    if (SCENE.name === 'loading') drawLoading();
    else if (SCENE.name === 'title') drawTitle();
    else if (SCENE.name === 'story') drawStory();
    else if (SCENE.name === 'map') drawMap();
    else if (SCENE.name === 'hangar') drawHangar();
    else if (SCENE.name === 'settings') drawSettings();
    else if (SCENE.name === 'credits') drawCredits();
    else if (SCENE.name === 'final') drawFinal();
    else if (SCENE.name === 'results') { if (G) updateFx(G.fx, 0); drawResults(); }
    else if (SCENE.name === 'play' && G) {
      for (let i = 0; i < ts; i++) updateGame(dt);
      if (SCENE.name === 'play' && G) { drawGame(); if (G.paused) drawPause(); }
    }
  } catch (e) {
    STATS.err = (STATS.err || []); STATS.err.push(String(e && e.stack || e)); console.error(e);
  }
  const id = INPUT.taps.length ? takeTap() : null;
  const hadTap = INPUT.taps.length > 0;
  INPUT.taps = [];
  if (hadTap) {
    if (id) sfx('click', { vol: 0.6 });
    try {
      if (SCENE.name === 'title' && id) tapTitle(id);
      else if (SCENE.name === 'story') tapStory(id);
      else if (SCENE.name === 'map') tapMap(id);
      else if (SCENE.name === 'hangar' && id) tapHangar(id);
      else if (SCENE.name === 'settings' && id) tapSettings(id);
      else if (SCENE.name === 'credits' && id) go(SCENE.data.back || 'title');
      else if (SCENE.name === 'final' && id) go('credits', { back: 'title' });
      else if (SCENE.name === 'play' && id) tapPlay(id);
      else if (SCENE.name === 'results' && id && SCENE.t > 0.6) tapResults(id);
    } catch (e) { STATS.err = (STATS.err || []); STATS.err.push(String(e && e.stack || e)); console.error(e); }
  }
  if (INPUT.keys.Escape && SCENE.name === 'play' && G && !G.paused) { G.paused = true; }
  requestAnimationFrame(frame);
}

async function boot() {
  requestAnimationFrame(frame);
  try { await document.fonts.load('40px Lobster'); await document.fonts.load('40px "Russo One"'); } catch (e) { }
  await loadAssets(p => LOAD_P = p * 0.7);
  try { SOUND_LIST = await fetch('sounds/manifest.json').then(r => r.json()); } catch (e) { SOUND_LIST = {}; }
  audioInit();
  await loadSounds(SOUND_LIST);
  LOAD_P = 1;
  if (QS.get('qa')) QA.on = true;
  if (QS.get('bot')) BOT.setup(QS.get('bot'));
  if (QS.get('level')) { SAVE.unlocked = 3; startLevel(+QS.get('level') - 1, { atBoss: !!QS.get('atboss') }); }
  else if (QS.get('scene')) go(QS.get('scene'), JSON.parse(QS.get('data') || '{}'));
  else go('title');
  window.SA_READY = true;
}
// кнопка «Назад» Android: true — игра обработала сама
window.androidBack = function () {
  const n = SCENE.name;
  if (n === 'play' && G) { if (!G.paused) { G.paused = true; engineSet(1, 0); } else { G.paused = false; } return true; }
  if (n === 'map') { if (SCENE.data.sel !== undefined) SCENE.data.sel = undefined; else go('title'); return true; }
  if (n === 'hangar' || n === 'settings' || n === 'credits') { go(SCENE.data.back || 'title'); return true; }
  if (n === 'story') { SAVE.seenStory = true; saveGame(); go('map'); return true; }
  if (n === 'results') { G = null; go('map'); return true; }
  if (n === 'final') { go('title'); return true; }
  return false;
};
document.addEventListener('visibilitychange', () => { if (document.hidden && SCENE.name === 'play' && G) G.paused = true; });
window.SA = { get G() { return G; }, get scene() { return SCENE; }, STATS, QA, AUDIO, ATLAS, SAVE, go, startLevel, BOT, trySuper: () => trySuper() };
window.addEventListener('error', e => { STATS.err = (STATS.err || []); STATS.err.push(String(e.message)); });
boot();
