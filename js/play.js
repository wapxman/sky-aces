'use strict';
// Облачные асы — бой: туры, игроки (один или двое), враги, пули, бонусы, волны.

let G = null;               // состояние текущего тура
const PLAYER_SIZE = 140;    // высота самолёта игрока на экране
const STATS = { log: [], runs: [] }; // для автопрогона

// ---------- туры и миры ----------
const tourWorld = num => Math.ceil(num / 3);
const tourK = num => (num - 1) % 3 + 1;
function worldOf(n) { return CONTENT.worlds[n - 1]; }
function tourDef(num) { return worldOf(tourWorld(num)).tours[tourK(num) - 1]; }
const wkey = n => 'w' + ('00' + n).slice(-3);

// случайность с зерном — одинаковые волны для одного тура
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// враги мира: 7 общих + 2 своих (если лист уже нарисован; иначе — подмена общим той же породы)
const ARCHE = {
  form: { stand: 'cloudlet', size: 88, hp: 4, score: 120, drop: 0.18, fns: ['row', 'vee'] },
  snake: { stand: 'bee', size: 78, hp: 3, score: 130, drop: 0.15, fns: ['snake'] },
  dive: { stand: 'crow', size: 94, hp: 5, score: 180, drop: 0.2, fns: ['dive'] },
  turret: { stand: 'balloon', size: 124, hp: 24, score: 500, drop: 0.7, fns: ['turret'] },
  shield: { stand: 'umbrella', size: 112, hp: 12, score: 350, drop: 0.4, fns: ['shield'], shield: true },
  kami: { stand: 'bomb', size: 70, hp: 3, score: 150, drop: 0.1, fns: ['kamikaze'] }
};
const STD_FNS = { cloudlet: ['row', 'vee'], bee: ['snake'], crow: ['dive'], balloon: ['turret'], umbrella: ['shield'], bomb: ['kamikaze'], gramophone: ['turret'] };
function worldEnemies(n) {
  const W_ = worldOf(n), out = {};
  for (const [k, d] of Object.entries(ENEMIES)) out[k] = d;
  (W_.enemies || []).forEach((en, i) => {
    const A = ARCHE[en.arche] || ARCHE.form;
    const bk = wkey(n) + '_bul';
    if (has(en.key)) {
      out[en.key] = { key: en.key, name: en.name, size: A.size, r: A.size * 0.38, hp: A.hp * 1.1, score: A.score, drop: A.drop, shield: !!A.shield, arche: en.arche, fns: A.fns, bul: has(bk) ? 'wb' + i : null, own: true, trait: en.trait };
    }
  });
  return out;
}
// пули мира (лист wNNN_bul 4×4): 0–1 враг 1, 2–3 враг 2, 4–15 — для боссов
function worldBullets(n) {
  const bk = wkey(n) + '_bul';
  if (!has(bk)) return;
  EBUL.wb0 = { sheet: bk, f: 0, n: 2, size: 34, r: 11 };
  EBUL.wb1 = { sheet: bk, f: 2, n: 2, size: 34, r: 11 };
  EBUL.wsmall = { sheet: bk, f: 4, n: 2, size: 30, r: 9 };
  EBUL.wmed = { sheet: bk, f: 6, n: 2, size: 40, r: 13 };
  EBUL.wbig = { sheet: bk, f: 8, n: 2, size: 58, r: 19 };
  EBUL.wlong = { sheet: bk, f: 10, n: 2, size: 48, r: 10, orient: true };
  EBUL.wspin = { sheet: bk, f: 12, n: 2, size: 40, r: 13, spin: 5 };
  EBUL.wbomb = { sheet: bk, f: 14, n: 2, size: 52, r: 17 };
}
// вид пули для приёма босса: свой из листа мира или общий
function bk(kind) {
  const map = { small: ['wsmall', 'drop'], med: ['wmed', 'star'], big: ['wbig', 'ball'], long: ['wlong', 'feather'], spin: ['wspin', 'hail'], bomb: ['wbomb', 'egg'] };
  const m = map[kind] || map.med;
  return G.worldBul && EBUL[m[0]] ? m[0] : m[1];
}

function genWaves(num, edefs) {
  const R = seeded(num * 7919 + 13);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pk = arr => arr[Math.floor(R() * arr.length)];
  const D = G.D;
  const pool = Object.keys(edefs);
  const own = pool.filter(k => edefs[k].own);
  const weak = pool.filter(k => ['cloudlet', 'bee', 'crow', 'bomb'].includes(k) || (edefs[k].own && edefs[k].hp < 10));
  const strong = pool.filter(k => ['balloon', 'umbrella', 'gramophone'].includes(k) || (edefs[k].own && edefs[k].hp >= 10));
  const nW = 13 + Math.min(7, Math.floor(num / 30));
  const waves = [];
  const cmd = (type, at, extra) => {
    const fns = edefs[type].fns || STD_FNS[type] || ['row'];
    const fn = pk(fns), dn = v => Math.max(1, Math.round(v * D.dens));
    const c = { fn, type, at: at || 0 };
    if (fn === 'row') { c.n = dn(ri(4, 6)); c.y = ri(200, 360); }
    if (fn === 'vee') { c.n = Math.min(11, dn(ri(5, 8)) | 1); c.y = ri(230, 300); }
    if (fn === 'snake') { c.n = dn(ri(5, 8)); c.side = R() < 0.5 ? -1 : 1; }
    if (fn === 'dive') c.n = dn(ri(2, 5));
    if (fn === 'kamikaze') c.n = dn(ri(3, 7));
    if (fn === 'turret') { const k = Math.min(3, Math.max(1, Math.round(ri(1, 2) * D.dens))); c.xs = [[0.5], [0.3, 0.7], [0.2, 0.5, 0.8]][k - 1]; c.y = ri(210, 280); }
    if (fn === 'shield') { const k = Math.min(4, Math.max(1, Math.round(ri(2, 3) * D.dens))); c.xs = [[0.5], [0.3, 0.7], [0.2, 0.5, 0.8], [0.15, 0.38, 0.62, 0.85]][k - 1]; }
    return Object.assign(c, extra || {});
  };
  for (let i = 0; i < nW; i++) {
    const u = i / (nW - 1);
    const w = [];
    const nc = 1 + (u > 0.25 ? 1 : 0) + (u > 0.6 && R() < 0.6 ? 1 : 0);
    for (let c = 0; c < nc; c++) {
      const useOwn = own.length && R() < 0.55;
      const t = useOwn ? pk(own) : (c === 0 && u > 0.3 && R() < 0.5 ? pk(strong) : pk(weak));
      w.push(cmd(t, c * (1.2 + R() * 1.5)));
    }
    waves.push(w);
  }
  // бонусы: пушки, щит, сердце, заряд
  const put = (i, d) => { const w = waves[Math.min(nW - 1, i)]; w[0].drop = d; };
  put(2, 'power'); put(Math.floor(nW * 0.45), 'power'); put(Math.floor(nW * 0.3), 'shield'); put(Math.floor(nW * 0.6), 'heart');
  put(Math.floor(nW * 0.75), 'battery'); put(nW - 2, 'shield'); put(nW - 1, 'heart');
  return waves;
}

