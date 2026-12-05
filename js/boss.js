'use strict';
// Облачные асы — боссы: гусь Хонкинс, Барон фон Тандербальд (3 фазы) и общий босс тура (300 боссов из CONTENT).

function bossSprite(b) {
  // какой лист/кадр рисовать сейчас
  if (b.key === 'gen') {
    const posed = b.pose !== null && b.pose !== undefined && b.pose !== false;
    if (b.own) {   // свой лист 3×2: покой A, покой B, атака 1, атака 2, попадание, побеждён
      if (b.state === 'dying') return [b.sheet, 5];
      if (b.hitT > 0) return [b.sheet, 4];
      if (posed) return [b.sheet, 2 + (Math.floor(b.t * 4) % 2)];
      return [b.sheet, Math.floor(b.t * 3) % 2];
    }
    // временный: увеличенный враг 4×2
    if (b.state === 'dying') return [b.sheet, 7];
    if (b.hitT > 0) return [b.sheet, 6];
    if (posed) return [b.sheet, 4 + (Math.floor(b.t * 4) % 2)];
    return [b.sheet, Math.floor(b.t * 8) % 4];
  }
  if (b.key === 'goose') {
    if (b.state === 'dying') return ['goose_moves', 5];
    if (b.hitT > 0) return ['goose_moves', 3];
    if (b.pose !== null && b.pose !== undefined) return ['goose_moves', b.pose];
    return ['goose_fly', Math.floor(b.t * (b.atk && b.atk.name === 'dive' ? 16 : 9)) % 4];
  }
  if (b.state === 'trans' || b.state === 'dying') return ['boss_extra', b.extra];
  const k = 'boss_p' + (b.phase + 1);
  if (b.hitT > 0) return [k, 3];
  if (b.pose) return [k, 2];
  return [k, Math.floor(b.t * 3) % 2];
}

