'use strict';
// Облачные асы — бой: игрок, враги, пули, бонусы, волны, боссы.

let G = null;               // состояние текущего уровня
const PLAYER_SIZE = 140;    // высота самолёта игрока на экране
const STATS = { log: [], runs: [] }; // для автопрогона

function newGame(levelIdx, pilotId, opts) {
  const lv = LEVELS[levelIdx];
  const o = opts || {};
  G = {
    li: levelIdx, lv, pilot: PILOTS[pilotId], pilotId,
    t: 0, scroll: 0, state: 'intro', stateT: 0,
    wave: -1, waveT: 0, pending: [], waveGap: 0,
    enemies: [], pb: [], eb: [], fx: [], fxTop: [], pickups: [], pops: [], objs: [], clouds: [], hazards: [],
    objT: 0.5, cloudT: 0.2,
    boss: null, bossKey: lv.boss,
    score: 0, combo: 0, comboT: 0, maxCombo: 0, coins: 0, hits: 0, kills: 0, spawned: 0, escaped: 0,
    shake: 0, stop: 0, flash: 0, slow: 1,
    diff: [1.0, 1.05, 1.1][levelIdx],
    paused: false, checkpoint: !!o.atBoss, superUsed: 0, dmgDealt: 0, pickupsGot: {},
    events: [],
    player: {
      x: W / 2, y: H + 120, tx: W / 2, ty: H - 260, vx: 0, vy: 0, bank: 0,
      lives: 5, inv: 0, hitT: 0, power: o.power || 1, shieldT: 0, charge: 0, superT: 0, superKind: null,
      fireT: 0, rocketT: 0, exT: 0, alive: true, deadT: 0, frameT: 0, poseT: 0, beamTop: null, beamFx: 0,
      dragX: 0, dragY: 0
    }
  };
  if (o.atBoss) { G.wave = lv.waves.length; G.state = 'intro'; }
  engineStart(G.pilot.engine);
  playMusic(lv.music);
  G.events.push('start');
  // заранее рассыпать облака и острова, чтобы небо не было пустым
  for (let i = 0; i < 4; i++) spawnObj(rnd(0, H * 0.9));
  for (let i = 0; i < 3; i++) spawnCloud(rnd(0, H));
  return G;
}

// ---------- фон ----------
function spawnObj(y) {
  const n = nFrames(G.lv.obj);
  let f = rndi(0, n - 1);
  if (G.lastObj === f) f = (f + 1) % n;
  G.lastObj = f;
  const side = Math.random() < 0.5 ? -1 : 1;
  G.objs.push({ f, x: W / 2 + side * rnd(160, 330), y: y === undefined ? -220 : y, size: rnd(170, 240), sp: rnd(0.9, 1.1), flip: Math.random() < 0.4 });
}
function spawnCloud(y) {
  const n = nFrames(G.lv.clouds);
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
    for (let y = off - th; y < H; y += th) ctx.drawImage(img, 0, Math.floor(y), W, Math.ceil(th) + 1);
  } else { ctx.fillStyle = '#7ec8e3'; ctx.fillRect(0, 0, W, H); }
  for (const o of G.objs) spr(G.lv.obj, o.f, o.x, o.y, o.size, { flip: o.flip });
  if (G.lv.tint) { ctx.fillStyle = G.lv.tint; ctx.fillRect(0, 0, W, H); }
  for (const c of G.clouds) spr(G.lv.clouds, c.f, c.x, c.y, c.size, { flip: c.flip, alpha: 0.7 });
}

// ---------- эффекты ----------
// fx: {key, f0, n, fps, x, y, size, vx, vy, t, life, rot, vr, alpha, grow}
function fx(key, f0, n, x, y, size, o) {
  const e = Object.assign({ key, f0, n, x, y, size, fps: 14, t: 0, vx: 0, vy: 0, rot: 0, vr: 0, alpha: 1, grow: 0, fade: false, loop: false }, o || {});
  e.life = e.life || n / e.fps;
  (e.top ? G.fxTop : G.fx).push(e);
  return e;
}
function boom(x, y, size, o) {
  fx('fx_explosion', 0, 8, x, y, size, Object.assign({ fps: 16 }, o));
}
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