// описание тура для боя: фон, объекты, волны, босс
function tourInfo(num) {
  const n = tourWorld(num), k = tourK(num), Wd = worldOf(n), T = Wd.tours[k - 1], wk = wkey(n);
  const info = { num, n, k, world: Wd, tour: T, id: num, name: T.name, sub: T.sub, intro: T.intro, rain: !!Wd.rain, tint: Wd.tint || null, music: Wd.music || 'mus_level' };
  if (n === 1) {
    const L = LEVELS[k - 1];
    Object.assign(info, { bg: L.bg, obj: L.obj, clouds: L.clouds, tint: L.tint, music: L.music, rain: !!L.rain, speed: L.speed, baseWaves: L.waves, boss: k === 2 ? 'goose' : k === 3 ? 'baron' : 'gen' });
  } else {
    const alt = (n + k) % 3;
    info.bg = IMAGES[wk + '_bg' + k] ? wk + '_bg' + k : ['bg1', 'bg2', 'bg3'][alt];
    info.obj = has(wk + '_obj') ? wk + '_obj' : ['obj1', 'obj2', 'obj3'][alt];
    info.clouds = has(wk + '_dec') ? wk + '_dec' : (alt === 1 ? 'clouds_storm' : 'clouds_near');
    info.speed = 75 + Math.min(40, n * 0.4) + k * 5;
    info.boss = 'gen';
  }
  return info;
}

function makePlayer(i, cfg) {
  const Pl = planeDef(cfg.plane), A = attackDef(cfg.attack);
  const sup = (cfg.supers || []).map(id => superDef(id));
  const lives = planeLives(Pl);
  return {
    idx: i, pilotId: cfg.pilot, Pl, A, supers: [sup[0] || null, sup[1] || null, sup[2] || null], charge: [0, 0, 0],
    x: W / 2 + (i === 0 ? 0 : 1) * 0, y: H + 120, tx: W / 2, ty: H - 260, vx: 0, vy: 0, bank: 0,
    lives, maxLives: lives, inv: 0, hitT: 0, power: 1, shieldT: Pl.shield ? Pl.shield + 2.2 : 0, poseT: 0, helpCd: 6,
    fireT: 0, exT: 0, alive: true, deadT: 0, frameT: 0, beamTop: null, beamFx: 0, dragX: 0, dragY: 0,
    ctrl: 'touch', ptr: null, rage: 0, ghost: 0, slowAura: 0, hits: 0
  };
}

function newGame(num, opts) {
  const o = opts || {};
  const T = tourInfo(num);
  // сложность: сама подстраивается (SAVE.skill); ?diff=N и экран «Сложность (dev)» — для нас
  const D = o.diff ? CONTENT.diff[clamp(o.diff - 1, 0, CONTENT.diff.length - 1)] : SAVE.adaptOn ? diffAt(SAVE.skill) : CONTENT.diff[clamp(SAVE.diff - 1, 0, CONTENT.diff.length - 1)];
  const adapt = 1;
  const coop = o.coop !== undefined ? o.coop : SAVE.coop;
  G = {
    num, li: num - 1, lv: T, T, D, adapt, coop: !!coop, coopMode: coop,
    t: 0, scroll: 0, state: 'intro', stateT: 0,
    wave: -1, waveT: 0, pending: [], waveGap: 0,
    enemies: [], pb: [], eb: [], fx: [], fxTop: [], pickups: [], pops: [], objs: [], clouds: [], hazards: [], zaps: [], sups: [],
    objT: 0.5, cloudT: 0.2,
    boss: null, bossKey: T.boss,
    score: 0, combo: 0, comboT: 0, maxCombo: 0, coins: 0, hits: 0, kills: 0, spawned: 0, escaped: 0,
    shake: 0, stop: 0, flash: 0, slow: 1, slowE: 1, freeze: 0, magnet: null,
    diff: D.bspeed * TUNE.bulletSpeed * (0.85 + 0.15 * adapt),
    fireMul: D.fire * TUNE.enemyFire * adapt * (1 + (num - 1) * TUNE.tourRampFire),
    hpMul: D.hp * TUNE.enemyHp * adapt * (1 + (num - 1) * TUNE.tourRampHp),
    bossHpMul: D.boss * TUNE.bossHp * adapt,
    paused: false, checkpoint: !!o.atBoss, superUsed: 0, dmgDealt: 0, pickupsGot: {},
    events: [], players: []
  };
  const cfg1 = { pilot: o.pilot || SAVE.pilot, plane: o.plane || SAVE.plane, attack: o.attack || SAVE.attack, supers: o.supers || SAVE.supers };
  G.players.push(makePlayer(0, cfg1));
  if (coop) {
    const c2 = Object.assign({}, SAVE.p2);
    if (QS.get('p2pilot')) c2.pilot = QS.get('p2pilot');
    if (QS.get('p2plane')) c2.plane = QS.get('p2plane');
    if (!c2.supers.some(x => x)) c2.supers = defaultSupers();
    const p2 = makePlayer(1, c2);
    p2.ctrl = coop === 1 ? 'bot' : 'touch';
    G.players.push(p2);
    G.players[0].x = W * 0.35; G.players[1].x = W * 0.65;
  }
  G.player = G.players[0];
  for (const B of [BOT, BOT2]) { B.queue = []; B.next = 0; B.last = {}; }
  // незаметная помощь: после двух гибелей подряд — запасное сердечко
  if (SAVE.adaptOn && (SAVE.loseStreak || 0) >= 2 && !o.diff) for (const p of G.players) { p.lives++; p.maxLives++; }   // автопилот не тащит план прошлого тура
  G.worldBul = false;
  if (T.n > 1) { worldBullets(T.n); G.worldBul = has(wkey(T.n) + '_bul'); }
  G.edefs = T.n === 1 ? Object.assign({}, ENEMIES) : worldEnemies(T.n);
  funInit();
  G.waves = T.baseWaves ? scaleWaves(T.baseWaves, D.dens) : genWaves(num, G.edefs);
  if (o.atBoss) { G.wave = G.waves.length; G.state = 'intro'; }
  engineStart(G.player.Pl.engine || pilotEngine(G.player));
  playMusic(T.music);
  G.events.push('start');
  for (let i = 0; i < 4; i++) spawnObj(rnd(0, H * 0.9));
  for (let i = 0; i < 3; i++) spawnCloud(rnd(0, H));
  return G;
}
function pilotEngine(p) { return { ryzhik: 'engine_a', lastochka: 'engine_b', puzyr: 'engine_c' }[p.Pl.id] || ['engine_a', 'engine_b', 'engine_c'][p.Pl.id.length % 3]; }
// мир 1: готовые волны, плотность по сложности
function scaleWaves(waves, dens) {
  return waves.map(w => w.map(c => { const d = Object.assign({}, c); if (d.n) d.n = Math.max(1, Math.round(d.n * dens)); return d; }));
}