function genBossDef() {
  const T = G.T, B = T.tour.boss, sheet = wkey(T.n) + '_b' + T.k;
  const own = T.n > 1 ? has(sheet) : has('w001_b1');
  const stands = ['en_cloudlet', 'en_balloon', 'en_gramophone', 'en_umbrella', 'en_crow', 'en_bee', 'en_bomb'];
  let h = 0; for (const c of B.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const sk = own ? (T.n > 1 ? sheet : 'w001_b1') : (T.n === 1 ? 'en_cloudlet' : stands[h % stands.length]);
  const nph = B.phases || 1, hp = B.hp * G.bossHpMul * (nph > 1 ? 0.6 : 1) * (B.r ? B.r.hpk : 1);
  const atks = QS.get('atks') === 'all' ? Object.keys(ATK).filter(a => a !== 'rage' && a !== 'SIG') : B.atks;
  // рецепт: размер задаёт и картинку, и хитбокс (setPhase берёт размеры кадра)
  const size = B.r ? (own ? B.r.sz : B.r.sz * 0.9) : (own ? 330 : 300);
  return { name: B.name, title: B.title, B, own, sheet: sk, atks, phases: Array.from({ length: nph }, () => ({ hp, key: sk, size })) };
}
function startBoss() {
  const def = G.bossKey === 'gen' ? genBossDef() : BOSSES[G.bossKey];
  if (G.bossKey !== 'gen') def.phases.forEach(ph => { if (!ph.hp0) ph.hp0 = ph.hp; ph.hp = ph.hp0 * G.bossHpMul; });
  const b = {
    key: G.bossKey, def, phase: 0, t: 0, x: W / 2, y: -260, state: 'enter', stateT: 0,
    hp: 0, maxHp: 0, flash: 0, hitT: 0, sq: 0, pose: null, atk: null, cd: 1.6, last: null,
    vulnerable: false, anger: false, extra: 0, rx: 100, ry: 80, size: 300
  };
  if (b.key === 'gen') { b.own = def.own; b.sheet = def.sheet; }
  if (b.key === 'gen' && def.B && def.B.r && QS.get('atks') !== 'all') {
    const R = def.B.r; b.R = R; b.rph = 0; b.mvs = {}; b.qT = R.qt; b.sigT = 6 / R.spd; b.alpha = 1;
    if (QS.get('rmove')) R.mv = R.mv.map(() => QS.get('rmove'));   // отладка: ?rmove=jump ?rsig=vacuum ?rquirk=nap ?rsize=giant
    if (QS.get('rsig')) R.sig.t = QS.get('rsig');
    if (QS.get('rquirk')) R.quirk = QS.get('rquirk');
  }
  G.boss = b;
  setPhase(b, 0);
  playMusic('mus_boss');
  sfx('alarm', { vary: 0 });
  if (b.key === 'gen') bossVoice(b, 'intro', 600);
  else sfx(b.key === 'goose' ? 'honk' : 'voice_baron1', { vary: 0 });
  if (b.key === 'goose') setTimeout(() => sfx('voice_goose', { vary: 0 }), 700);
  G.events.push('boss:' + b.key);
}
function setPhase(b, i) {
  const ph = b.def.phases[i];
  b.phase = i; b.ph = ph;
  b.hp = b.maxHp = ph.hp;
  b.size = ph.size;
  const s = sprSize(ph.key, 0, ph.size);
  b.rx = s.w * 0.36; b.ry = s.h * 0.34;
  b.atk = null; b.cd = 1.4; b.last = null; b.anger = false;
  G.events.push('phase:' + (i + 1));
}

// реплика босса: звук vb_<id>_<what>, если озвучено; плюс надпись
function bossVoice(b, what, delay) {
  const B = b.def.B; if (!B) return;
  const line = B.lines && B.lines[what];
  const go_ = () => { if (G && G.boss === b) { sfx('vb_' + B.id + '_' + what, { vary: 0 }); if (line) popText('«' + line + '»', W / 2, Math.max(140, b.y - b.ry - 40), '#fff3d6', 28); } };
  if (delay) setTimeout(go_, delay); else go_();
}
function bossAttacks(b) {
  if (b.key === 'gen') return b.def.atks.filter(a => ATK[a]);
  if (b.key === 'goose') return ['eggs', 'feathers', 'honk', 'dive'];
  if (b.phase === 0) return ['cannons', 'balls', 'cannons', 'crows'];
  if (b.phase === 1) return ['bubbles', 'ducks', 'anchor'];
  return b.hp < b.maxHp * 0.4 ? ['lightning', 'hail', 'tornado', 'rain'] : ['lightning', 'hail', 'tornado'];
}

function updateBoss(dt) {
  const b = G.boss;
  if (!b) return;
  b.t += dt; b.stateT += dt;
  b.flash = Math.max(0, b.flash - dt); b.flashCd = Math.max(0, (b.flashCd || 0) - dt); b.hitT = Math.max(0, b.hitT - dt); b.sq = Math.max(0, b.sq - dt * 3);
  const p = tgt(b.x, b.y);
  const homeY = b.R ? bossHome(b).y : b.key === 'goose' || b.key === 'gen' ? 250 : (b.phase === 2 ? 270 : 240);
  if (b.state === 'enter') {
    b.vulnerable = false;
    b.y = lerp(-260, homeY, easeOutBack(Math.min(1, b.stateT / 2.4)));
    if (b.stateT > 2.6) { b.state = 'fight'; b.stateT = 0; G.state = 'boss'; b.vulnerable = true; }
    return;
  }
  if (b.state === 'trans') { updateTrans(b, dt); return; }
  if (b.state === 'dying') { updateDying(b, dt); return; }
  // движение и атаки: у боссов с рецептом — своя система боя (boss2.js)
  if (b.R) updateGenBoss(b, dt);
  const busy = b.R || (b.atk && (b.atk.name === 'dive' || b.atk.name === 'charge'));
  if (!busy) {
    const spd = b.key === 'goose' ? 0.7 : b.key === 'gen' ? (b.anger ? 0.85 : 0.6) : [0.45, 0.9, 0.55][b.phase];
    const ax = b.phase === 1 ? 200 : 170;
    const tx = W / 2 + Math.sin(b.t * spd) * ax;
    const ty = homeY + (b.phase === 1 ? Math.sin(b.t * spd * 2) * 50 : Math.sin(b.t * 1.3) * 14);
    b.x = lerp(b.x, tx, Math.min(1, dt * 3)); b.y = lerp(b.y, ty, Math.min(1, dt * 3));
  }
  // атаки
  if (b.R) { } else if (!b.atk) {
    b.cd -= dt * (b.anger ? 1.35 : 1) * Math.sqrt(G.fireMul);
    if (b.cd <= 0) {
      const list = bossAttacks(b).filter(a => a !== b.last);
      const name = pick(list);
      b.atk = { name, t: 0, n: 0 }; b.last = name;
      G.events.push('atk:' + name);
    }
  } else {
    b.atk.t += dt * (b.anger ? 1.2 : 1);
    if (ATK[b.atk.name](b, b.atk, dt)) { b.atk = null; b.pose = null; b.cd = rnd(0.7, 1.3); }
  }
  // касание
  if (p.alive && b.vulnerable && !(b.qz && b.qz.name === 'nap')) {
    const dx = (p.x - b.x) / (b.rx * 0.85), dy = (p.y - b.y) / (b.ry * 0.85);
    if (dx * dx + dy * dy < 1) playerHit(p, 'boss');
  }
  if (b.key === 'gen' && !b.R && !b.anger && b.def.phases.length === 1 && b.hp < b.maxHp * 0.4) {
    b.anger = true; bossVoice(b, 'anger'); sfx('alarm', { vol: 0.6 }); G.shake = 10;
  }
  // ярость гуся
  if (b.key === 'goose' && !b.anger && b.hp < b.maxHp * 0.5) {
    b.anger = true; b.pose = 4; b.atk = { name: 'rage', t: 0, n: 0 };
    sfx('honk'); popText('Хонкинс в ярости!', W / 2, 420, '#ff7a5c', 40);
  }
}

// каждая атака: вернуть true, когда закончилась. a.t — время атаки, a.n — счётчик шагов
function every(a, times) {
  // сработать по очереди в моменты times[]
  if (a.n < times.length && a.t >= times[a.n]) { a.n++; return a.n; }
  return 0;
}
const ATK = {
  rage(b, a) { b.pose = 4; b.x += Math.sin(a.t * 50) * 3; return a.t > 1.0; },
  eggs(b, a) {
    b.pose = 0;
    const k = every(a, [0.35, 0.8, 1.25, b.anger ? 1.7 : 99]);
    if (k) {
      const tx = clamp(tgt(b.x, b.y).x + rnd(-160, 160), 60, W - 60);
      const T = rnd(1.0, 1.3);
      ebullet('egg', b.x + rnd(-40, 40), b.y + 60, (tx - b.x) / T, -120, { ay: 260, hatch: T });
      sfx('throw', { vol: 0.7 });
    }
    return a.t > (b.anger ? 2.1 : 1.7);
  },
  feathers(b, a) {
    b.pose = 1;
    const k = every(a, [0.35, 0.75, 1.15, b.anger ? 1.55 : 99]);
    if (k) {
      const n = 9, off = (k % 2) * 0.09;
      for (let i = 0; i < n; i++) {
        const ang = Math.PI / 2 + (i - (n - 1) / 2) * 0.19 + off;
        ebullet('feather', b.x, b.y + 50, Math.cos(ang) * 330 * G.diff, Math.sin(ang) * 330 * G.diff);
      }
      sfx('whoosh', { vol: 0.7 });
    }
    return a.t > 1.6;
  },
  honk(b, a) {
    b.pose = 2;
    const k = every(a, [0.4, 1.0, b.anger ? 1.6 : 99]);
    if (k) {
      const n = 20, off = k * 0.15;
      for (let i = 0; i < n; i++) { const ang = off + i * Math.PI * 2 / n; ebullet('star', b.x, b.y + 40, Math.cos(ang) * 210 * G.diff, Math.sin(ang) * 210 * G.diff); }
      sfx('honk'); G.shake = Math.max(G.shake, 6);
    }
    return a.t > (b.anger ? 2.0 : 1.5);
  },
  dive(b, a, dt) {
    const p = tgt(b.x, b.y);
    if (a.t < 0.7) { b.pose = 4; b.x += Math.sin(a.t * 60) * 3; if (!a.x0) { a.x0 = b.x; a.y0 = b.y; } return false; }
    b.pose = null;
    if (!a.go) { a.go = true; a.tx = p.x; sfx('dive'); sfx('honk', { vol: 0.6 }); }
    const u = (a.t - 0.7) / 1.5;
    if (u >= 1) return true;
    const yy = Math.sin(u * Math.PI);
    b.x = lerp(a.x0, a.tx, Math.sin(u * Math.PI / 2)) ;
    b.y = lerp(a.y0, H * 0.68, yy);
    if (Math.random() < dt * 20) fx('fx_small', 4, 4, b.x + rnd(-60, 60), b.y - 80, 70, { fps: 12 });
    return false;
  },
  cannons(b, a) {
    const k = every(a, [0.4, 0.9, 1.4]);
    b.pose = a.t > 0.3 && a.t < 1.6;
    if (k) {
      const p = tgt(b.x, b.y);
      for (const sx of [-0.55, 0.55]) {
        const ox = b.x + b.rx * sx, oy = b.y + b.ry * 0.5;
        const aim = Math.atan2(p.y - oy, p.x - ox);
        for (const d of [-0.22, 0, 0.22]) ebullet('shoe', ox, oy, Math.cos(aim + d) * 290 * G.diff, Math.sin(aim + d) * 290 * G.diff);
        poof(ox, oy, 70);
      }
      sfx('cannon'); G.shake = Math.max(G.shake, 4);
    }
    return a.t > 1.8;
  },
  balls(b, a) {
    const k = every(a, [0.3, 0.8, 1.3]);
    b.pose = a.t < 1.5;
    if (k) {
      const x = clamp(tgt(b.x, b.y).x + rnd(-200, 200), 80, W - 80);
      ebullet('ball', b.x, b.y + b.ry * 0.4, (x - b.x) * 0.8, 160, { burst: 1.25, ay: 80 });
      sfx('cannon', { vol: 0.8, rate: 0.8 });
    }
    return a.t > 1.8;
  },
  crows(b, a) {
    if (every(a, [0.2])) {
      b.pose = true; sfx('voice_baron2', { vary: 0 });
      a.spawnAt = [0.3, 0.8, 1.3];
    }
    if (a.spawnAt) {
      while (a.spawnAt.length && a.t >= a.spawnAt[0]) {
        a.spawnAt.shift();
        const x = rnd(110, W - 110); spawnEnemy('crow', x, -70, 'dive', { ax: x, ay: rnd(140, 240), wave: -1 });
      }
    }
    if (a.t > 0.6) b.pose = false;
    return a.t > 2.0;
  },
  bubbles(b, a, dt) {
    b.pose = true;
    a.acc = (a.acc || 0) + dt;
    const step = b.anger ? 0.09 : 0.12;
    while (a.acc > step) {
      a.acc -= step;
      const u = a.t / 2.4, ang = Math.PI / 2 + Math.sin(u * Math.PI * 2) * 1.0;
      ebullet('bubble', b.x, b.y + b.ry * 0.4, Math.cos(ang) * 175 * G.diff, Math.sin(ang) * 175 * G.diff, { wave: 40 });
      sfx('bubble', { vol: 0.35, gap: 0.1 });
    }
    return a.t > 2.4;
  },
  ducks(b, a) {
    const k = every(a, [0.3, 0.7, 1.1]);
    b.pose = a.t < 1.3;
    if (k) {
      const ang = Math.PI / 2 + (k - 2) * 0.7;
      ebullet('duck', b.x, b.y + 40, Math.cos(ang) * 210, Math.sin(ang) * 210, { homing: 2.4, turn: 1.6 });
      sfx('squeak', { vol: 0.8 });
    }
    return a.t > 1.6;
  },
  anchor(b, a) {
    if (every(a, [0.1])) {
      G.hazards.push({ type: 'anchor', t: 0, life: 3.4, len: 0, ang: 0 });
      sfx('chain'); b.pose = true;
    }
    if (a.t > 0.5) b.pose = false;
    return a.t > 3.6;
  },
  lightning(b, a) {
    if (every(a, [0.1])) {
      b.pose = true;
      const n = b.hp < b.maxHp * 0.5 ? 4 : 3;
      const px = tgt(b.x, b.y).x;
      const xs = [clamp(px, 70, W - 70)];
      for (let k = 0; k < 60 && xs.length < n; k++) { const x = rnd(70, W - 70); if (xs.every(v => Math.abs(v - x) > 125)) xs.push(x); }
      for (const x of xs) G.hazards.push({ type: 'bolt', x, w: 96, t: 0, warn: 0.95 / Math.sqrt(G.diff), life: 1.6 });
      sfx('thunder_warn', { vol: 0.6 });
    }
    if (a.t > 1.2) b.pose = false;
    return a.t > 1.9;
  },
  hail(b, a) {
    const k = every(a, [0.3, 0.75, 1.2]);
    b.pose = a.t < 1.4;
    if (k) {
      const p = tgt(b.x, b.y), aim = Math.atan2(p.y - b.y, p.x - b.x);
      for (let i = -3; i <= 3; i++) ebullet('hail', b.x + i * 20, b.y + b.ry * 0.4, Math.cos(aim + i * 0.16) * 260 * G.diff, Math.sin(aim + i * 0.16) * 260 * G.diff);
      sfx('hail', { vol: 0.7 });
    }
    return a.t > 1.6;
  },
  tornado(b, a) {
    if (every(a, [0.2])) {
      b.pose = true;
      for (const side of [-1, 1]) G.hazards.push({ type: 'tornado', x: b.x + side * 120, y: b.y + 60, x0: W / 2 + side * 170, side, t: 0, life: 9, r: 40 });
      sfx('wind', { vol: 0.9 });
    }
    if (a.t > 0.8) b.pose = false;
    return a.t > 2.2;
  },
  rain(b, a, dt) {
    b.pose = a.t < 0.6;
    a.acc = (a.acc || 0) + dt;
    while (a.acc > 0.09) { a.acc -= 0.09; ebullet('drop', rnd(30, W - 30), -20, rnd(-30, 30), 330 * G.diff); }
    if (every(a, [0.05])) sfx('rain', { vol: 0.8 });
    return a.t > 3.0;
  }
};

function updateHazards(dt) {
  for (const h of G.hazards) {
    h.t += dt;
    if (h.type === 'bolt') {
      if (h.t >= h.warn && !h.struck) { h.struck = true; sfx('thunder', { vol: 0.9, gap: 0.05 }); G.lightning = 0.35; G.shake = Math.max(G.shake, 8); }
      if (h.vx && h.struck) { h.x += h.vx * dt; if (h.x < 40 || h.x > W - 40) { h.vx = -h.vx; h.x = clamp(h.x, 40, W - 40); } }
      if (h.struck && h.t < (h.sweep ? h.life : h.warn + 0.55)) for (const p of G.players) if (p.alive && Math.abs(p.x - h.x) < h.w / 2 + 6) playerHit(p, h.src || 'bolt');
    }
    if (h.type === 'anchor') {
      const b = G.boss; if (!b) { h.t = h.life; continue; }
      h.len = Math.min(470, h.len + 520 * dt) * (h.t > h.life - 0.5 ? 0.9 : 1);
      h.ang = Math.sin(h.t * 2.1) * 1.05;
      h.x = b.x + Math.sin(h.ang) * h.len; h.y = b.y + 40 + Math.cos(h.ang) * h.len;
      for (const p of G.players) if (p.alive && dist2(p.x, p.y, h.x, h.y) < 52 * 52) playerHit(p, 'anchor');
    }
    if (h.type === 'tornado') {
      h.y += 95 * G.diff * dt;
      h.x = h.x0 + Math.sin(h.t * 1.4 * h.side) * 190;
      for (const p of G.players) if (p.alive && dist2(p.x, p.y, h.x, h.y) < (h.r + 20) * (h.r + 20)) playerHit(p, 'tornado');
      if (h.y > H + 120) h.t = h.life;
    }
    if (h.type === 'meteor') {
      if (h.t >= h.warn && !h.struck) {
        h.struck = true; boom(h.x, h.y, 220, { fps: 18 }); sfx('boom_big', { vol: 0.7, gap: 0.05 }); G.shake = Math.max(G.shake, 7);
        for (const p of G.players) if (p.alive && dist2(p.x, p.y, h.x, h.y) < 85 * 85) playerHit(p, 'meteor');
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; ebullet(bk('small'), h.x, h.y, Math.cos(a) * 200 * G.diff, Math.sin(a) * 200 * G.diff); }
        h.life = h.t + 0.1;
      }
    }
  }
  G.lightning = Math.max(0, (G.lightning || 0) - dt * 1.5);
  G.hazards = G.hazards.filter(h => h.t < h.life && !h.dead);
}
function drawHazards() {
  for (const h of G.hazards) {
    if (h.type === 'bolt') {
      if (!h.struck) {
        const a = 0.18 + 0.18 * (Math.floor(h.t * 12) % 2);
        ctx.fillStyle = 'rgba(255,236,120,' + a + ')';
        ctx.fillRect(h.x - h.w / 2, 0, h.w, H);
        const wk = has('shots_boss2') ? 'shots_boss2' : 'fx_small', w0 = has('shots_boss2') ? 6 : 0, wn = has('shots_boss2') ? 2 : 4;
        spr(wk, w0 + Math.floor(h.t * 16) % wn, h.x, 50, 80);
        spr(wk, w0 + Math.floor(h.t * 16 + 1) % wn, h.x, H - 60, 60);
      } else if (h.t < (h.sweep ? h.life : h.warn + 0.55)) {
        const seg = 190;
        if (has('shots_boss2')) for (let y = 0, i = 0; y < H + seg; y += seg * 0.96, i++) spr('shots_boss2', 4 + ((i + Math.floor(h.t * 20)) % 2), h.x, y + seg / 2, seg, { sx: 1.2 });
        else for (let y = 0, i = 0; y < H + seg; y += seg * 0.9, i++) spr('shots_boss', 4, h.x + (i % 2 ? 4 : -4), y, seg, { flip: (i + Math.floor(h.t * 20)) % 2 === 0, sx: 1.1 });
      }
    }
    if (h.type === 'anchor') {
      const b = G.boss; if (!b) continue;
      ctx.save();
      ctx.strokeStyle = '#2b1a10'; ctx.lineWidth = 7; ctx.setLineDash([12, 6]);
      ctx.beginPath(); ctx.moveTo(b.x, b.y + 40); ctx.lineTo(h.x, h.y); ctx.stroke();
      ctx.restore();
      spr('shots_boss', 2, h.x, h.y, 100, { rot: -h.ang });
    }
    if (h.type === 'tornado') spr('shots_boss', 5, h.x, h.y, 150, { sx: Math.sin(h.t * 18) > 0 ? 1 : -1, rot: Math.sin(h.t * 6) * 0.08 });
    if (h.type === 'meteor' && !h.struck) {
      const k = h.t / h.warn;
      spr('fx_small', Math.floor(h.t * 16) % 4, h.x, h.y, 120 * (1.3 - 0.5 * k), { alpha: 0.5 + 0.5 * (Math.floor(h.t * 10) % 2) });
      const sk = EBUL[bk('big')]; spr(sk.sheet || 'shots_enemy', sk.f, h.x, h.y - (1 - k) * 700, 90, { rot: h.t * 4 });
    }
  }
}