// ---------- игрок ----------
function playerFrame(p) {
  const P = G.pilot;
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

function updatePlayer(dt) {
  const p = G.player;
  p.frameT += dt;
  p.inv = Math.max(0, p.inv - dt);
  p.hitT = Math.max(0, p.hitT - dt);
  p.poseT = Math.max(0, p.poseT - dt);
  p.shieldT = Math.max(0, p.shieldT - dt);
  if (!p.alive) {
    p.deadT += dt;
    p.vy += 700 * dt; p.y += p.vy * dt; p.x += p.vx * dt;
    if (Math.random() < dt * 30) smoke(p.x + rnd(-10, 10), p.y);
    return;
  }
  const ox = p.x, oy = p.y;
  const ctrl = G.state === 'play' || G.state === 'boss' || G.state === 'bossIntro' || G.state === 'waveGap';
  if (G.state === 'intro') {
    p.ty = H - 260; p.tx = W / 2;
  } else if (G.state === 'clear') {
    p.tx = p.x; p.ty = p.y - 600 * dt * (G.stateT > 1.2 ? 1 : 0);
  } else if (ctrl) {
    if (BOT.on) {
      BOT.update(dt);
      p.tx = BOT.tx; p.ty = BOT.ty;
    } else if (INPUT.down && !INPUT.onUi) {
      // самолёт следует за пальцем со сдвигом (палец не закрывает самолёт)
      if (INPUT.grabbed !== INPUT.id) { INPUT.grabbed = INPUT.id; p.dragX = p.x - INPUT.x; p.dragY = p.y - INPUT.y; }
      p.tx = INPUT.x + p.dragX; p.ty = INPUT.y + p.dragY;
    } else {
      INPUT.grabbed = null;
    }
    // клавиатура (для ПК)
    const K = INPUT.keys; let kx = 0, ky = 0;
    if (K.ArrowLeft || K.KeyA) kx -= 1; if (K.ArrowRight || K.KeyD) kx += 1;
    if (K.ArrowUp || K.KeyW) ky -= 1; if (K.ArrowDown || K.KeyS) ky += 1;
    if (kx || ky) { p.tx = p.x + kx * 60; p.ty = p.y + ky * 60; }
    if (K.Space) { trySuper(); }
  }
  p.tx = clamp(p.tx, 40, W - 40); p.ty = clamp(p.ty, 120, H - 70);
  if (G.state === 'clear') p.ty = p.y - 700 * dt * (G.stateT > 1.2 ? 1 : 0);
  const follow = Math.min(1, dt * 16 * G.pilot.speed);
  p.x += (p.tx - p.x) * follow; p.y += (p.ty - p.y) * follow;
  p.vx = (p.x - ox) / Math.max(dt, 1e-4); p.vy = (p.y - oy) / Math.max(dt, 1e-4);
  p.bank = lerp(p.bank, clamp(p.vx / 520, -1, 1), Math.min(1, dt * 10));
  engineSet(1 + clamp(Math.hypot(p.vx, p.vy) / 2400, 0, 0.3) + (p.superT > 0 ? 0.25 : 0));
  // выхлоп мотора
  p.exT -= dt;
  if (p.exT <= 0) {
    p.exT = 0.05;
    fx('fx_engine', 0, 4, p.x + rnd(-8, 8) - p.bank * 10, p.y + PLAYER_SIZE * 0.5, rnd(26, 36), { fps: 12, vy: G.lv.speed + 140, vx: rnd(-25, 25), fade: true });
  }
  if (Math.hypot(p.vx, p.vy) > 700 && Math.random() < dt * 20) fx('fx_engine', 4, 4, p.x + rnd(-40, 40), p.y + 30, 90, { fps: 16, vy: 400, fade: true });
  if (ctrl || G.state === 'intro') shoot(dt);
  // супер
  if (p.superT > 0) { p.superT -= dt; updateSuper(dt); if (p.superT <= 0) p.superKind = null; }
}

function trySuper() {
  const p = G.player;
  if (!p.alive || p.charge < 1 || p.superT > 0 || !(G.state === 'play' || G.state === 'boss' || G.state === 'waveGap')) return false;
  p.charge = 0; p.superKind = G.pilotId; p.poseT = 0.6; p.inv = Math.max(p.inv, 0.5);
  G.superUsed++; G.events.push('super:' + G.pilotId);
  sfx('super', { vary: 0 }); sfx('voice_super', { vary: 0.02 });
  G.flash = 0.35; G.shake = Math.max(G.shake, 8);
  if (G.pilotId === 'tosha') { p.superT = 4.5; p.superA = 0; p.superFire = 0; }
  if (G.pilotId === 'murka') {
    p.superT = 2.4; p.superFire = 0; p.superN = 0;
    G.pb.push({ kind: 'big', x: p.x, y: p.y - 60, vx: 0, vy: -320, dmg: 0, r: 46, t: 0, f: 13, size: 120 });
  }
  if (G.pilotId === 'kvak') {
    p.superT = 3.5;
    G.pb.push({ kind: 'ball', x: p.x, y: p.y - 80, vx: 0, vy: -260, dmg: 0, r: 110, t: 0, f: 14, size: 230 });
  }
  return true;
}
function updateSuper(dt) {
  const p = G.player;
  p.inv = Math.max(p.inv, 0.15);
  if (p.superKind === 'tosha') {
    p.superA += dt * 5.5;
    p.superFire -= dt;
    for (let i = 0; i < 6; i++) {
      const a = p.superA + i * Math.PI / 3, sx = p.x + Math.cos(a) * 120, sy = p.y + Math.sin(a) * 120;
      damageArea(sx, sy, 48, 26 * dt, true);
      eatBullets(sx, sy, 44);
    }
    if (p.superFire <= 0) {
      p.superFire = 0.14;
      for (let i = 0; i < 14; i++) {
        const a = p.superA * 0.7 + i * Math.PI * 2 / 14;
        G.pb.push({ kind: 'shot', x: p.x, y: p.y, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, dmg: 1.4, r: 14, t: 0, f: 0, size: 38, rot: a + Math.PI / 2 });
      }
      sfx('shoot_a', { vol: 0.5 });
    }
  }
  if (p.superKind === 'murka') {
    p.superFire -= dt;
    if (p.superFire <= 0 && p.superN < 24) {
      p.superFire = 0.08; p.superN++;
      const side = p.superN % 2 ? -1 : 1;
      G.pb.push({ kind: 'rocket', x: p.x + side * 50, y: p.y, vx: side * 420, vy: -200, dmg: 5, r: 18, t: 0, f: 4, size: 54, home: true });
      sfx('rocket', { vol: 0.6 });
    }
  }
}
function eatBullets(x, y, r) {
  for (const b of G.eb) if (!b.dead && dist2(b.x, b.y, x, y) < (r + b.r) * (r + b.r)) { b.dead = true; poof(b.x, b.y, 40); }
}

function shoot(dt) {
  const p = G.player;
  if (p.hitT > 0.35) return;
  const pw = p.power;
  if (G.pilotId === 'tosha') {
    p.fireT -= dt;
    if (p.fireT <= 0) {
      p.fireT = [0.12, 0.11, 0.1, 0.09][pw - 1];
      const counts = [3, 4, 5, 7], spreadD = [6, 6, 7, 7];
      const n = counts[pw - 1];
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        const a = -Math.PI / 2 + k * spreadD[pw - 1] * Math.PI / 180 + (n === 2 ? 0 : 0);
        const ox = n === 2 ? k * 22 : k * 6;
        G.pb.push({ kind: 'shot', x: p.x + ox, y: p.y - 50, vx: Math.cos(a) * 1250, vy: Math.sin(a) * 1250, dmg: 1.2, r: 13, t: 0, f: 0, size: 38, rot: a + Math.PI / 2 });
      }
      fx('shots_player', 15, 1, p.x, p.y - 62, 54, { life: 0.05, follow: p, fdy: -62 });
      sfx('shoot_a', { vol: 0.32, gap: 0.08 });
    }
  } else if (G.pilotId === 'murka') {
    p.fireT -= dt; p.rocketT -= dt;
    if (p.fireT <= 0) {
      p.fireT = 0.14;
      for (const ox of [-8, 8]) G.pb.push({ kind: 'shot', x: p.x + ox, y: p.y - 50, vx: 0, vy: -1300, dmg: 0.6, r: 12, t: 0, f: 0, size: 30, rot: 0 });
      sfx('shoot_b', { vol: 0.25, gap: 0.1 });
    }
    if (p.rocketT <= 0) {
      p.rocketT = [0.5, 0.4, 0.42, 0.32][pw - 1];
      const nr = pw >= 3 ? 4 : 2;
      for (let i = 0; i < nr; i++) {
        const side = i % 2 ? 1 : -1, wide = i >= 2 ? 1.6 : 1;
        G.pb.push({ kind: 'rocket', x: p.x + side * 34 * wide, y: p.y - 6, vx: side * 160 * wide, vy: -380, dmg: 3, r: 16, t: 0, f: 4, size: 50, home: true });
      }
      sfx('rocket', { vol: 0.35, gap: 0.1 });
    }
  } else if (G.pilotId === 'kvak') {
    // пружинный луч — непрерывный, бьёт всех в колонке до первого щита
    const w = 30 + pw * 10 + (p.superT > 0 ? 70 : 0);
    const dps = 15 + (pw - 1) * 6 + (p.superT > 0 ? 25 : 0);
    let top = -40;
    for (const e of G.enemies) {
      if (e.dead || !e.def.shield || e.vuln) continue;
      if (Math.abs(e.x - p.x) < w / 2 + e.def.r * 0.8 && e.y < p.y && e.y + e.def.r > top) top = e.y + e.def.r * 0.6;
    }
    p.beamTop = top; p.beamW = w;
    for (const e of G.enemies) {
      if (e.dead || e.y > p.y || e.y < top - 10 || e.y < -20) continue;
      if (Math.abs(e.x - p.x) < w / 2 + e.def.r * 0.8) {
        if (e.def.shield && !e.vuln) { if (Math.random() < dt * 10) { spark(e.x + rnd(-20, 20), e.y + e.def.r * 0.6, 40); sfx('clank', { vol: 0.3, gap: 0.15 }); } continue; }
        hurtEnemy(e, dps * dt, e.x + rnd(-10, 10), e.y + e.def.r * 0.5, true);
      }
    }
    if (G.boss && G.boss.vulnerable && G.boss.y < p.y) {
      const b = G.boss;
      if (Math.abs(b.x - p.x) < w / 2 + b.rx * 0.8 && b.y + b.ry > top) hurtBoss(dps * dt, p.x + rnd(-10, 10), b.y + b.ry * 0.6, true);
    }
    for (const h of G.hazards) {
      if (h.hp && Math.abs(h.x - p.x) < w / 2 + h.r && h.y < p.y) { h.hp -= dps * dt; if (h.hp <= 0 && !h.dead) { h.dead = true; poof(h.x, h.y, 80); sfx('pop'); } }
    }
    p.beamFx -= dt;
    if (p.beamFx <= 0) { p.beamFx = 0.2; sfx('beam', { vol: 0.22, gap: 0.18, vary: 0.03 }); }
  }
}