// ---------- фон ----------
// объекты-брак, которые не показываем (похожи на чужих персонажей и т. п.)
const BAD_OBJ = { w005_obj: [2] };
function spawnObj(y) {
  const n = nFrames(G.lv.obj), bad = BAD_OBJ[G.lv.obj] || [];
  let f = rndi(0, n - 1);
  if (G.lastObj === f) f = (f + 1) % n;
  for (let k = 0; k < n && bad.includes(f); k++) f = (f + 1) % n;
  G.lastObj = f;
  const side = Math.random() < 0.5 ? -1 : 1;
  const o = { f, x: W / 2 + side * rnd(160, 330), y: y === undefined ? -220 : y, size: rnd(170, 240), sp: rnd(0.9, 1.1), flip: Math.random() < 0.4 };
  if (y === undefined) funMark(o);
  if (o.hit === undefined && o.fun) o.hit = false;
  G.objs.push(o);
}
function spawnCloud(y) {
  const n = Math.min(5, nFrames(G.lv.clouds));
  G.clouds.push({ f: rndi(0, n - 1), x: Math.random() < 0.5 ? rnd(-60, 160) : rnd(W - 160, W + 60), y: y === undefined ? -260 : y, size: rnd(170, 270), sp: rnd(2.2, 2.9), flip: Math.random() < 0.5 });
}
function updateBg(dt) {
  const sp = G.lv.speed * (G.state === 'clear' ? 2.2 : 1);
  G.scroll += sp * dt;
  G.objT -= dt;
  if (G.objT <= 0) { spawnObj(); G.objT = rnd(3.6, 5.6); }
  G.cloudT -= dt;
  if (G.cloudT <= 0) { spawnCloud(); G.cloudT = rnd(2.4, 4.2); }
  for (const o of G.objs) o.y += sp * o.sp * dt;
  for (const c of G.clouds) c.y += sp * c.sp * dt;
  G.objs = G.objs.filter(o => o.y < H + 300);
  G.clouds = G.clouds.filter(c => c.y < H + 300);
}
function drawBg() {
  const img = IMAGES[G.lv.bg];
  if (img) {
    const th = W * img.height / img.width;
    let off = (G.scroll * 0.45) % th;
    // фон печётся один раз в размер экрана — иначе телефон каждый кадр масштабирует 1024×1536 (60 % времени кадра)
    const hh = Math.ceil(th) + 1;
    const key = 'bg:' + G.lv.bg;
    if (G.bgKey !== key) { for (const k of [...BAKE.keys()]) if (k.startsWith('bg:') && k !== key) BAKE.delete(k); G.bgKey = key; }
    const c = baked(key, W, hh, g => { g.drawImage(img, 0, 0, W, hh); return true; });
    for (let y = off - th; y < H; y += th) blit(c, 0, Math.floor(y), W, hh);
  } else { ctx.fillStyle = '#7ec8e3'; ctx.fillRect(0, 0, W, H); }
  for (const o of G.objs) { if (o.hit) continue; funDrawObjGlow(o); spr(G.lv.obj, o.f, o.x, o.y, o.size, { flip: o.flip }); }
  if (G.lv.tint) { ctx.fillStyle = G.lv.tint; ctx.fillRect(0, 0, W, H); }
  for (const c of G.clouds) spr(G.lv.clouds, c.f, c.x, c.y, c.size, { flip: c.flip, alpha: 0.7 });
}

// ---------- эффекты ----------
function fx(key, f0, n, x, y, size, o) {
  const e = Object.assign({ key, f0, n, x, y, size, fps: 14, t: 0, vx: 0, vy: 0, rot: 0, vr: 0, alpha: 1, grow: 0, fade: false, loop: false }, o || {});
  e.life = e.life || n / e.fps;
  (e.top ? G.fxTop : G.fx).push(e);
  return e;
}
function boom(x, y, size, o) { fx('fx_explosion', 0, 8, x, y, size, Object.assign({ fps: 16 }, o)); }
function spark(x, y, s) { fx('fx_small', 0, 4, x + rnd(-6, 6), y + rnd(-6, 6), s || 46, { fps: 24, rot: rnd(0, 6) }); }
function poof(x, y, s, o) { fx('fx_small', 4, 4, x, y, s || 70, Object.assign({ fps: 12, vy: -20 }, o)); }
function smoke(x, y, s) { fx('fx_small', 12, 4, x, y, s || 40, { fps: 10, vy: G.lv.speed * 0.6, vx: rnd(-20, 20), grow: 0.8 }); }
function dizzy(x, y, s, life) { return fx('fx_small', 8, 4, x, y, s || 60, { fps: 10, loop: true, life: life || 1.2 }); }
function popText(str, x, y, color, size) { G.pops.push({ str, x, y, color: color || '#ffe27a', size: size || 30, t: 0 }); }
function updateFx(list, dt) {
  for (const e of list) {
    e.t += dt; e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
    if (e.follow) { e.x = e.follow.x + (e.fdx || 0); e.y = e.follow.y + (e.fdy || 0); }
  }
  return list.filter(e => e.t < e.life);
}
function drawFx(list) {
  for (const e of list) {
    const fi = e.loop ? Math.floor(e.t * e.fps) % e.n : Math.min(e.n - 1, Math.floor(e.t * e.fps));
    const k = 1 + e.grow * e.t;
    const a = e.fade ? e.alpha * (1 - e.t / e.life) : e.alpha;
    spr(e.key, e.f0 + fi, e.x, e.y, e.size * k, { rot: e.rot, alpha: a });
  }
}