function hurtBoss(dmg, x, y, quiet, p) {
  const b = G.boss;
  if (!b || !b.vulnerable) return;
  if (G.freeze > 0) dmg *= 1.3;
  if (b.R) { const m = bossDmgMul(b, x, y); dmg *= m; if (m < 0.7 && Math.random() < 0.05) sfx('clank', { vol: 0.3, gap: 0.2 }); if (b.qz && b.qz.name === 'nap' && b.qz.t < b.qz.dur - 0.6) { b.qz.t = QUIRK.nap.dur - 0.6; popText('Кто посмел?!', b.x, b.y - b.ry - 20, '#ff7a5c', 30); } }
  b.hp -= dmg;
  G.dmgDealt += dmg;
  chargeSupers(p || G.player, dmg * 0.55);
  if (b.key === 'gen' && Math.random() < dmg * 0.002 && (b.lastHitLine || 0) < b.t - 12) { b.lastHitLine = b.t; bossVoice(b, 'hit'); }
  if (b.flash <= 0 && (b.flashCd || 0) <= 0) {
    b.flash = 0.05; b.flashCd = 0.2; b.sq = 0.6;
    if (Math.random() < 0.35) b.hitT = 0.09;
    if (!quiet || Math.random() < 0.3) spark(x, y, 50);
    sfx('hit_boss', { vol: 0.35, gap: 0.06 });
  }
  if (Math.random() < 0.03) addScore(10);
  if (b.hp <= 0) bossPhaseDown(b);
}

