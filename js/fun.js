'use strict';
// Облачные асы — характер врагов, особенности миров и смешные объекты фона (данные: tools/world_fun.py → CONTENT).
// Всё рисуется готовыми картинками атласов (объекты мира, облака, эффекты) — кодом ничего не рисуем.

// ---------- характер врагов ----------
function traitOf(e) { return e.def.trait || (CONTENT.std_traits || {})[e.type] || null; }
const TRAIT_SAY = {
  taunt: ['Бе-бе-бе!', 'Не попадёшь!', 'Мазила!'], scared: ['Ой-ой-ой!', 'Мамочки!', 'Я пошёл!'], thief: ['Моё!', 'Чур, моё!'],
  sleepy: ['Хр-р…', 'Зззз…'], healer: ['Подлечу!', 'Держись, друг!'], hide: ['Меня тут нет!', 'Ку-ку!'], bubble: ['Пуфф!'],
  mimic: ['Повторяю!', 'Я как ты!'], split: ['Нас двое!'], dodge: ['Мимо!', 'Оп!'], boomerang: ['Лови!'], zigzag: ['Вжих!']
};
function traitSay(e, k) { const L = TRAIT_SAY[k]; if (L && (!G.saidT || G.t - G.saidT > 1.6)) { G.saidT = G.t; popText(pick(L), e.x, e.y - e.def.size * 0.55, '#fff3d6', 24); } }
function traitInit(e) {
  const t = traitOf(e); e.trait = t;
  if (t === 'bubble') e.bub = 3;
  if (t === 'sleepy') e.sleep = 1;
  if (t === 'hide') e.hideT = rnd(2, 4);
  if (t === 'taunt') e.tauntT = rnd(2.5, 5);
  if (t === 'healer') e.healT = 3;
  if (t === 'dodge') e.dodgeCd = 0;
}
function traitUpdate(e, dt, p) {
  const t = e.trait; if (!t || e.falling) return;
  e.hidden = false; e.taunting = false;
  switch (t) {
    case 'dodge': {
      e.dodgeCd -= dt;
      if (e.dodgeCd <= 0) for (const b of G.pb) { if (b.y > e.y && b.y - e.y < 150 && Math.abs(b.x - e.x) < e.def.r + 20) { e.dox = (e.dox || 0) + (b.x < e.x ? 1 : -1) * 95; e.dodgeCd = 1.4; traitSay(e, 'dodge'); break; } }
      if (e.dox) { const s = Math.sign(e.dox) * Math.min(Math.abs(e.dox), 520 * dt); e.x += s; e.dox -= s; if (e.ax !== undefined) e.ax += s; }
      break;
    }
    case 'hide': {
      e.hideT -= dt;
      if (e.hideT < 0) { e.hidden = true; if (e.hideT > -dt * 1.5) { poof(e.x, e.y, e.def.size * 1.2); traitSay(e, 'hide'); } }
      if (e.hideT < -1.3) e.hideT = rnd(3, 5);
      break;
    }
    case 'taunt': {
      e.tauntT -= dt;
      if (e.tauntT < 0) { e.taunting = true; e.att = 1; if (e.tauntT > -dt * 1.5) traitSay(e, 'taunt'); }
      if (e.tauntT < -1.2) { e.tauntT = rnd(3, 6); e.att = 0; }
      break;
    }
    case 'thief': {
      if (!e.stolen) {
        let best = null, bd = 420 * 420;
        for (const k of G.pickups) if (k.kind !== 'coin' && !k.dead) { const d = dist2(k.x, k.y, e.x, e.y); if (d < bd) { bd = d; best = k; } }
        if (best) { const a = Math.atan2(best.y - e.y, best.x - e.x); e.x += Math.cos(a) * 260 * dt; e.y += Math.sin(a) * 260 * dt; if (e.ax !== undefined) { e.ax = e.x; e.ay = e.y; } if (bd < 50 * 50) { best.dead = true; e.stolen = best.kind; traitSay(e, 'thief'); sfx('caw', { vol: 0.5 }); } }
      } else { e.y -= 160 * dt; e.ay = e.y; if (e.y < -60) e.gone = true; }
      break;
    }
    case 'scared': {
      if (e.fear > 0) { e.fear -= dt; e.y -= 300 * dt; e.x += Math.sin(e.t * 20) * 4; if (e.ay !== undefined) e.ay = e.y; if (e.y < -80) e.gone = true; }
      break;
    }
    case 'zigzag': { e.x += Math.sin(e.t * 7 + e.anim * 9) * 260 * dt; break; }
    case 'mimic': { if (p && p.alive) { const dx = (p.vx || 0) * dt * 0.55; e.x = clamp(e.x - dx, 40, W - 40); if (e.ax !== undefined) e.ax = clamp(e.ax - dx, 40, W - 40); } break; }
    case 'sleepy': { if (e.sleep) { e.fireT = Math.max(e.fireT, 0.5); if (Math.random() < dt * 0.8) traitSay(e, 'sleepy'); } break; }
    case 'healer': {
      e.healT -= dt;
      if (e.healT <= 0) { e.healT = 3.2; let n = 0; for (const o of G.enemies) if (o !== e && !o.dead && dist2(o.x, o.y, e.x, e.y) < 260 * 260 && o.hp < o.def.hp * G.hpMul) { o.hp = Math.min(o.def.hp * G.hpMul, o.hp + o.def.hp * G.hpMul * 0.35); fx('fx_engine', 12, 4, o.x, o.y, o.def.size * 1.2, { fps: 12 }); n++; } if (n) traitSay(e, 'healer'); }
      break;
    }
  }
}
// попадание по врагу: вернуть изменённый урон (0 — не попал)
function traitHurt(e, dmg) {
  const t = e.trait;
  if (e.hidden) return 0;
  if (t === 'bubble' && e.bub > 0) { e.bub--; sfx('bubble', { vol: 0.5, gap: 0.05 }); if (e.bub === 0) { poof(e.x, e.y, e.def.size * 1.3); traitSay(e, 'bubble'); } return 0; }
  if (t === 'sleepy' && e.sleep) { e.sleep = 0; popText('А? Что?!', e.x, e.y - e.def.size * 0.5, '#ff7a5c', 24); e.fireT = 0.4; }
  if (e.taunting) return dmg * 2;
  return dmg;
}
function traitKill(e, p) {
  const t = e.trait;
  if (t === 'split' && !e.half) {
    for (const s of [-1, 1]) { const c = spawnEnemy(e.type, e.x + s * 30, e.y, 'form', { ax: clamp(e.x + s * 120, 60, W - 60), ay: e.y - 20, t: 1.4, half: true, wave: e.wave }); c.hp *= 0.3; c.half = true; c.small = 0.62; }
    traitSay(e, 'split');
  }
  if (e.stolen) { dropPickup(e.stolen, e.x, e.y); for (let i = 0; i < 3; i++) dropPickup('coin', e.x + rnd(-20, 20), e.y); popText('Вернули!', e.x, e.y - 40, '#9f9', 26); }
  // соседи-трусишки пугаются
  for (const o of G.enemies) if (o !== e && !o.dead && o.trait === 'scared' && !o.fear && dist2(o.x, o.y, e.x, e.y) < 280 * 280) { o.fear = 2.2; traitSay(o, 'scared'); }
}
function traitBullet(e, b) {
  if (e.trait === 'boomerang' && b) { b.vy *= 1.15; b.ay = -b.vy * 0.9; b.life = 3.2; b.wave = 0; }
  if (e.trait === 'boomerang' && Math.random() < 0.3) traitSay(e, 'boomerang');
}
function traitDraw(e) {
  if (e.trait === 'bubble' && e.bub > 0 && !e.falling) spr('fx_shield', Math.floor(G.t * 8) % 4, e.x, e.y, e.def.size * 1.35, { alpha: 0.55 });
  if (e.trait === 'sleepy' && e.sleep && !e.falling && Math.floor(G.t * 2) % 2) spr('fx_small', 8 + Math.floor(G.t * 6) % 4, e.x + 20, e.y - e.def.size * 0.5, 40, { alpha: 0.8 });
}