// ---------- игроки ----------
const alivePlayers = () => G.players.filter(p => p.alive);
// ближайший живой игрок к точке — цель врагов
function tgt(x, y) {
  let best = null, bd = 1e12;
  for (const p of G.players) { if (!p.alive) continue; const d = dist2(x || p.x, y || p.y, p.x, p.y); if (d < bd) { bd = d; best = p; } }
  return best || G.players[0];
}
function playerFrame(p) {
  const P = p.Pl;
  if (!p.alive) return { key: P.moves, i: 3, flip: false };
  if (G.state === 'clear' || G.state === 'outro') return { key: P.moves, i: 5, flip: false };
  if (p.hitT > 0.3) return { key: P.moves, i: 2, flip: false };
  if (p.hitT > 0) return { key: P.moves, i: 3, flip: false };
  if (p.poseT > 0) return { key: P.moves, i: 4, flip: false };
  const b = p.bank;
  if (Math.abs(b) > 0.55) return { key: P.moves, i: 1, flip: b > 0 };
  if (Math.abs(b) > 0.2) return { key: P.moves, i: 0, flip: b > 0 };
  return { key: P.fly, i: Math.floor(p.frameT * 14) % 4, flip: false };
}
// какой палец ведёт какой самолёт: в игре вдвоём палец берёт ближайший свободный самолёт
function assignPointers() {
  const humans = G.players.filter(p => p.ctrl === 'touch');
  for (const p of humans) if (p.ptr !== null && !INPUT.ptrs[p.ptr]) p.ptr = null;
  for (const [id, q] of Object.entries(INPUT.ptrs)) {
    if (q.onUi || q.owner !== null) continue;
    let best = null, bd = 1e12;
    for (const p of humans) { if (p.ptr !== null) continue; const d = dist2(q.sx, q.sy, p.x, p.y); if (d < bd) { bd = d; best = p; } }
    if (best) { best.ptr = id; q.owner = best.idx; best.dragX = best.x - q.x; best.dragY = best.y - q.y; }
    else q.owner = -1;
  }
}
function updatePlayer(p, dt) {
  p.frameT += dt;
  p.inv = Math.max(0, p.inv - dt);
  p.hitT = Math.max(0, p.hitT - dt);
  p.poseT = Math.max(0, p.poseT - dt);
  p.shieldT = Math.max(0, p.shieldT - dt);
  p.helpCd = Math.max(0, p.helpCd - dt);
  p.slowAura = Math.max(0, p.slowAura - dt);
  if (!p.alive) {
    p.deadT += dt;
    if (p.y < H + 300) { p.vy += 700 * dt; p.y += p.vy * dt; p.x += p.vx * dt; if (Math.random() < dt * 30) smoke(p.x + rnd(-10, 10), p.y); }
    return;
  }
  const ox = p.x, oy = p.y;
  const ctrl = G.state === 'play' || G.state === 'boss' || G.state === 'bossIntro' || G.state === 'waveGap';
  if (G.state === 'intro') {
    p.ty = H - 260; p.tx = G.players.length > 1 ? W * (p.idx ? 0.65 : 0.35) : W / 2;
  } else if (G.state === 'clear') {
    p.tx = p.x;
  } else if (ctrl) {
    const bot = p.idx === 0 ? (BOT.on ? BOT : null) : (p.ctrl === 'bot' ? BOT2 : null);
    if (bot) {
      bot.update(dt, p);
      p.tx = bot.tx; p.ty = bot.ty;
    } else if (G.players.length > 1 && p.ctrl === 'touch') {
      const q = p.ptr !== null ? INPUT.ptrs[p.ptr] : null;
      if (q) { p.tx = q.x + p.dragX; p.ty = q.y + p.dragY; }
    } else if (INPUT.down && !INPUT.onUi) {
      // самолёт следует за пальцем со сдвигом (палец не закрывает самолёт)
      if (INPUT.grabbed !== INPUT.id) { INPUT.grabbed = INPUT.id; p.dragX = p.x - INPUT.x; p.dragY = p.y - INPUT.y; }
      p.tx = INPUT.x + p.dragX; p.ty = INPUT.y + p.dragY;
    } else {
      INPUT.grabbed = null;
    }
    // клавиатура (для ПК): игрок 1 — стрелки/WASD + пробел, игрок 2 — IJKL + Enter
    const K = INPUT.keys; let kx = 0, ky = 0;
    if (p.idx === 0) {
      if (K.ArrowLeft || K.KeyA) kx -= 1; if (K.ArrowRight || K.KeyD) kx += 1;
      if (K.ArrowUp || K.KeyW) ky -= 1; if (K.ArrowDown || K.KeyS) ky += 1;
      if (K.Space) { K.Space = false; trySuper(p); }
      if (K.KeyE) { K.KeyE = false; tryHelp(p); }
    } else if (p.ctrl === 'touch') {
      if (K.KeyJ) kx -= 1; if (K.KeyL) kx += 1; if (K.KeyI) ky -= 1; if (K.KeyK) ky += 1;
      if (K.Enter) { K.Enter = false; trySuper(p); }
      if (K.KeyO) { K.KeyO = false; tryHelp(p); }
    }
    if (kx || ky) { p.tx = p.x + kx * 60; p.ty = p.y + ky * 60; }
  }
  p.tx = clamp(p.tx, 40, W - 40); p.ty = clamp(p.ty, 120, H - 70);
  if (G.state === 'clear') p.ty = p.y - 700 * dt * (G.stateT > 1.2 ? 1 : 0);
  const follow = Math.min(1, dt * 16 * (p.Pl.speed || 1) * (G.followK || 1));   // лёд: самолёт скользит
  p.x += (p.tx - p.x) * follow; p.y += (p.ty - p.y) * follow;
  p.vx = (p.x - ox) / Math.max(dt, 1e-4); p.vy = (p.y - oy) / Math.max(dt, 1e-4);
  p.bank = lerp(p.bank, clamp(p.vx / 520, -1, 1), Math.min(1, dt * 10));
  if (p.idx === 0) engineSet(1 + clamp(Math.hypot(p.vx, p.vy) / 2400, 0, 0.3) + (p.poseT > 0 ? 0.25 : 0));
  p.exT -= dt;
  if (p.exT <= 0) {
    p.exT = 0.05;
    fx('fx_engine', 0, 4, p.x + rnd(-8, 8) - p.bank * 10, p.y + PLAYER_SIZE * 0.5, rnd(26, 36), { fps: 12, vy: G.lv.speed + 140, vx: rnd(-25, 25), fade: true });
  }
  if (Math.hypot(p.vx, p.vy) > 700 && Math.random() < dt * 20) fx('fx_engine', 4, 4, p.x + rnd(-40, 40), p.y + 30, 90, { fps: 16, vy: 400, fade: true });
  if (ctrl || G.state === 'intro') shootAttack(p, dt);
}

function playerHit(p, src) {
  if (!p || !p.alive || p.inv > 0 || p.ghost > 0 || G.state === 'clear' || G.state === 'outro') return false;
  if (p.shieldT > 0) {
    p.shieldT = 0; p.inv = 1.0;
    if (has('fx_shield')) fx('fx_shield', 4, 4, p.x, p.y, 200, { fps: 14 }); else fx('fx_small', 4, 4, p.x, p.y, 200, { fps: 14 });
    sfx('pop', { vol: 1 }); sfx('shield_break');
    eatBullets(p.x, p.y, 180);
    G.events.push('shieldBreak');
    return true;
  }
  // броня самолёта: часть попаданий отскакивает
  if (p.Pl.armor && Math.random() < p.Pl.armor) {
    p.inv = 0.6; sfx('clank', { vol: 0.8 }); popText('Броня!', p.x, p.y - 90, '#cfe3ff', 30);
    for (let i = 0; i < 4; i++) spark(p.x + rnd(-30, 30), p.y + rnd(-30, 30), 40);
    eatBullets(p.x, p.y, 120); G.events.push('armor'); return true;
  }
  p.lives--; G.hits++; p.hits++;
  p.inv = 2.0; p.hitT = 0.65;
  G.shake = 16; G.stop = 0.07;
  G.combo = 0;
  sfx('bonk', { vary: 0.05 }); sfx('voice_hurt', { vary: 0.04, who: p.pilotId });
  for (let i = 0; i < 6; i++) spark(p.x + rnd(-40, 40), p.y + rnd(-40, 40), 50);
  const dz = dizzy(p.x, p.y - 50, 70, 1.1); dz.follow = p; dz.fdy = -50;
  eatBullets(p.x, p.y, 160);
  G.events.push('hit:' + (src || '?') + (p.idx ? ':p2' : ''));
  if (p.lives <= 0) {
    p.alive = false; p.vy = -260; p.vx = rnd(-80, 80); p.deadT = 0;
    sfx('fall'); sfx('boom_big');
    boom(p.x, p.y, 180);
    G.events.push('dead' + (p.idx ? ':p2' : ''));
    if (!alivePlayers().length) {
      engineStop();
      G.state = 'dead'; G.stateT = 0;
    }
  }
  return true;
}

function drawPlayer(p) {
  if (p.y > H + 200) return;
  const fr = playerFrame(p);
  const blink = p.inv > 0 && p.alive && p.poseT <= 0 && Math.floor(p.inv * 14) % 2 === 0;
  const bob = Math.sin(G.t * 3.2 + p.idx) * 3;
  let sx = 1, sy = 1;
  if (p.hitT > 0.4) { const k = (p.hitT - 0.4) / 0.25; sx = 1 + 0.18 * k; sy = 1 - 0.15 * k; }
  const rot = !p.alive ? p.deadT * 7 : p.bank * 0.1;
  if (!p.alive) sx = Math.cos(p.deadT * 12);
  spr(fr.key, fr.i, p.x, p.y + bob, PLAYER_SIZE * (p.Pl.scale || 1), { flip: fr.flip, sx, sy, rot, alpha: blink ? 0.35 : (p.ghost > 0 ? 0.6 : 1), white: p.hitT > 0.5 ? 0.8 : 0 });
  if (p.shieldT > 0) {
    const fade = p.shieldT < 2 ? (Math.floor(p.shieldT * 8) % 2 ? 0.4 : 0.9) : 0.9;
    if (has('fx_shield')) spr('fx_shield', Math.floor(G.t * 8) % 4, p.x, p.y + bob, 190, { alpha: fade });
    else spr('fx_engine', 8 + Math.floor(G.t * 8) % 4, p.x, p.y + bob, 190, { alpha: fade });
  }
  if (p.slowAura > 0) spr('fx_engine', 12 + Math.floor(G.t * 8) % 4, p.x, p.y, 300, { alpha: 0.25 });
  if (G.players.length > 1 && p.alive) text(p.idx ? '2' : '1', p.x + 58, p.y + 40, 30, p.idx ? '#9fe3ff' : '#ffd34d', { font: 'n' });
}