function bossPhaseDown(b) {
  b.vulnerable = false; b.atk = null; b.pose = null;
  addScore(5000 * (b.phase + 1), b.x, b.y);
  G.eb.forEach(e => poof(e.x, e.y, 40)); G.eb = [];
  G.hazards = [];
  G.enemies.forEach(e => { if (!e.dead) killEnemy(e); });
  G.shake = 18; G.flash = 0.3;
  sfx('boom_big'); sfx('bdysh');
  for (let i = 0; i < 6; i++) dropPickup('coin', b.x + rnd(-80, 80), b.y + rnd(-40, 40));
  if (b.key === 'gen' && b.phase < b.def.phases.length - 1) {
    // общий босс: вторая фаза — ярость, без смены листа
    setPhase(b, b.phase + 1); b.anger = true; b.vulnerable = true; b.state = 'fight'; b.stateT = 0;
    bossVoice(b, 'anger'); dropPickup('battery', b.x, b.y); dropPickup('heart', b.x - 40, b.y);
    popText(b.def.name + ' в ярости!', W / 2, 420, '#ff7a5c', 38);
    return;
  }
  if (b.key === 'goose' || b.key === 'gen' || b.phase === b.def.phases.length - 1) {
    b.state = 'dying'; b.stateT = 0; b.extra = 3;
    G.events.push('bossDead');
    if (b.key === 'baron') sfx('voice_baron3', { vary: 0 });
    else if (b.key === 'gen') { bossVoice(b, 'defeat'); sfx('fall'); }
    else { sfx('honk', { rate: 0.7 }); sfx('fall'); }
  } else {
    b.state = 'trans'; b.stateT = 0; b.extra = b.phase === 0 ? 0 : 2;
    sfx(b.phase === 0 ? 'pop' : 'inhale', { vol: 1 });
    if (b.phase === 0) dropPickup('heart', b.x, b.y);
    dropPickup('battery', b.x + 40, b.y);
  }
}