function drawBeam() {
  const p = G.player;
  if (G.pilotId !== 'kvak' || !p.alive || p.beamTop === null || p.hitT > 0.35) return;
  if (!(G.state === 'play' || G.state === 'boss' || G.state === 'waveGap' || G.state === 'bossIntro' || G.state === 'intro')) return;
  const y0 = p.y - 58, top = p.beamTop;
  const seg = 64;
  const fi = Math.floor(G.t * 18) % 4;
  const wk = p.beamW / 44;
  const cols = p.superT > 0 ? [-1, 0, 1] : [0];
  for (const c of cols) {
    for (let y = y0; y > top - seg; y -= seg * 0.92) {
      spr('shots_player', 8 + ((fi + Math.floor(y / seg)) & 3), p.x + c * 50, y - seg / 2, seg, { sx: wk });
    }
  }
  if (top > 0) spr('fx_small', Math.floor(G.t * 20) % 4, p.x, top, 60, { rot: G.t * 9 });
}

function playerHit(src) {
  const p = G.player;
  if (!p.alive || p.inv > 0 || G.state === 'clear' || G.state === 'outro') return false;
  if (p.shieldT > 0) {
    p.shieldT = 0; p.inv = 1.0;
    if (has('fx_shield')) fx('fx_shield', 4, 4, p.x, p.y, 200, { fps: 14 }); else fx('fx_small', 4, 4, p.x, p.y, 200, { fps: 14 });
    sfx('pop', { vol: 1 }); sfx('shield_break');
    eatBullets(p.x, p.y, 180);
    G.events.push('shieldBreak');
    return true;
  }
  p.lives--; G.hits++;
  p.inv = 2.0; p.hitT = 0.65;
  G.shake = 16; G.stop = 0.07;
  G.combo = 0;
  sfx('bonk', { vary: 0.05 }); sfx('voice_hurt', { vary: 0.04 });
  for (let i = 0; i < 6; i++) spark(p.x + rnd(-40, 40), p.y + rnd(-40, 40), 50);
  const dz = dizzy(p.x, p.y - 50, 70, 1.1); dz.follow = p; dz.fdy = -50;
  eatBullets(p.x, p.y, 160);
  G.events.push('hit:' + (src || '?'));
  if (p.lives <= 0) {
    p.alive = false; p.vy = -260; p.vx = rnd(-80, 80);
    sfx('fall'); sfx('boom_big');
    boom(p.x, p.y, 180);
    engineStop();
    G.state = 'dead'; G.stateT = 0;
    G.events.push('dead');
  }
  return true;
}