// ---------- очки, комбо ----------
function addScore(v, x, y) {
  const mult = 1 + Math.floor(G.combo / 4);
  G.score += v * Math.min(mult, 12);
  if (x !== undefined) popText('' + v * Math.min(mult, 12), x, y, '#fff1a8', 26);
}

// ---------- враги ----------
function spawnEnemy(type, x, y, beh, extra) {
  const def = G.edefs[type] || ENEMIES[type];
  const e = Object.assign({
    type, def, x, y, beh, t: 0, hp: def.hp * G.hpMul, dead: false, falling: false,
    flash: 0, hitT: 0, sq: 0, fireT: rnd(1.0, 2.6) / G.fireMul, anim: rnd(0, 1), wave: G.wave, vx: 0, vy: 0, rot: 0, att: 0, vuln: false
  }, extra || {});
  traitInit(e);
  G.enemies.push(e); G.spawned++;
  if (!G.seen) G.seen = {};
  if (!G.seen[type]) { G.seen[type] = 1; G.events.push('enemy:' + type); }
  return e;
}

function runSpawn(cmd) {
  const n = cmd.n || 1, type = cmd.type;
  const add = (delay, f) => G.pending.push({ at: G.waveT + delay, f });
  const dropIdx = cmd.drop ? rndi(0, (cmd.xs ? cmd.xs.length : n) - 1) : -1;
  const drop = (i) => i === dropIdx ? cmd.drop : null;
  if (cmd.fn === 'row') {
    for (let i = 0; i < n; i++) {
      const x = 90 + (W - 180) * (n === 1 ? 0.5 : i / (n - 1));
      add(i * 0.12, () => spawnEnemy(type, x, -70, 'form', { ax: x, ay: cmd.y, ph: i * 0.7, drop: drop(i) }));
    }
  } else if (cmd.fn === 'vee') {
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      const x = W / 2 + k * 74, y = cmd.y - Math.abs(k) * 46;
      add(Math.abs(k) * 0.15, () => spawnEnemy(type, x, -70, 'form', { ax: x, ay: y, ph: k * 0.5, drop: drop(i) }));
    }
  } else if (cmd.fn === 'snake') {
    for (let i = 0; i < n; i++) add(i * 0.26, () => spawnEnemy(type, W / 2, -60, 'snake', { side: cmd.side, drop: drop(i) }));
  } else if (cmd.fn === 'dive') {
    for (let i = 0; i < n; i++) add(i * 0.65, () => { const x = rnd(110, W - 110); spawnEnemy(type, x, -70, 'dive', { ax: x, ay: rnd(140, 280), drop: drop(i) }); });
  } else if (cmd.fn === 'turret') {
    cmd.xs.forEach((fx_, i) => add(i * 0.3, () => spawnEnemy(type, W * fx_, -90, 'turret', { ax: W * fx_, ay: cmd.y + rnd(-20, 20), ph: i, drop: drop(i) })));
  } else if (cmd.fn === 'shield') {
    cmd.xs.forEach((fx_, i) => add(i * 0.35, () => spawnEnemy(type, W * fx_, -90, 'shield', { ax: W * fx_, ay: rnd(170, 250), drop: drop(i) })));
  } else if (cmd.fn === 'kamikaze') {
    for (let i = 0; i < n; i++) add(i * 0.42, () => spawnEnemy(type, rnd(80, W - 80), -60, 'kami', { drop: drop(i) }));
  }
}

function enemyFire(e) {
  const n0 = G.eb.length;
  enemyFire0(e);
  if (e.trait === 'boomerang') for (let i = n0; i < G.eb.length; i++) traitBullet(e, G.eb[i]);
}
function enemyFire0(e) {
  const p = tgt(e.x, e.y), d = G.diff;
  if (!p.alive || e.y < 30 || e.y > H * 0.72) return;
  const aim = Math.atan2(p.y - e.y, p.x - e.x);
  const S = (k, a, sp, o) => ebullet(k, e.x, e.y + e.def.r * 0.5, Math.cos(a) * sp * d, Math.sin(a) * sp * d, o);
  if (e.def.own) {
    const b = e.def.bul || 'drop';
    switch (e.def.arche) {
      case 'form': case 'snake': S(b, aim, 260); sfx('drip', { vol: 0.5, gap: 0.12, rate: 0.8 }); break;
      case 'turret': for (const k of [-1, 0, 1]) S(b, aim + k * 0.3, 255); sfx('cannon', { vol: 0.7 }); break;
      case 'shield': S(b, aim, 330, { ay: 60 }); sfx('throw', { vol: 0.6 }); break;
    }
    return;
  }
  switch (e.type) {
    case 'cloudlet': S('drop', Math.PI / 2 + clamp(aim - Math.PI / 2, -0.25, 0.25), 255); sfx('drip', { vol: 0.5, gap: 0.12 }); break;
    case 'bee': S('honey', aim, 250); sfx('buzz', { vol: 0.4, gap: 0.2 }); break;
    case 'balloon': for (const k of [-1, 0, 1]) S('shoe', aim + k * 0.3, 255); sfx('cannon', { vol: 0.7 }); break;
    case 'umbrella': S('can', aim, 330, { ay: 60 }); sfx('throw', { vol: 0.6 }); break;
    case 'gramophone': for (let k = -2; k <= 2; k++) S('note', Math.PI / 2 + k * 0.32 + clamp(aim - Math.PI / 2, -0.4, 0.4), 210, { wave: 70 }); sfx('notes', { vol: 0.7 }); break;
  }
}