// ---------- особенности мира ----------
function funInit() {
  const Wd = worldOf(G.T.n);
  G.mech = (Wd && Wd.mech) || { t: 'none', k: 1 };
  G.fun = (Wd && Wd.fun) || [];
  if (QS.get('mech')) G.mech = { t: QS.get('mech'), k: 1, ru: '' };
  G.mechT = 3; G.fogs = []; G.bubs = []; G.spots = []; G.wind = 0; G.followK = 1;
  if (G.mech.t === 'ice') G.followK = 0.22;
  if (G.mech.t === 'spot') G.spots = [{ x: W * 0.3, ph: 0 }, { x: W * 0.7, ph: 2 }];
}
function funUpdate(dt) {
  const M = G.mech, k = M.k || 1, act = G.state === 'play' || G.state === 'boss' || G.state === 'waveGap';
  G.mechT -= dt;
  if (M.t === 'wind') {
    const dir = Math.floor(G.t / 11) % 2 ? -1 : 1;
    G.wind = dir * k * 110 * (0.55 + 0.45 * Math.sin(G.t * 0.7));
    for (const b of G.eb) b.x += G.wind * 0.45 * dt;
    for (const b of G.pb) if (!b.home) b.x += G.wind * 0.35 * dt;
    for (const pk of G.pickups) pk.x += G.wind * 0.6 * dt;
    for (const p of G.players) if (p.alive && act) { if (p.ctrl === 'touch' && !(p.idx === 0 && BOT.on)) p.dragX += G.wind * 0.12 * dt; else p.x += G.wind * 0.3 * dt; }
    if (Math.random() < dt * 3) fx('fx_small', 4, 4, G.wind > 0 ? -40 : W + 40, rnd(80, H - 80), rnd(50, 90), { fps: 6, vx: G.wind * 4, vy: 0, life: 1.6, alpha: 0.5 });
  }
  if (M.t === 'current') {
    const fy = k * 55;
    for (const pk of G.pickups) pk.y += fy * 0.6 * dt;
    for (const b of G.eb) b.x += Math.sin(b.y * 0.012 + G.t) * 40 * dt;
    for (const p of G.players) if (p.alive && act) { if (p.ctrl === 'touch' && !(p.idx === 0 && BOT.on)) p.dragY += fy * 0.1 * dt; else p.y += fy * 0.3 * dt; }
    if (Math.random() < dt * 4) fx('fx_small', 4, 4, rnd(0, W), -30, rnd(30, 60), { fps: 4, vy: 260, vx: rnd(-30, 30), life: 3, alpha: 0.4 });
  }
  if (M.t === 'gravity') {
    for (const b of G.pb) if (b.kind === 'shot') b.vy += 260 * k * dt;
    for (const b of G.eb) b.vy += 40 * k * dt;
    for (const pk of G.pickups) pk.vy += 120 * dt;
  }
  if (M.t === 'fog' && G.mechT <= 0) {
    G.mechT = rnd(3, 5.5) / k;
    const fk = has('clouds_storm') && G.T.n % 2 ? 'clouds_storm' : 'clouds_near', n = Math.min(5, nFrames(fk));
    G.fogs.push({ k: fk, f: rndi(0, n - 1), x: rnd(60, W - 60), y: -300, size: rnd(420, 620), sp: rnd(0.6, 1.0) });
  }
  for (const f of G.fogs) f.y += G.lv.speed * 1.3 * f.sp * dt;
  G.fogs = G.fogs.filter(f => f.y < H + 400);
  if (M.t === 'storm' && act && G.mechT <= 0) {
    G.mechT = rnd(5, 8) / k;
    const p = tgt(W / 2, H), x = clamp(p.x + rnd(-260, 260), 60, W - 60);
    G.hazards.push({ type: 'bolt', x, w: 70, t: 0, warn: 1.25, life: 1.9, src: 'storm' }); sfx('thunder_warn', { vol: 0.5 });
  }
  if (M.t === 'lava' && act && G.mechT <= 0) {
    G.mechT = rnd(4.5, 7) / k;
    const p = tgt(W / 2, H);
    G.hazards.push({ type: 'meteor', x: clamp(p.x + rnd(-200, 200), 60, W - 60), y: clamp(p.y + rnd(-120, 160), H * 0.5, H - 80), t: 0, warn: 1.3, life: 5, src: 'lava' });
  }
  if (M.t === 'fall' && act && G.mechT <= 0) {
    G.mechT = rnd(2.2, 3.6) / k;
    const fr = rndi(0, Math.max(0, nFrames(G.lv.obj) - 1));
    EBUL.fallobj = { sheet: G.lv.obj, f: fr, n: 1, size: 86, r: 26, spin: 1.5 };
    ebullet('fallobj', rnd(50, W - 50), -60, rnd(-30, 30), 210 + 60 * k);
  }
  if (M.t === 'bubbles' && G.mechT <= 0) {
    G.mechT = rnd(1.4, 2.4) / k;
    G.bubs.push({ x: rnd(50, W - 50), y: H + 40, r: rnd(30, 52), t: 0 });
  }
  for (const u of G.bubs) {
    u.t += dt; u.y -= 120 * dt; u.x += Math.sin(u.t * 2) * 30 * dt;
    for (const b of G.eb) if (!b.dead && dist2(b.x, b.y, u.x, u.y) < (u.r + b.r) * (u.r + b.r)) { b.dead = true; u.pop = true; }
    for (const b of G.pb) if (!b.dead && b.kind === 'shot' && dist2(b.x, b.y, u.x, u.y) < (u.r + 10) * (u.r + 10)) { b.dead = true; u.pop = true; }
    if (u.pop && !u.done) { u.done = true; poof(u.x, u.y, u.r * 2.2); sfx('bubble', { vol: 0.35, gap: 0.08 }); }
  }
  G.bubs = G.bubs.filter(u => !u.pop && u.y > -80);
  if (M.t === 'spot') {
    G.spotBuff = false;
    for (const s of G.spots) { s.cx = W / 2 + Math.sin(G.t * 0.5 + s.ph) * W * 0.38; s.cy = H * 0.62 + Math.cos(G.t * 0.37 + s.ph) * H * 0.2;
      for (const p of G.players) if (p.alive && dist2(p.x, p.y, s.cx, s.cy) < 150 * 150) G.spotBuff = true; }
    if (G.spotBuff && !G.spotSaid) { G.spotSaid = true; popText('На сцене! Пушки сильнее', W / 2, H * 0.5, '#ffd34d', 30); }
  }
  // смешные объекты фона, в которые можно попасть
  for (const o of G.objs) if (o.fun && !o.hit) {
    for (const b of G.pb) {
      if (b.dead || b.kind === 'ball' || b.kind === 'mine') continue;
      if (dist2(b.x, b.y, o.x, o.y) < (o.size * 0.32) * (o.size * 0.32)) { b.dead = true; o.hp -= Math.max(1, b.dmg); spark(b.x, b.y, 40); if (o.hp <= 0) { funHit(o, b.own); break; } }
    }
  }
}
function funHit(o, p) {
  o.hit = true; p = p && p.alive ? p : G.player;
  const e = o.fun.eff;
  boom(o.x, o.y, o.size * 1.1, { fps: 16 }); poof(o.x, o.y, o.size);
  popText(o.fun.ru, o.x, o.y - 60, '#fff1a8', 30); sfx('powerup'); G.events.push('fun:' + e);
  if (e === 'coins') for (let i = 0; i < 10; i++) dropPickup('coin', o.x + rnd(-40, 40), o.y + rnd(-30, 30));
  if (e === 'shield') p.shieldT = Math.max(p.shieldT, 7);
  if (e === 'slow') G.funSlow = 4;
  if (e === 'clear') { for (const b of G.eb) poof(b.x, b.y, 40); G.eb = []; G.flash = 0.2; }
  if (e === 'heal') { if (p.lives < p.maxLives + 1) p.lives++; else addScore(1000, p.x, p.y - 80); }
  if (e === 'power') { if (p.power < 4) p.power++; else addScore(500); }
  if (e === 'bomb') { G.shake = 12; for (const en of G.enemies) if (!en.dead && dist2(en.x, en.y, o.x, o.y) < 330 * 330) hurtEnemy(en, 40, en.x, en.y, true, p); if (G.boss && G.boss.vulnerable) hurtBoss(60, G.boss.x, G.boss.y, true, p); }
  if (e === 'dizzy') { G.funDizzy = 2.5; for (const en of G.enemies) if (!en.dead) { const d = dizzy(en.x, en.y - en.def.size * 0.45, en.def.size * 0.6, 2.5); d.follow = en; d.fdy = -en.def.size * 0.45; } }
  if (e === 'magnet') G.funMagnet = 5;
  if (e === 'charge') for (let s = 0; s < 3; s++) p.charge[s] = Math.min(1, p.charge[s] + 0.4);
  if (e === 'party') { addScore(500, o.x, o.y); for (let i = 0; i < 8; i++) fx('fx_small', 0, 4, o.x + rnd(-120, 120), o.y + rnd(-120, 120), 70, { fps: 14 }); }
}
// таймеры эффектов от смешных объектов
function funTimers(dt) {
  G.funSlow = Math.max(0, (G.funSlow || 0) - dt); G.funDizzy = Math.max(0, (G.funDizzy || 0) - dt); G.funMagnet = Math.max(0, (G.funMagnet || 0) - dt);
  if (G.funSlow > 0) G.slowE = Math.min(G.slowE, 0.5);
  if (G.funMagnet > 0 && !G.magnet) G.magnet = G.player;
  else if (G.funMagnet <= 0 && G.magnet === G.player && !G.sups.some(a => a.eff === 'magnet')) G.magnet = null;
}
// отметить объект фона как «смешной» (при появлении)
function funMark(o) {
  if (!G.fun || !G.fun.length || Math.random() > 0.28) return;
  const F = G.fun[Math.floor(Math.random() * G.fun.length)];
  if (nFrames(G.lv.obj) > F.f) o.f = F.f;
  o.fun = F; o.hp = 6 * Math.max(1, G.hpMul * 0.7);
}
function funDrawObjGlow(o) {
  if (!o.fun || o.hit) return;
  spr('fx_engine', 12 + Math.floor(G.t * 8) % 4, o.x, o.y, o.size * 1.15, { alpha: 0.35 + 0.15 * Math.sin(G.t * 6) });
}
// туман и пузыри — поверх врагов (но под пулями); ночь — поверх всего, кроме пуль, бонусов и игроков
function funDrawMid() {
  for (const f of G.fogs) spr(f.k, f.f, f.x, f.y, f.size, { alpha: 0.88 });
  for (const u of G.bubs) spr('shots_enemy', 12 + (Math.floor(u.t * 4) % 2), u.x, u.y, u.r * 2.6, { alpha: 0.75 });
  if (G.mech.t === 'spot') for (const s of G.spots) if (s.cx !== undefined) spr('fx_engine', 12 + Math.floor(G.t * 6) % 4, s.cx, s.cy, 380, { alpha: 0.5 });
}
function funDrawNight() {
  if (G.mech.t !== 'night') return;
  const p = G.players.length > 1 ? null : G.player;
  if (!p) { ctx.fillStyle = 'rgba(8,10,40,0.45)'; ctx.fillRect(0, 0, W, H); return; }
  // тёмная пелена с «фонарём» вокруг самолёта: запечённая маска 1200×1200
  const R = 600;
  const c = baked('nightmask', R * 2, R * 2, g => {
    const gr = g.createRadialGradient(R, R, 120, R, R, 330);
    gr.addColorStop(0, 'rgba(8,10,40,0)'); gr.addColorStop(1, 'rgba(8,10,40,0.6)');
    g.fillStyle = gr; g.fillRect(0, 0, R * 2, R * 2); return true;
  });
  const x0 = p.x - R, y0 = p.y - 60 - R;
  blit(c, Math.round(x0), Math.round(y0), R * 2, R * 2);
  ctx.fillStyle = 'rgba(8,10,40,0.6)';
  if (y0 > 0) ctx.fillRect(0, 0, W, y0);
  if (y0 + R * 2 < H) ctx.fillRect(0, y0 + R * 2, W, H - y0 - R * 2);
  if (x0 > 0) ctx.fillRect(0, Math.max(0, y0), x0, R * 2);
  if (x0 + R * 2 < W) ctx.fillRect(x0 + R * 2, Math.max(0, y0), W - x0 - R * 2, R * 2);
}