function drawPlayer() {
  const p = G.player;
  if (p.y > H + 200) return;
  const fr = playerFrame(p);
  const blink = p.inv > 0 && p.alive && p.superT <= 0 && Math.floor(p.inv * 14) % 2 === 0;
  const bob = Math.sin(G.t * 3.2) * 3;
  let sx = 1, sy = 1;
  if (p.hitT > 0.4) { const k = (p.hitT - 0.4) / 0.25; sx = 1 + 0.18 * k; sy = 1 - 0.15 * k; }
  const rot = !p.alive ? p.deadT * 7 : p.bank * 0.1;
  if (!p.alive) sx = Math.cos(p.deadT * 12);
  spr(fr.key, fr.i, p.x, p.y + bob, PLAYER_SIZE, { flip: fr.flip, sx, sy, rot, alpha: blink ? 0.35 : 1, white: p.hitT > 0.5 ? 0.8 : 0 });
  if (p.shieldT > 0) {
    const fade = p.shieldT < 2 ? (Math.floor(p.shieldT * 8) % 2 ? 0.4 : 0.9) : 0.9;
    if (has('fx_shield')) spr('fx_shield', Math.floor(G.t * 8) % 4, p.x, p.y + bob, 190, { alpha: fade });
    else spr('fx_engine', 8 + Math.floor(G.t * 8) % 4, p.x, p.y + bob, 190, { alpha: fade });
  }
  if (p.superKind === 'tosha') {
    for (let i = 0; i < 6; i++) {
      const a = p.superA + i * Math.PI / 3;
      spr('shots_player', 12, p.x + Math.cos(a) * 120, p.y + Math.sin(a) * 120, 76, { rot: G.t * 8 });
    }
  }
}