function updateEnemies(dtR) {
  const frozen = G.freeze > 0;
  const dt = dtR * G.slowE;
  for (const e of G.enemies) {
    const p = tgt(e.x, e.y);
    e.t += frozen && !e.falling ? 0 : dt; e.anim += dt;
    e.flash = Math.max(0, e.flash - dtR); e.flashCd = Math.max(0, (e.flashCd || 0) - dtR); e.hitT = Math.max(0, e.hitT - dtR);
    e.sq = Math.max(0, e.sq - dtR * 4);
    if (e.falling) {
      e.vy += 900 * dtR; e.y += e.vy * dtR; e.x += e.vx * dtR; e.rot += e.vr * dtR;
      e.smokeT = (e.smokeT || 0) - dtR;
      if (e.smokeT <= 0) { e.smokeT = 0.05; smoke(e.x, e.y, e.def.size * 0.4); }
      if (e.y > H + 120 || e.t > 2.2) e.gone = true;
      continue;
    }
    if (frozen) { collideEnemy(e); continue; }
    const sway = Math.sin(e.t * 1.3 + (e.ph || 0));
    switch (e.beh) {
      case 'form': {
        e.x = lerp(e.x, e.ax + sway * 26, Math.min(1, dt * 4));
        e.y = e.t < 1.3 ? lerp(-70, e.ay, easeOutBack(e.t / 1.3)) : e.ay + (e.t - 1.3) * 16;
        if (e.t > 15) e.y += (e.t - 15) * 160 * dt * 6;
        break;
      }
      case 'snake': {
        const s = e.t;
        e.y = -60 + 175 * s;
        e.x = W / 2 + e.side * 235 * Math.sin(s * 1.55);
        e.rot = Math.cos(s * 1.55) * e.side * 0.25;
        break;
      }
      case 'dive': {
        if (e.t < 1.0) { e.y = lerp(-70, e.ay, easeOutBack(e.t)); e.x = e.ax; }
        else if (e.t < 1.9) { e.att = 1; e.x = e.ax + Math.sin(e.t * 40) * 4; if (!e.aimed) { e.aimed = true; sfx('caw', { vol: 0.7 }); } }
        else {
          if (e.att === 1) {
            e.att = 2;
            const a = Math.atan2(p.y - e.y, p.x - e.x);
            e.vx = Math.cos(a) * 160; e.vy = Math.sin(a) * 160; sfx('dive', { vol: 0.6 });
          }
          const sp = Math.min(880 * G.diff, Math.hypot(e.vx, e.vy) + 1300 * dt);
          const a = Math.atan2(e.vy, e.vx);
          e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp;
          e.x += e.vx * dt; e.y += e.vy * dt;
          e.rot = a - Math.PI / 2;
        }
        break;
      }
      case 'turret': {
        e.y = e.t < 1.8 ? lerp(-90, e.ay, easeOutBack(e.t / 1.8)) : e.ay + Math.sin(e.t * 0.9) * 10;
        e.x = e.ax + Math.sin(e.t * 0.6 + e.ph) * 50;
        if (e.t > 20) e.y = e.ay + (e.t - 20) * (e.t - 20) * 120;
        break;
      }
      case 'shield': {
        e.y = e.t < 1.6 ? lerp(-90, e.ay, ease(e.t / 1.6)) : e.ay + (e.t - 1.6) * 24;
        e.x = e.ax + Math.sin(e.t * 0.7) * 30;
        break;
      }
      case 'kami': {
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        if (e.ang === undefined) e.ang = Math.PI / 2;
        let d = a - e.ang; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        if (e.y < p.y - 60) e.ang += clamp(d, -2.0 * dt, 2.0 * dt);
        const sp = Math.min(310, 150 + e.t * 70) * G.diff;
        e.x += Math.cos(e.ang) * sp * dt; e.y += Math.sin(e.ang) * sp * dt;
        if (Math.random() < dt * 15) spark(e.x, e.y - e.def.size * 0.45, 24);
        break;
      }
    }
    traitUpdate(e, dt, p);
    if (e.gone) continue;
    // стрельба
    const shooter = e.def.own ? ['form', 'turret', 'shield', 'snake'].includes(e.def.arche) : (e.beh !== 'snake' && e.beh !== 'dive' && e.beh !== 'kami' || e.type === 'bee');
    if (shooter) {
      if (e.def.shield) {
        // цикл: щит 2.4 c, атака 1.0 c (открыт)
        const cyc = (e.t - 1.6) % 3.4;
        const was = e.vuln;
        e.vuln = e.t > 1.6 && cyc > 2.4;
        e.att = e.vuln ? 2 : (cyc > 2.0 && e.t > 1.6 ? 1 : 0);
        if (e.vuln && !was) enemyFire(e);
      } else if (e.type !== 'crow' && e.type !== 'bomb') {
        e.fireT -= dt;
        const rate = { cloudlet: [2.6, 4.4], bee: [3.0, 5.0], balloon: [2.1, 2.8], gramophone: [2.8, 3.4] }[e.type] || (e.def.arche === 'turret' ? [2.2, 2.9] : e.def.arche === 'snake' ? [3.2, 5.2] : [2.6, 4.4]);
        if (e.fireT < 0.35 && e.fireT + dt >= 0.35) e.att = 1;
        if (e.fireT <= 0 && G.funDizzy > 0) e.fireT = 0.5;
        if (e.fireT <= 0) { enemyFire(e); e.att = 2; e.attT = 0.25; e.fireT = rnd(rate[0], rate[1]) / G.fireMul; }
        if (e.att === 2) { e.attT -= dt; if (e.attT <= 0) e.att = 0; }
      }
    }
    collideEnemy(e);
    if (e.y > H + 120 || e.x < -200 || e.x > W + 200) { e.gone = true; G.escaped++; }
  }
  G.enemies = G.enemies.filter(e => !e.gone);
}
function collideEnemy(e) {
  if (e.hidden) return;
  for (const p of G.players) {
    if (!p.alive || e.dead) continue;
    if (dist2(e.x, e.y, p.x, p.y) < (e.def.r * 0.8 + 22) * (e.def.r * 0.8 + 22)) {
      if (p.poseT > 0 || p.ghost > 0) hurtEnemy(e, 50, e.x, e.y, false, p);
      else if (playerHit(p, e.type)) hurtEnemy(e, e.type === 'bomb' || e.def.arche === 'kami' ? 99 : 8, e.x, e.y, false, p);
    }
  }
}

function hurtEnemy(e, dmg, x, y, quiet, p) {
  if (e.dead) return;
  if (G.freeze > 0) dmg *= 1.5;
  dmg = traitHurt(e, dmg);
  if (!dmg) { if (Math.random() < 0.3) spark(x, y, 36); return; }
  e.hp -= dmg;
  G.dmgDealt += dmg;
  chargeSupers(p || G.player, dmg);
  if (e.flash <= 0 && (e.flashCd || 0) <= 0) {
    e.flash = 0.06; e.flashCd = 0.16; e.hitT = 0.1; e.sq = 1;
    if (!quiet || Math.random() < 0.3) spark(x, y, 44);
    sfx('hit', { vol: 0.35, gap: 0.045 });
  }
  if (e.hp <= 0) killEnemy(e, p);
}

function killEnemy(e, p) {
  e.dead = true; e.falling = true; e.t = 0;
  traitKill(e, p);
  e.vy = -rnd(120, 220); e.vx = rnd(-120, 120); e.vr = rnd(5, 9) * (Math.random() < 0.5 ? -1 : 1);
  G.kills++;
  G.combo++; G.comboT = 1.6; G.maxCombo = Math.max(G.maxCombo, G.combo);
  chargeSupers(p || G.player, 4);
  addScore(e.def.score, e.x, e.y - 30);
  const big = e.def.hp >= 12;
  boom(e.x, e.y, e.def.size * (big ? 2.2 : 1.5), { fps: big ? 14 : 18 });
  poof(e.x + rnd(-20, 20), e.y + rnd(-20, 20), e.def.size * 0.9);
  const dz = dizzy(e.x, e.y - e.def.size * 0.45, e.def.size * 0.6, 1.0); dz.follow = e; dz.fdy = -e.def.size * 0.45;
  sfx(big ? 'boom_big' : 'boom_small', { vol: big ? 0.9 : 0.6, gap: 0.05 });
  sfx(pick(['pop', 'bdysh', 'boing', 'poof']), { vol: 0.5, gap: 0.09 });
  if (Math.random() < 0.35 || big) sfx('fall', { vol: 0.4, gap: 0.5 });
  if (e.type === 'bomb' || e.def.arche === 'kami') { // взрыв бомбы задевает соседей
    boom(e.x, e.y, 240); G.shake = Math.max(G.shake, 8);
    const ex = e.x, ey = e.y, g = G;
    setTimeout(() => G === g && damageArea(ex, ey, 120, 10, false, p), 60);
    sfx('boom_big', { vol: 0.8 });
  }
  if (big) G.shake = Math.max(G.shake, 6);
  if (e.drop) dropPickup(e.drop, e.x, e.y);
  else if (Math.random() < e.def.drop * 0.9) dropPickup('coin', e.x, e.y);
  if (Math.random() < 0.02) dropPickup('battery', e.x, e.y);
  if (big) { for (let i = 0; i < 3; i++) dropPickup('coin', e.x + rnd(-30, 30), e.y + rnd(-20, 20)); }
}