function updateTrans(b, dt) {
  // Барон: 0 → лопнул дирижабль → злится в ванне → фаза 2;  1 → вдыхает бурю → фаза 3
  b.y = lerp(b.y, 250, dt * 2); b.x = lerp(b.x, W / 2, dt * 2);
  if (b.phase === 0) {
    if (b.stateT < 1.5) { b.extra = 0; if (Math.random() < dt * 10) boom(b.x + rnd(-150, 150), b.y + rnd(-90, 90), rnd(90, 160)); }
    else { if (b.extra !== 1) { b.extra = 1; sfx('voice_baron2', { vary: 0 }); } }
    if (b.stateT > 2.8) { setPhase(b, 1); b.state = 'fight'; b.stateT = 0; b.vulnerable = true; sfx('splash'); }
  } else {
    b.extra = 2;
    b.sq = -Math.min(1, b.stateT / 2) * 0.5;
    if (Math.random() < dt * 8) fx('fx_small', 4, 4, rnd(0, W), rnd(0, 300), 120, { fps: 8, vx: (b.x - 360) * -1, vy: 60 });
    if (b.stateT > 2.4) { setPhase(b, 2); b.state = 'fight'; b.stateT = 0; b.vulnerable = true; G.lightning = 0.6; sfx('thunder'); sfx('voice_baron1', { vary: 0 }); }
  }
}