// ---------- пули игрока ----------
function nearestEnemy(x, y) {
  let best = null, bd = 1e12;
  for (const e of G.enemies) {
    if (e.dead || e.y < -30 || e.y > y + 40) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  if (G.boss && G.boss.vulnerable) { const d = dist2(x, y, G.boss.x, G.boss.y) * 0.8; if (d < bd) { best = G.boss; } }
  return best;
}
function updatePB(dt) {
  for (const b of G.pb) {
    b.t += dt;
    if (b.kind === 'rocket') {
      b.vy -= 900 * dt;
      if (b.home && b.t > 0.12) {
        if (!b.target || b.target.dead || (b.target === G.boss && !G.boss.vulnerable)) b.target = nearestEnemy(b.x, b.y);
        if (b.target) {
          const want = Math.atan2(b.target.y - b.y, b.target.x - b.x), cur = Math.atan2(b.vy, b.vx);
          let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
          const na = cur + clamp(d, -7 * dt, 7 * dt), sp = Math.min(1100, Math.hypot(b.vx, b.vy) + 900 * dt);
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
      }
      if (Math.random() < dt * 25) smoke(b.x, b.y + 20, 22);
    }
    if (b.kind === 'big') {
      b.vy -= 300 * dt;
      const t = nearestEnemy(b.x, b.y);
      if (t) b.vx = lerp(b.vx, clamp((t.x - b.x) * 3, -500, 500), dt * 3);
      if (Math.random() < dt * 30) smoke(b.x + rnd(-10, 10), b.y + 60, 40);
    }
    if (b.kind === 'ball') {
      damageArea(b.x, b.y, b.r, 85 * dt, true);
      eatBullets(b.x, b.y, b.r);
      if (Math.random() < dt * 20) spark(b.x + rnd(-b.r, b.r), b.y + rnd(-b.r, b.r), 60);
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y < -120 || b.y > H + 100 || b.x < -100 || b.x > W + 100) b.dead = true;
    if (b.dead || b.kind === 'ball') continue;
    // попадания
    for (const e of G.enemies) {
      if (e.dead || e.y < -40) continue;
      const rr = e.def.r + b.r;
      if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
        if (e.def.shield && !e.vuln && b.y > e.y) {
          b.dead = true; spark(b.x, b.y - 6, 36); sfx('clank', { vol: 0.35, gap: 0.08 });
          e.sq = 0.4; break;
        }
        if (b.kind === 'big') { bigBlast(b); break; }
        b.dead = true;
        hurtEnemy(e, b.dmg, b.x, b.y);
        if (b.kind === 'rocket') { boom(b.x, b.y, 70, { fps: 22 }); sfx('pop', { vol: 0.4, gap: 0.06 }); }
        break;
      }
    }
    if (!b.dead && G.boss && G.boss.vulnerable) {
      const bo = G.boss;
      const dx = (b.x - bo.x) / bo.rx, dy = (b.y - bo.y) / bo.ry;
      if (dx * dx + dy * dy < 1) {
        if (b.kind === 'big') bigBlast(b);
        else { b.dead = true; hurtBoss(b.dmg, b.x, b.y); if (b.kind === 'rocket') { boom(b.x, b.y, 70, { fps: 22 }); sfx('pop', { vol: 0.4, gap: 0.06 }); } }
      }
    }
    for (const h of G.hazards) {
      if (h.hp && !h.dead && dist2(b.x, b.y, h.x, h.y) < (h.r + b.r) * (h.r + b.r)) {
        b.dead = true; h.hp -= b.dmg; spark(b.x, b.y, 30);
        if (h.hp <= 0) { h.dead = true; poof(h.x, h.y, 80); sfx('pop'); addScore(50, h.x, h.y); }
      }
    }
    if (b.kind === 'big' && b.y < 120) bigBlast(b);
  }
  G.pb = G.pb.filter(b => !b.dead);
}
function bigBlast(b) {
  b.dead = true;
  boom(b.x, b.y, 320, { fps: 14 });
  sfx('boom_big'); sfx('bdysh');
  G.shake = 14;
  damageArea(b.x, b.y, 200, 60, false);
  eatBullets(b.x, b.y, 220);
}
function damageArea(x, y, r, dmg, quiet) {
  for (const e of G.enemies) if (!e.dead && dist2(x, y, e.x, e.y) < (r + e.def.r) * (r + e.def.r)) hurtEnemy(e, dmg, e.x, e.y, quiet);
  if (G.boss && G.boss.vulnerable) {
    const bo = G.boss, dx = (x - bo.x) / (bo.rx + r), dy = (y - bo.y) / (bo.ry + r);
    if (dx * dx + dy * dy < 1) hurtBoss(dmg, x, y, quiet);
  }
}
function drawPB() {
  for (const b of G.pb) {
    if (b.kind === 'shot') spr('shots_player', b.f + Math.floor(b.t * 20) % 4, b.x, b.y, b.size, { rot: b.rot || 0 });
    else if (b.kind === 'rocket') spr('shots_player', 4 + Math.floor(b.t * 20) % 4, b.x, b.y, b.size, { rot: Math.atan2(b.vy, b.vx) + Math.PI / 2 });
    else if (b.kind === 'big') spr('shots_player', 13, b.x, b.y, b.size, { rot: Math.atan2(b.vy, b.vx) + Math.PI / 2 + Math.sin(b.t * 20) * 0.08 });
    else if (b.kind === 'ball') spr('shots_player', 14, b.x, b.y, b.size, { rot: b.t * 6, sx: 1 + Math.sin(b.t * 25) * 0.06 });
  }
}

// ---------- очки, комбо ----------
function addScore(v, x, y) {
  const mult = 1 + Math.floor(G.combo / 4);
  G.score += v * Math.min(mult, 12);
  if (x !== undefined) popText('' + v * Math.min(mult, 12), x, y, '#fff1a8', 26);
}

// ---------- враги ----------
function spawnEnemy(type, x, y, beh, extra) {
  const def = ENEMIES[type];
  const e = Object.assign({
    type, def, x, y, beh, t: 0, hp: def.hp * [1.15, 1.25, 1.35][G.li], dead: false, falling: false,
    flash: 0, hitT: 0, sq: 0, fireT: rnd(1.0, 2.6) / G.diff, anim: rnd(0, 1), wave: G.wave, vx: 0, vy: 0, rot: 0, att: 0, vuln: false
  }, extra || {});
  G.enemies.push(e); G.spawned++;
  if (!G.seen) G.seen = {};
  if (!G.seen[type]) { G.seen[type] = 1; G.events.push('enemy:' + type); }
  return e;
}

function runSpawn(cmd) {
  const n = cmd.n || 1, type = cmd.type;
  const mk = (i, fn) => { const at = (cmd.at || 0) + fn; G.pending.push({ at, f: i }); };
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
  const p = G.player, d = G.diff;
  if (!p.alive || e.y < 30 || e.y > H * 0.72) return;
  const aim = Math.atan2(p.y - e.y, p.x - e.x);
  const S = (k, a, sp, o) => ebullet(k, e.x, e.y + e.def.r * 0.5, Math.cos(a) * sp * d, Math.sin(a) * sp * d, o);
  switch (e.type) {
    case 'cloudlet': S('drop', Math.PI / 2 + clamp(aim - Math.PI / 2, -0.25, 0.25), 255); sfx('drip', { vol: 0.5, gap: 0.12 }); break;
    case 'bee': S('honey', aim, 250); sfx('buzz', { vol: 0.4, gap: 0.2 }); break;
    case 'balloon': for (const k of [-1, 0, 1]) S('shoe', aim + k * 0.3, 255); sfx('cannon', { vol: 0.7 }); break;
    case 'umbrella': S('can', aim, 330, { ay: 60 }); sfx('throw', { vol: 0.6 }); break;
    case 'gramophone': for (let k = -2; k <= 2; k++) S('note', Math.PI / 2 + k * 0.32 + clamp(aim - Math.PI / 2, -0.4, 0.4), 210, { wave: 70 }); sfx('notes', { vol: 0.7 }); break;
  }
}

function updateEnemies(dt) {
  const p = G.player;
  for (const e of G.enemies) {
    e.t += dt; e.anim += dt;
    e.flash = Math.max(0, e.flash - dt); e.flashCd = Math.max(0, (e.flashCd || 0) - dt); e.hitT = Math.max(0, e.hitT - dt);
    e.sq = Math.max(0, e.sq - dt * 4);
    if (e.falling) {
      e.vy += 900 * dt; e.y += e.vy * dt; e.x += e.vx * dt; e.rot += e.vr * dt;
      e.smokeT = (e.smokeT || 0) - dt;
      if (e.smokeT <= 0) { e.smokeT = 0.05; smoke(e.x, e.y, e.def.size * 0.4); }
      if (e.y > H + 120 || e.t > 2.2) e.gone = true;
      continue;
    }
    const sway = Math.sin(e.t * 1.3 + (e.ph || 0));
    switch (e.beh) {
      case 'form': {
        const k = ease(e.t / 1.3);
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
    // стрельба
    if (e.beh !== 'snake' && e.beh !== 'dive' && e.beh !== 'kami' || e.type === 'bee') {
      if (e.type === 'umbrella') {
        // цикл: щит 2.4 c, атака 1.0 c (открыт)
        const cyc = (e.t - 1.6) % 3.4;
        const was = e.vuln;
        e.vuln = e.t > 1.6 && cyc > 2.4;
        e.att = e.vuln ? 2 : (cyc > 2.0 && e.t > 1.6 ? 1 : 0);
        if (e.vuln && !was) enemyFire(e);
      } else if (e.type !== 'crow' && e.type !== 'bomb') {
        e.fireT -= dt;
        const rate = { cloudlet: [2.6, 4.4], bee: [3.0, 5.0], balloon: [2.1, 2.8], gramophone: [2.8, 3.4] }[e.type] || [2, 3];
        if (e.fireT < 0.35 && e.fireT + dt >= 0.35) e.att = 1;
        if (e.fireT <= 0) { enemyFire(e); e.att = 2; e.attT = 0.25; e.fireT = rnd(rate[0], rate[1]) / G.diff; }
        if (e.att === 2) { e.attT -= dt; if (e.attT <= 0) e.att = 0; }
      }
    }
    // столкновение с игроком
    if (p.alive && dist2(e.x, e.y, p.x, p.y) < (e.def.r * 0.8 + 22) * (e.def.r * 0.8 + 22)) {
      if (p.superT > 0) hurtEnemy(e, 50, e.x, e.y);
      else if (playerHit(e.type)) hurtEnemy(e, e.type === 'bomb' ? 99 : 8, e.x, e.y);
    }
    if (e.y > H + 120 || e.x < -200 || e.x > W + 200) { e.gone = true; G.escaped++; }
  }
  G.enemies = G.enemies.filter(e => !e.gone);
}

function hurtEnemy(e, dmg, x, y, quiet) {
  if (e.dead) return;
  e.hp -= dmg;
  G.dmgDealt += dmg;
  G.player.charge = Math.min(1, G.player.charge + dmg * 0.0016);
  if (e.flash <= 0 && (e.flashCd || 0) <= 0) {
    e.flash = 0.06; e.flashCd = 0.16; e.hitT = 0.1; e.sq = 1;
    if (!quiet || Math.random() < 0.3) spark(x, y, 44);
    sfx('hit', { vol: 0.35, gap: 0.045 });
  }
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  e.dead = true; e.falling = true; e.t = 0;
  e.vy = -rnd(120, 220); e.vx = rnd(-120, 120); e.vr = rnd(5, 9) * (Math.random() < 0.5 ? -1 : 1);
  G.kills++;
  G.combo++; G.comboT = 1.6; G.maxCombo = Math.max(G.maxCombo, G.combo);
  G.player.charge = Math.min(1, G.player.charge + 0.006);
  addScore(e.def.score, e.x, e.y - 30);
  const big = e.def.hp >= 12;
  boom(e.x, e.y, e.def.size * (big ? 2.2 : 1.5), { fps: big ? 14 : 18 });
  poof(e.x + rnd(-20, 20), e.y + rnd(-20, 20), e.def.size * 0.9);
  const dz = dizzy(e.x, e.y - e.def.size * 0.45, e.def.size * 0.6, 1.0); dz.follow = e; dz.fdy = -e.def.size * 0.45;
  sfx(big ? 'boom_big' : 'boom_small', { vol: big ? 0.9 : 0.6, gap: 0.05 });
  sfx(pick(['pop', 'bdysh', 'boing', 'poof']), { vol: 0.5, gap: 0.09 });
  if (Math.random() < 0.35 || big) sfx('fall', { vol: 0.4, gap: 0.5 });
  if (e.type === 'bomb') { // взрыв бомбы задевает соседей
    boom(e.x, e.y, 240); G.shake = Math.max(G.shake, 8);
    setTimeout(() => G && damageArea(e.x, e.y, 120, 10, false), 60);
    sfx('boom_big', { vol: 0.8 });
  }
  if (big) G.shake = Math.max(G.shake, 6);
  // бонусы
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
    const wob = e.falling ? 0 : Math.sin(e.anim * 4) * 0.05;
    spr(e.def.key, fi, e.x, e.y, e.def.size, { rot: (e.rot || 0) + wob + (e.falling ? e.t * e.vr * 0.3 : 0), sx, sy, white: e.flash > 0 ? 0.85 : 0 });
  }
}

// ---------- пули врагов ----------
function ebullet(kind, x, y, vx, vy, o) {
  const d = EBUL[kind];
  if (!G.seenB) G.seenB = {};
  if (!G.seenB[kind]) { G.seenB[kind] = 1; G.events.push('bullet:' + kind); }
  const b = Object.assign({ kind, d, x, y, vx, vy, ax: 0, ay: 0, t: 0, r: d.r, rot: 0, wave: 0 }, o || {});
  G.eb.push(b);
  return b;
}
function updateEB(dt) {
  const p = G.player;
  for (const b of G.eb) {
    b.t += dt;
    b.vx += b.ax * dt; b.vy += b.ay * dt;
    if (b.homing && b.t < b.homing) {
      const a = Math.atan2(p.y - b.y, p.x - b.x), cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy);
      let dd = a - cur; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      const na = cur + clamp(dd, -(b.turn || 1.5) * dt, (b.turn || 1.5) * dt);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    let wx = 0;
    if (b.wave) wx = Math.cos(b.t * 6) * b.wave;
    b.x += (b.vx + wx) * dt; b.y += b.vy * dt;
    if (b.burst && b.t > b.burst) {
      b.dead = true; boom(b.x, b.y, 110, { fps: 20 }); sfx('pop', { vol: 0.6 });
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; ebullet('star', b.x, b.y, Math.cos(a) * 230 * G.diff, Math.sin(a) * 230 * G.diff); }
    }
    if (b.hatch && b.t > b.hatch) {
      b.dead = true; poof(b.x, b.y, 70); sfx('chirp', { vol: 0.7 });
      ebullet('chick', b.x, b.y, 0, 120, { homing: 1.4, turn: 2.6 });
      const sp = 230 * G.diff; const last = G.eb[G.eb.length - 1]; last.vy = sp;
    }
    if (b.y > H + 80 || b.y < -200 || b.x < -120 || b.x > W + 120) b.dead = true;
    if (!b.dead && p.alive && p.inv <= 0) {
      const rr = b.r + 16;
      if (dist2(b.x, b.y, p.x, p.y - 4) < rr * rr) { if (playerHit(b.kind)) b.dead = true; }
    }
  }
  G.eb = G.eb.filter(b => !b.dead);
}
function drawEB() {
  const fix = has('shots_boss2');
  for (const b of G.eb) {
    const d = b.d;
    let sheet = d.sheet || 'shots_enemy';
    let fi = d.sheet ? d.f : d.f + (Math.floor(b.t * 8) % 2);
    if (fix && (b.kind === 'duck' || b.kind === 'feather')) { sheet = 'shots_boss2'; fi = (b.kind === 'duck' ? 0 : 2) + (Math.floor(b.t * 10) % 2); }
    let rot = d.spin ? b.t * d.spin : 0;
    if (b.kind === 'feather' || b.kind === 'duck') rot = Math.atan2(b.vy, b.vx) - Math.PI / 2;
    if (b.kind === 'chick') rot = Math.sin(b.t * 14) * 0.2;
    spr(sheet, fi, b.x, b.y, d.size, { rot, sx: b.kind === 'bubble' ? 1 + Math.sin(b.t * 9) * 0.08 : 1 });
  }
}

// ---------- бонусы ----------
const PICK = { coin: 0, power: 4, shield: 5, heart: 6, battery: 7 };
function dropPickup(kind, x, y) {
  G.pickups.push({ kind, x, y, vx: rnd(-60, 60), vy: -rnd(140, 220), t: 0 });
}
function updatePickups(dt) {
  const p = G.player;
  for (const k of G.pickups) {
    k.t += dt;
    const d2 = dist2(k.x, k.y, p.x, p.y);
    if (p.alive && (d2 < 190 * 190 || (k.kind === 'coin' && G.state === 'waveGap'))) {
      const a = Math.atan2(p.y - k.y, p.x - k.x), sp = 700;
      k.vx = lerp(k.vx, Math.cos(a) * sp, dt * 8); k.vy = lerp(k.vy, Math.sin(a) * sp, dt * 8);
    } else {
      k.vy = Math.min(k.vy + 300 * dt, 110); k.vx *= 0.97;
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
    if (p.alive && d2 < 52 * 52) { collect(k); k.dead = true; }
    if (k.y > H + 60) k.dead = true;
  }
  G.pickups = G.pickups.filter(k => !k.dead);
}
function collect(k) {
  const p = G.player;
  G.pickupsGot[k.kind] = (G.pickupsGot[k.kind] || 0) + 1;
  fx('fx_engine', 12, 4, k.x, k.y, 90, { fps: 16 });
  if (k.kind === 'coin') { G.coins++; addScore(25); sfx('coin', { vol: 0.5, gap: 0.03 }); return; }
  sfx('powerup');
  if (k.kind === 'power') {
    if (p.power < 4) { p.power++; popText('Пушки +1!', p.x, p.y - 100, '#ffd34d', 34); sfx('voice_power', { vary: 0.03 }); }
    else { addScore(1000, p.x, p.y - 100); }
  }
  if (k.kind === 'shield') { p.shieldT = 10; popText('Щит!', p.x, p.y - 100, '#9fe3ff', 34); }
  if (k.kind === 'heart') {
    if (p.lives < 6) { p.lives++; popText('+1 жизнь', p.x, p.y - 100, '#ff9aa6', 34); }
    else addScore(1000, p.x, p.y - 100);
  }
  if (k.kind === 'battery') { p.charge = Math.min(1, p.charge + 0.5); popText('Заряд!', p.x, p.y - 100, '#fff27a', 34); }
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
  const cmds = G.lv.waves[i];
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
    const last = G.wave >= G.lv.waves.length - 1;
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
      if (G.wave >= G.lv.waves.length) { G.state = 'bossIntro'; G.stateT = 0; startBoss(); }
      else { G.state = 'play'; startWave(0); }
    }
  } else if (G.state === 'play') {
    updateWaves(dt);
  } else if (G.state === 'waveGap') {
    if (G.stateT > 0.9) { G.state = 'play'; startWave(G.wave + 1); }
  } else if (G.state === 'bossIntro' || G.state === 'boss') {
    updateBoss(dt);
  } else if (G.state === 'clear') {
    if (G.stateT > 3.4 && !G.resultShown) { G.resultShown = true; onLevelEnd(true); }
  } else if (G.state === 'dead') {
    if (G.stateT > 2.4 && !G.resultShown) { G.resultShown = true; onLevelEnd(false); }
  }
  updatePlayer(dt);
  updatePB(dt);
  updateEnemies(dt);
  updateHazards(dt);
  updateEB(dt);
  updatePickups(dt);
  G.fx = updateFx(G.fx, dt);
  G.fxTop = updateFx(G.fxTop, dt);
  for (const p of G.pops) { p.t += dt; p.y -= 60 * dt; }
  G.pops = G.pops.filter(p => p.t < 1.0);
  if (QA.on) QA.check(dt);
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
  drawBeam();
  drawPB();
  drawPlayer();
  drawHazards();
  drawEB();
  drawFx(G.fxTop);
  for (const p of G.pops) text(p.str, p.x, p.y, p.size * (p.t < 0.15 ? 0.6 + p.t * 2.7 : 1), p.color, { font: 'n', alpha: 1 - Math.max(0, p.t - 0.6) / 0.4 });
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = 'rgba(255,255,240,' + Math.min(0.7, G.flash * 1.6) + ')'; ctx.fillRect(0, 0, W, H); }
  if (G.lightning > 0) { ctx.fillStyle = 'rgba(220,230,255,' + G.lightning + ')'; ctx.fillRect(0, 0, W, H); }
  drawHud();
}