function drawEnemies() {
  for (const e of G.enemies) {
    let fi;
    if (e.falling) fi = 7;
    else if (e.hitT > 0) fi = 6;
    else if (e.att === 1) fi = 4;
    else if (e.att === 2) fi = 5;
    else fi = Math.floor(e.anim * 10) % 4;
    const q = e.sq;
    const sx = (1 + 0.22 * q) * (e.falling ? Math.cos(e.t * 13) : 1), sy = 1 - 0.18 * q;
    const wob = e.falling ? 0 : Math.sin(e.anim * 4) * 0.05 + (e.taunting ? Math.sin(G.t * 20) * 0.12 : 0) + (e.fear > 0 ? Math.sin(G.t * 30) * 0.15 : 0);
    spr(e.def.key, fi, e.x, e.y, e.def.size * (e.small || 1), { rot: (e.rot || 0) + wob + (e.falling ? e.t * e.vr * 0.3 : 0), sx, sy, white: e.flash > 0 ? 0.85 : 0, alpha: e.hidden ? 0.25 : undefined });
    traitDraw(e);
  }
}

// ---------- пули врагов ----------
function ebullet(kind, x, y, vx, vy, o) {
  const d = EBUL[kind] || EBUL.drop;
  if (!G.seenB) G.seenB = {};
  if (!G.seenB[kind]) { G.seenB[kind] = 1; G.events.push('bullet:' + kind); }
  const b = Object.assign({ kind, d, x, y, vx, vy, ax: 0, ay: 0, t: 0, r: d.r, rot: 0, wave: 0 }, o || {});
  G.eb.push(b);
  return b;
}
function updateEB(dtR) {
  const dt = dtR * G.slowE;
  for (const b of G.eb) {
    let k = 1;
    for (const p of G.players) if (p.slowAura > 0 && dist2(b.x, b.y, p.x, p.y) < 300 * 300) k = 0.45;
    const d = dt * k;
    b.t += d;
    b.vx += b.ax * d; b.vy += b.ay * d;
    if (b.homing && b.t < b.homing) {
      const p = tgt(b.x, b.y);
      const a = Math.atan2(p.y - b.y, p.x - b.x), cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy);
      let dd = a - cur; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      const na = cur + clamp(dd, -(b.turn || 1.5) * d, (b.turn || 1.5) * d);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    let wx = 0;
    if (b.wave) wx = Math.cos(b.t * 6) * b.wave;
    b.x += (b.vx + wx) * d; b.y += b.vy * d;
    if (b.bounce && (b.x < 15 || b.x > W - 15)) { b.vx = -b.vx; b.bounce--; b.x = clamp(b.x, 15, W - 15); }
    if (b.burst && b.t > b.burst) {
      b.dead = true; boom(b.x, b.y, 110, { fps: 20 }); sfx('pop', { vol: 0.6 });
      const nk = b.burstKind || 'star', nn = b.burstN || 8;
      for (let i = 0; i < nn; i++) { const a = i * Math.PI * 2 / nn + 0.2; ebullet(nk, b.x, b.y, Math.cos(a) * 230 * G.diff, Math.sin(a) * 230 * G.diff); }
    }
    if (b.hatch && b.t > b.hatch) {
      b.dead = true; poof(b.x, b.y, 70); sfx('chirp', { vol: 0.7 });
      const c = ebullet('chick', b.x, b.y, 0, 230 * G.diff, { homing: 1.4, turn: 2.6 });
    }
    if (b.y > H + 80 || b.y < -200 || b.x < -120 || b.x > W + 120) b.dead = true;
    if (b.life && b.t > b.life) b.dead = true;
    if (!b.dead) {
      for (const p of G.players) {
        if (!p.alive || p.inv > 0) continue;
        const rr = b.r + 16;
        if (dist2(b.x, b.y, p.x, p.y - 4) < rr * rr) { if (playerHit(p, b.kind)) { b.dead = true; break; } }
      }
    }
  }
  G.eb = G.eb.filter(b => !b.dead);
}
function drawEB() {
  const fix = has('shots_boss2');
  for (const b of G.eb) {
    const d = b.d;
    let sheet = d.sheet || 'shots_enemy';
    let fi = d.sheet ? d.f + (d.n > 1 ? Math.floor(b.t * 8) % d.n : 0) : d.f + (Math.floor(b.t * 8) % 2);
    if (fix && (b.kind === 'duck' || b.kind === 'feather')) { sheet = 'shots_boss2'; fi = (b.kind === 'duck' ? 0 : 2) + (Math.floor(b.t * 10) % 2); }
    let rot = d.spin ? b.t * d.spin : 0;
    if (b.kind === 'feather' || b.kind === 'duck' || d.orient) rot = Math.atan2(b.vy, b.vx) - Math.PI / 2;
    if (b.kind === 'chick') rot = Math.sin(b.t * 14) * 0.2;
    spr(sheet, fi, b.x, b.y, (b.size || d.size), { rot, sx: b.kind === 'bubble' ? 1 + Math.sin(b.t * 9) * 0.08 : 1 });
  }
}