function updateDying(b, dt) {
  if (b.key === 'goose' || b.key === 'gen') {
    b.y += (60 + b.stateT * 260) * dt; b.x += Math.sin(b.stateT * 6) * 120 * dt;
    if (Math.random() < dt * 14) boom(b.x + rnd(-100, 100), b.y + rnd(-80, 80), rnd(80, 150));
    if (Math.random() < dt * 20) smoke(b.x + rnd(-60, 60), b.y, 70);
    if (b.stateT > 2.6 && G.state !== 'clear') { G.boss = null; levelClear(); }
    return;
  }
  // Барон: туча лопается дождём → сам Барон опускается с зонтиком → выходит Солнышко
  if (b.stateT < 1.8) { b.extra = 3; if (Math.random() < dt * 12) boom(b.x + rnd(-170, 170), b.y + rnd(-110, 110), rnd(90, 170)); }
  else if (b.stateT < 4.0) {
    if (b.extra !== 4) { b.extra = 4; b.y0 = b.y; sfx('fall'); }
    b.y = b.y0 + (b.stateT - 1.8) * 230; b.x = W / 2 + Math.sin(b.stateT * 3) * 60;
  } else {
    if (b.extra !== 5) { b.extra = 5; b.x = W / 2; b.y = -200; G.flash = 0.6; sfx('sun', { vary: 0 }); setTimeout(() => sfx('voice_sun', { vary: 0 }), 1200); }
    b.y = lerp(b.y, 330, dt * 2);
    if (b.stateT > 6.2 && G.state !== 'clear') { levelClear(); }
  }
}

function drawBossBack() {
  const b = G.boss;
  if (!b || b.state !== 'dying' || b.extra !== 5) return;
  // солнечное сияние
  spr('fx_engine', 12 + Math.floor(G.t * 8) % 4, b.x, b.y, 520, { alpha: 0.7, rot: G.t });
}
function drawBoss() {
  const b = G.boss;
  if (!b) return;
  const [key, fi] = bossSprite(b);
  let size = b.size;
  if (key === 'boss_extra') size = [360, 300, 330, 380, 200, 300][fi];
  drawGenBossExtras(b, true);
  if (b.key === 'gen' && b.anger && b.state === 'fight' && Math.floor(G.t * 6) % 2) spr('fx_engine', 12 + Math.floor(G.t * 8) % 4, b.x, b.y, size * 1.3, { alpha: 0.25 });
  const q = b.sq;
  const sx = 1 + 0.08 * q, sy = 1 - 0.07 * q;
  const rot = b.state === 'dying' && (b.key === 'goose' || b.key === 'gen') ? Math.sin(b.stateT * 5) * 0.4 : Math.sin(b.t * 1.7) * 0.03;
  spr(key, fi, b.x, b.y, size, { sx, sy, rot: rot + (b.qrot || 0), white: b.flash > 0 ? 0.45 : 0, alpha: b.alpha === undefined ? 1 : b.alpha });
  drawGenBossExtras(b, false);
}