// ---------- бонусы ----------
const PICK = { coin: 0, power: 4, shield: 5, heart: 6, battery: 7 };
function dropPickup(kind, x, y) {
  G.pickups.push({ kind, x, y, vx: rnd(-60, 60), vy: -rnd(140, 220), t: 0 });
}
function updatePickups(dt) {
  for (const k of G.pickups) {
    k.t += dt;
    let p = G.magnet && G.magnet.alive ? G.magnet : tgt(k.x, k.y);
    const d2 = dist2(k.x, k.y, p.x, p.y);
    if (p.alive && (d2 < 190 * 190 || G.magnet || (k.kind === 'coin' && G.state === 'waveGap'))) {
      const a = Math.atan2(p.y - k.y, p.x - k.x), sp = 700;
      k.vx = lerp(k.vx, Math.cos(a) * sp, dt * 8); k.vy = lerp(k.vy, Math.sin(a) * sp, dt * 8);
    } else {
      k.vy = Math.min(k.vy + 300 * dt, 110); k.vx *= 0.97;
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
    if (p.alive && d2 < 52 * 52) { collect(k, p); k.dead = true; }
    if (k.y > H + 60) k.dead = true;
  }
  G.pickups = G.pickups.filter(k => !k.dead);
}
function collect(k, p) {
  G.pickupsGot[k.kind] = (G.pickupsGot[k.kind] || 0) + 1;
  fx('fx_engine', 12, 4, k.x, k.y, 90, { fps: 16 });
  if (k.kind === 'coin') { G.coins++; addScore(25); sfx('coin', { vol: 0.5, gap: 0.03 }); return; }
  sfx('powerup');
  if (k.kind === 'power') {
    if (p.power < 4) { p.power++; popText('Пушки +1!', p.x, p.y - 100, '#ffd34d', 34); sfx('voice_power', { vary: 0.03, who: p.pilotId }); }
    else { addScore(1000, p.x, p.y - 100); }
  }
  if (k.kind === 'shield') { p.shieldT = 10; popText('Щит!', p.x, p.y - 100, '#9fe3ff', 34); }
  if (k.kind === 'heart') {
    if (p.lives < p.maxLives + 1) { p.lives++; popText('+1 жизнь', p.x, p.y - 100, '#ff9aa6', 34); }
    else addScore(1000, p.x, p.y - 100);
  }
  if (k.kind === 'battery') { for (let s = 0; s < 3; s++) p.charge[s] = Math.min(1, p.charge[s] + 0.4); popText('Заряд!', p.x, p.y - 100, '#fff27a', 34); }
}
function drawPickups() {
  for (const k of G.pickups) {
    const bob = Math.sin(k.t * 5) * 4;
    if (k.kind === 'coin') spr('pickups', Math.floor(k.t * 12) % 4, k.x, k.y + bob, 40);
    else {
      const s = 62 * (1 + Math.sin(k.t * 7) * 0.06);
      spr('fx_engine', 12 + Math.floor(k.t * 10) % 4, k.x, k.y + bob, 96, { alpha: 0.6 });
      spr('pickups', PICK[k.kind], k.x, k.y + bob, s);
    }
  }
}

// ---------- волны ----------
function startWave(i) {
  G.wave = i; G.waveT = 0; G.pending = [];
  const cmds = G.waves[i];
  for (const c of cmds) G.pending.push({ at: c.at || 0, f: () => runSpawn(c) });
  G.events.push('wave:' + (i + 1));
  if (i > 0) sfx('whistle', { vol: 0.35 });
}
function waveAlive() {
  let n = 0;
  for (const e of G.enemies) if (!e.dead && e.wave === G.wave) n++;
  return n;
}
function updateWaves(dt) {
  G.waveT += dt;
  const due = G.pending.filter(s => s.at <= G.waveT);
  G.pending = G.pending.filter(s => s.at > G.waveT);
  for (const s of due) s.f();
  if (G.pending.length === 0 && G.waveT > 5 && (waveAlive() === 0 || G.waveT > 18)) {
    const last = G.wave >= G.waves.length - 1;
    if (last) {
      if (waveAlive() === 0) {
        if (G.bossKey) { G.state = 'bossIntro'; G.stateT = 0; startBoss(); }
        else { levelClear(); }
      }
    } else { G.state = 'waveGap'; G.stateT = 0; }
  }
}

function levelClear() {
  if (G.state === 'clear') return;
  G.state = 'clear'; G.stateT = 0;
  G.events.push('clear');
  sfx('win_jingle', { vary: 0 }); sfx('voice_win', { vary: 0.02 });
  stopMusic();
  for (const b of G.eb) poof(b.x, b.y, 40);
  G.eb = [];
  for (const e of G.enemies) if (!e.dead) killEnemy(e);
  for (const p of G.players) if (!p.alive && p.lives <= 0) { p.alive = true; p.lives = 1; p.y = H + 100; p.inv = 3; }
}

// ---------- общий шаг ----------
function updateGame(dtReal) {
  if (!G || G.paused) return;
  let dt = Math.min(dtReal, 1 / 30);
  if (G.stop > 0) { G.stop -= dt; return; }
  G.t += dt; G.stateT += dt;
  G.shake = Math.max(0, G.shake - dt * 40);
  G.flash = Math.max(0, G.flash - dt);
  G.comboT -= dt; if (G.comboT <= 0) G.combo = 0;
  updateBg(dt);
  if (G.state === 'intro') {
    if (G.stateT > 2.2) {
      if (G.wave >= G.waves.length) { G.state = 'bossIntro'; G.stateT = 0; startBoss(); }
      else { G.state = 'play'; startWave(0); }
    }
  } else if (G.state === 'play') {
    updateWaves(dt * (G.freeze > 0 ? 0.3 : G.slowE < 0.1 ? 0.1 : 1));
  } else if (G.state === 'waveGap') {
    if (G.stateT > 0.9) { G.state = 'play'; startWave(G.wave + 1); }
  } else if (G.state === 'bossIntro' || G.state === 'boss') {
    updateBoss(dt * (G.freeze > 0 ? 0.25 : G.slowE));
  } else if (G.state === 'clear') {
    if (G.stateT > 3.4 && !G.resultShown) { G.resultShown = true; onLevelEnd(true); }
  } else if (G.state === 'dead') {
    if (G.stateT > 2.4 && !G.resultShown) { G.resultShown = true; onLevelEnd(false); }
  }
  if (G.players.length > 1) assignPointers();
  for (const p of G.players) updatePlayer(p, dt);
  funUpdate(dt);
  if (BOT2.on || G.players.some(p => p.ctrl === 'bot')) botHelp(dt);
  updateSupers(dt);
  funTimers(dt);
  updatePB(dt);
  updateEnemies(dt);
  updateHazards(dt * G.slowE);
  updateEB(dt);
  updatePickups(dt);
  G.fx = updateFx(G.fx, dt);
  G.fxTop = updateFx(G.fxTop, dt);
  for (const p of G.pops) { p.t += dt; p.y -= 60 * dt; }
  G.pops = G.pops.filter(p => p.t < 1.0);
  if (QA.on) QA.check(dt);
  if (QS.get('cycle')) cycleTest(dt);
}
// проверка: перебор всех атак и суперов (?cycle=1)
function cycleTest(dt) {
  const p = G.player; if (!p.alive) return;
  G.cyc = G.cyc || { a: 0, s: 0, ta: 0, ts: 0 };
  const c = G.cyc;
  c.ta -= dt; c.ts -= dt;
  if (c.ta <= 0) { c.ta = 2.2; p.A = CONTENT.attacks[c.a % 50]; G.events.push('atk-test:' + p.A.id + ':' + p.A.pattern); c.a++; p.power = 1 + (c.a % 4); }
  if (c.ts <= 0 && (G.state === 'play' || G.state === 'boss')) {
    c.ts = 0.9; const S = CONTENT.supers[c.s % 150]; c.s++;
    p.supers[S.tier - 1] = S; p.charge[S.tier - 1] = 1; trySuper(p, S.tier - 1);
  }
  p.lives = Math.max(p.lives, 3);
}
// друг-бот сам жмёт «помощь», когда другу плохо, и суперы
function botHelp(dt) {
  for (const p of G.players) {
    if (p.ctrl !== 'bot' && !(p.idx === 0 && BOT.on)) continue;
    const f = friendOf(p);
    if (f && p.helpCd <= 0 && (!f.alive || f.lives <= 1 || (f.hitT > 0 && Math.random() < 0.3))) tryHelp(p);
  }
}

function drawGame() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rnd(-G.shake, G.shake) * 0.6, rnd(-G.shake, G.shake) * 0.6);
  drawBg();
  drawPickups();
  drawEnemies();
  drawBossBack();
  drawBoss();
  drawFx(G.fx);
  funDrawMid();
  funDrawNight();
  if (G.mech.t === 'night') drawPickups();
  for (const p of G.players) drawBeamOf(p);
  drawPB();
  for (const p of G.players) { drawPlayer(p); drawOrbs(p); }
  drawSupers();
  drawHazards();
  drawEB();
  drawFx(G.fxTop);
  for (const p of G.pops) text(p.str, p.x, p.y, p.size * (p.t < 0.15 ? 0.6 + p.t * 2.7 : 1), p.color, { font: 'n', alpha: 1 - Math.max(0, p.t - 0.6) / 0.4 });
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = 'rgba(255,255,240,' + Math.min(0.7, G.flash * 1.6) + ')'; ctx.fillRect(0, 0, W, H); }
  if (G.lightning > 0) { ctx.fillStyle = 'rgba(220,230,255,' + G.lightning + ')'; ctx.fillRect(0, 0, W, H); }
  drawHud();
}