// ---------- новые приёмы боссов (общие для 300 боссов) ----------
const bsp = sp => sp * G.diff;
Object.assign(ATK, {
  spiral(b, a, dt) {
    b.pose = 1; a.acc = (a.acc || 0) + dt;
    const step = b.anger ? 0.06 : 0.08;
    while (a.acc > step) { a.acc -= step; a.ang = (a.ang || 0) + 0.38; for (const o of [0, Math.PI]) { const an = a.ang + o; ebullet(bk('small'), b.x, b.y + 30, Math.cos(an) * bsp(200), Math.sin(an) * bsp(200)); } sfx('shoot_b', { vol: 0.2, gap: 0.1 }); }
    return a.t > 2.4;
  },
  ring(b, a) {
    const k = every(a, [0.3, 0.8, b.anger ? 1.3 : 99]);
    b.pose = a.t < 1.4;
    if (k) { const n = 18, off = k * 0.17; for (let i = 0; i < n; i++) { const an = off + i * Math.PI * 2 / n; ebullet(bk('med'), b.x, b.y + 30, Math.cos(an) * bsp(190), Math.sin(an) * bsp(190)); } sfx('pop', { vol: 0.7 }); }
    return a.t > 1.6;
  },
  wall(b, a) {
    const k = every(a, [0.3, 1.1, b.anger ? 1.9 : 99]);
    b.pose = a.t < 2;
    if (k) { const gap = clamp(tgt(b.x, b.y).x + rnd(-120, 120), 110, W - 110); for (let x = 30; x < W; x += 52) if (Math.abs(x - gap) > 85) ebullet(bk('small'), x, b.y - 20, 0, bsp(170)); sfx('whoosh', { vol: 0.6 }); }
    return a.t > 2.2;
  },
  mines(b, a) {
    const k = every(a, [0.2, 0.5, 0.8, 1.1, b.anger ? 1.4 : 99]);
    b.pose = a.t < 1.5;
    if (k) { const x = rnd(80, W - 80); ebullet(bk('bomb'), b.x, b.y + 40, (x - b.x) * 0.9, 60, { ay: 40, burst: 1.7 + rnd(0, 0.4), burstKind: bk('small'), burstN: 8 }); sfx('throw', { vol: 0.6 }); }
    return a.t > 1.8;
  },
  swarm(b, a, dt) {
    b.pose = 1; a.acc = (a.acc || 0) + dt;
    while (a.acc > 0.16 && (a.n2 = (a.n2 || 0)) < (b.anger ? 12 : 8)) { a.acc -= 0.16; a.n2++; const an = Math.PI / 2 + rnd(-1.2, 1.2); ebullet(bk('spin'), b.x, b.y + 30, Math.cos(an) * bsp(170), Math.sin(an) * bsp(170), { homing: 1.6, turn: 1.8 }); sfx('buzz', { vol: 0.35, gap: 0.12 }); }
    return a.t > 2.0;
  },
  zigzag(b, a) {
    const k = every(a, [0.25, 0.55, 0.85, 1.15, b.anger ? 1.45 : 99]);
    b.pose = a.t < 1.5;
    if (k) { for (const s of [-1, 1]) ebullet(bk('med'), b.x + s * 40, b.y + 40, 0, bsp(230), { wave: 160 * s }); sfx('boing', { vol: 0.5, gap: 0.1 }); }
    return a.t > 1.7;
  },
  bounce(b, a) {
    const k = every(a, [0.3, 0.8, b.anger ? 1.3 : 99]);
    b.pose = a.t < 1.4;
    if (k) { for (const s of [-1, 1]) ebullet(bk('big'), b.x, b.y + 40, s * bsp(260), bsp(180), { bounce: 3, r: 18, life: 6 }); sfx('boing', { vol: 0.7 }); }
    return a.t > 1.6;
  },
  summon(b, a) {
    if (every(a, [0.2])) {
      b.pose = true; bossVoice(b, 'hit');
      const pool = Object.keys(G.edefs).filter(k => G.edefs[k].own); const t = pool.length ? pick(pool) : pick(['cloudlet', 'bee', 'crow']);
      // 05.12 баланс: не копить толпу — подмога только если на экране мало врагов
      const live = G.enemies.filter(e => !e.dead).length;
      a.spawn = live >= 5 ? [] : (b.anger ? [0.3, 0.6, 0.9] : [0.3, 0.7]); a.type = t;
    }
    if (a.spawn) while (a.spawn.length && a.t >= a.spawn[0]) { a.spawn.shift(); const x = rnd(110, W - 110); const d = G.edefs[a.type]; const beh = d && d.arche === 'dive' || a.type === 'crow' ? 'dive' : 'form'; spawnEnemy(a.type, x, -70, beh, { ax: x, ay: rnd(150, 300), wave: -1 }); }
    if (a.t > 0.6) b.pose = false;
    return a.t > 1.8;
  },
  charge(b, a, dt) {
    const p = tgt(b.x, b.y);
    if (a.t < 0.8) { b.pose = 1; b.x += Math.sin(a.t * 60) * 3; if (!a.x0) { a.x0 = b.x; a.y0 = b.y; } return false; }
    if (!a.go) { a.go = true; a.tx = p.x; a.ty = Math.min(p.y - 60, H * 0.7); sfx('dive'); }
    const u = (a.t - 0.8) / 1.4;
    if (u >= 1) return true;
    const yy = Math.sin(u * Math.PI);
    b.x = lerp(a.x0, a.tx, Math.sin(u * Math.PI / 2)); b.y = lerp(a.y0, a.ty, yy);
    if (Math.random() < dt * 20) smoke(b.x + rnd(-60, 60), b.y - 60, 60);
    return false;
  },
  flower(b, a) {
    const k = every(a, [0.3, 0.6, 0.9]);
    b.pose = a.t < 1.2;
    if (k) { const n = 5, off = (b.t * 0.7) % 6; for (let i = 0; i < n; i++) { const an = off + i * Math.PI * 2 / n; ebullet(bk('med'), b.x, b.y + 30, Math.cos(an) * bsp(140 + k * 50), Math.sin(an) * bsp(140 + k * 50)); } sfx('pop', { vol: 0.5 }); }
    return a.t > 1.4;
  },
  snipe(b, a) {
    const k = every(a, [0.5, 0.9, 1.3, b.anger ? 1.7 : 99]);
    b.pose = a.t < 1.8;
    if (k) { const p = tgt(b.x, b.y), an = Math.atan2(p.y - b.y, p.x - b.x); ebullet(bk('long'), b.x, b.y + 40, Math.cos(an) * bsp(520), Math.sin(an) * bsp(520)); sfx('shoot_a', { vol: 0.6, rate: 0.7 }); }
    return a.t > 2.0;
  },
  shotgun(b, a) {
    const k = every(a, [0.4, 1.0, b.anger ? 1.5 : 99]);
    b.pose = a.t < 1.6;
    if (k) { const p = tgt(b.x, b.y), an = Math.atan2(p.y - b.y, p.x - b.x); for (let i = 0, n = b.anger ? 8 : 6; i < n; i++) { const d = rnd(-0.45, 0.45), s = rnd(220, 330); ebullet(bk('small'), b.x, b.y + 40, Math.cos(an + d) * bsp(s), Math.sin(an + d) * bsp(s)); } sfx('cannon', { vol: 0.8 }); G.shake = Math.max(G.shake, 4); }
    return a.t > 1.8;
  },
  meteor(b, a) {
    if (every(a, [0.15])) {
      b.pose = true; const n = b.anger ? 5 : 4, xs = [];
      for (let k = 0; k < 40 && xs.length < n; k++) { const p = tgt(b.x, b.y), x = xs.length === 0 ? clamp(p.x, 70, W - 70) : rnd(70, W - 70), y = xs.length === 0 ? p.y : rnd(H * 0.45, H - 120); if (xs.every(q => dist2(q[0], q[1], x, y) > 150 * 150)) xs.push([x, y]); }
      xs.forEach(([x, y], i) => G.hazards.push({ type: 'meteor', x, y, t: -i * 0.25, warn: 1.1 / Math.sqrt(G.diff), life: 5 }));
      sfx('whoosh', { vol: 0.8 });
    }
    if (a.t > 0.8) b.pose = false;
    return a.t > 2.2;
  },
  boomerang(b, a) {
    const k = every(a, [0.3, 0.9]);
    b.pose = a.t < 1.2;
    if (k) { for (const s of [-1, 1]) for (const v of [0.6, 1]) ebullet(bk('spin'), b.x, b.y + 30, s * bsp(220) * v, bsp(320), { ay: -bsp(260), ax: -s * bsp(120) * v, life: 4 }); sfx('whoosh', { vol: 0.6 }); }
    return a.t > 1.8;
  },
  sweep(b, a, dt) {
    b.pose = 1; a.acc = (a.acc || 0) + dt;
    if (a.gap === undefined) a.gap = rnd(0.25, 0.75); // 05.12 баланс: в веере есть «окно», реже пули
    while (a.acc > 0.1) { a.acc -= 0.1; const u = clamp(a.t / 1.8, 0, 1), dir = (a.dir = a.dir || (Math.random() < 0.5 ? 1 : -1)); if (Math.abs(u - a.gap) < 0.11) continue; const an = Math.PI / 2 + dir * (u * 2 - 1) * 1.1; ebullet(bk('med'), b.x, b.y + 40, Math.cos(an) * bsp(260), Math.sin(an) * bsp(260)); }
    if (every(a, [0.05])) sfx('whoosh', { vol: 0.5 });
    return a.t > 1.9;
  },
  laser(b, a) {
    if (every(a, [0.1, b.anger ? 0.7 : 99])) {
      b.pose = true; const x = clamp(tgt(b.x, b.y).x, 60, W - 60);
      G.hazards.push({ type: 'bolt', x, w: 80, t: 0, warn: 1.0 / Math.sqrt(G.diff), life: 1.7, src: 'laser' });
      sfx('thunder_warn', { vol: 0.5 });
    }
    if (a.t > 1.3) b.pose = false;
    return a.t > 2.0;
  }
});
