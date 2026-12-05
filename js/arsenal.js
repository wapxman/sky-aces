'use strict';
// Облачные асы — арсенал: 50 атак (узор × снаряд × свойства), 150 суперов (эффект × сила), помощь другу.
// Данные — CONTENT (web/js/content/content.js), здесь только движок.

// ---------- доступ к данным ----------
const DEF = { planes: {}, pilots: {}, attacks: {}, supers: {} };
function indexContent() {
  for (const k of ['planes', 'pilots', 'attacks', 'supers']) {
    DEF[k] = {};
    for (const it of CONTENT[k]) DEF[k][it.id] = it;
  }
}
indexContent();
const planeDef = id => DEF.planes[id] || CONTENT.planes[0];
const pilotDef = id => DEF.pilots[id] || CONTENT.pilots[0];
const attackDef = id => DEF.attacks[id] || CONTENT.attacks[0];
const superDef = id => id ? DEF.supers[id] || null : null;
function planeLives(pl) { return TUNE.lives[pl.cls] || pl.lives || 4; }

// что открыто у игрока
function isOwned(kind, it) {
  if (!it) return false;
  if (ALL_OPEN) return true;
  if (!it.price && (it.unlock === null || it.unlock === undefined)) return true;
  return SAVE.owned[kind].includes(it.id);
}
function grant(kind, id) {
  if (!SAVE.owned[kind].includes(id)) { SAVE.owned[kind].push(id); SAVE.newItems.push(kind + ':' + id); }
}
// стартовые суперы: первые открытые каждого уровня
function defaultSupers() {
  return [1, 2, 3].map(t => { const s = CONTENT.supers.find(x => x.tier === t && isOwned('supers', x)); return s ? s.id : null; });
}

// ---------- спрайт снаряда атаки ----------
// свои снаряды — листы atkp1..4 (4×4), пока их нет — временные из shots_player
const FALLBACK_PROJ = {
  homing: ['shots_player', 4, 4], beam: ['shots_player', 8, 4], orbit: ['shots_player', 12, 1], chain: ['shots_player', 8, 4],
  mine: ['pickups', 7, 1], boomerang: ['shots_player', 12, 1], split: ['shots_player', 14, 1], flame: ['fx_engine', 0, 4],
  rain: ['shots_player', 4, 4]
};
function projSpr(A) {
  const sh = 'atkp' + (1 + Math.floor(A.proj / 16));
  if (has(sh)) return [sh, A.proj % 16, 1];
  return FALLBACK_PROJ[A.pattern] || ['shots_player', 0, 4];
}
function attackIcon(A, x, y, size) {
  const sh = 'atki' + (1 + Math.floor(A.proj / 16));
  if (has(sh)) { sprIcon(sh, A.proj % 16, x, y, size); return; }
  const ps = projSpr(A);
  spr(ps[0], ps[1], x, y, size * 0.9, { rot: A.pattern === 'homing' ? 0 : 0 });
}
function superIcon(S, x, y, size) {
  const sh = 'supi' + (1 + Math.floor(S.icon / 16));
  if (has(sh)) { sprIcon(sh, S.icon % 16, x, y, size); return; }
  const fb = { 1: 14, 2: 13, 3: 12 }[S.tier];
  spr('shots_player', fb, x, y, size * 0.85);
}

// ---------- игрок стреляет ----------
const SND_ALIAS = { zap: ['beam', 1.7] };
const PERIOD = {
  fan: 0.12, stream: 0.085, twin: 0.11, spread: 0.1, homing: 0.45, wave: 0.12, boomerang: 0.36, chain: 0.5, mine: 0.62,
  ricochet: 0.16, pierce: 0.22, shotgun: 0.4, spiral: 0.05, burst: 0.075, rain: 0.24, split: 0.32, flame: 0.045, side: 0.13
};
const NINC = { fan: 1.3, stream: 0.4, twin: 0, spread: 1, homing: 0.67, wave: 0.5, boomerang: 0.34, chain: 0, mine: 0.34, ricochet: 0.67, pierce: 0.34, shotgun: 1.5, spiral: 0.34, burst: 0.67, rain: 0.5, split: 0.34, flame: 0.34, side: 0.67, orbit: 0.67 };

function pdmg(p, A) {
  return A.dmg * (1 + 0.18 * (p.power - 1)) * TUNE.playerDmg * (G.coop ? TUNE.coopDmg : 1) * (p.rage > 0 ? 1.15 : 1) * (G.spotBuff ? 1.3 : 1);
}
function pushPB(p, o) {
  const b = Object.assign({ kind: 'shot', own: p, t: 0, vx: 0, vy: -1200, r: 13, size: 38, dmg: 1, pierce: 0 }, o);
  G.pb.push(b);
  return b;
}

function shootAttack(p, dt) {
  if (p.hitT > 0.35) return;
  const A = p.A, pat = A.pattern, ex = A.extra || {};
  const rateK = A.rate * (p.Pl.fire || 1) * (p.rage > 0 ? 3 : 1);
  const n = Math.max(1, Math.round(A.n + (p.power - 1) * (NINC[pat] || 0.5)));
  const dm = pdmg(p, A);
  const ps = projSpr(A), sz = A.size || 38;
  const sp = A.speed || 1200;
  const ang0 = -Math.PI / 2;
  const mk = (a, o) => pushPB(p, Object.assign({ x: p.x, y: p.y - 50, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: dm, spr: ps, size: sz, rot: a + Math.PI / 2 }, o || {}));
  if (pat === 'beam') { beamAttack(p, dt, A, dm); return; }
  if (pat === 'orbit') orbitAttack(p, dt, A, dm, n);
  p.fireT -= dt * rateK;
  if (p.fireT > 0) return;
  p.fireT = (PERIOD[pat] || 0.12);
  let snd = A.sound || 'shoot_a', vol = 0.3;
  switch (pat) {
    case 'fan': case 'side': {
      const spr_ = (A.spread || 12) * Math.PI / 180;
      for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : i / (n - 1) - 0.5; mk(ang0 + k * spr_, { x: p.x + k * 14 }); }
      if (pat === 'side') for (const s of [-1, 1]) mk(ang0 + s * (0.9 + 0.1 * p.power), { dmg: dm * 0.7 });
      break;
    }
    case 'stream': for (let i = 0; i < n; i++) mk(ang0, { x: p.x + (i - (n - 1) / 2) * 16, y: p.y - 50 - Math.abs(i - (n - 1) / 2) * 10 }); break;
    case 'twin': for (const s of [-1, 1]) for (let i = 0; i < Math.max(1, n - 1); i++) mk(ang0 + s * 0.02, { x: p.x + s * (26 + i * 14) }); break;
    case 'spread': for (let i = 0; i < n; i++) mk(ang0 + rnd(-1, 1) * (A.spread || 20) * Math.PI / 360, { vx: 0, speedVar: 1 }); break;
    case 'homing': {
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, w = 1 + Math.floor(i / 2) * 0.6;
        pushPB(p, { kind: 'rocket', x: p.x + s * 34 * w, y: p.y - 6, vx: s * 160 * w, vy: -380, dmg: dm * 2.5, r: 16, size: 50, home: ex.turn || 7, spr: ps });
      }
      snd = 'rocket'; vol = 0.35; break;
    }
    case 'wave': for (let i = 0; i < n; i++) pushPB(p, { x: p.x, y: p.y - 50, bx: p.x + (i - (n - 1) / 2) * 20, vx: 0, vy: -sp, dmg: dm, spr: ps, size: sz, amp: (ex.amp || 60) * (i % 2 ? -1 : 1), freq: ex.freq || 9, rot: 0 }); break;
    case 'boomerang': for (let i = 0; i < n; i++) { const a = ang0 + (i - (n - 1) / 2) * 0.35; pushPB(p, { kind: 'boomer', x: p.x, y: p.y - 40, vx: Math.cos(a) * 900, vy: Math.sin(a) * 1100, dmg: dm * 1.6, spr: ps, size: sz * 1.3, pierce: 99, spin: 14, back: 1700 }); } snd = 'whoosh'; break;
    case 'chain': chainZap(p, dm * 5, (ex.jumps || 3) + p.power - 1); snd = 'zap'; vol = 0.4; break;
    case 'mine': for (let i = 0; i < n; i++) pushPB(p, { kind: 'mine', x: p.x + (i - (n - 1) / 2) * 40, y: p.y - 40, vx: (i - (n - 1) / 2) * 60, vy: -420, dmg: dm * 9, r: 20, size: 46, spr: ps, life: ex.life || 2.6, blast: ex.blast || 110, spin: 3 }); snd = 'pop'; break;
    case 'ricochet': for (let i = 0; i < n; i++) { const a = ang0 + (i - (n - 1) / 2) * 0.5; mk(a, { bounce: (ex.bounces || 2), pierce: 0 }); } break;
    case 'pierce': for (let i = 0; i < n; i++) mk(ang0, { x: p.x + (i - (n - 1) / 2) * 24, pierce: (ex.pierce || 3) + p.power - 1, dmg: dm * 1.8, size: sz * 1.2 }); break;
    case 'shotgun': for (let i = 0; i < n + 4; i++) { const a = ang0 + rnd(-1, 1) * (A.spread || 40) * Math.PI / 360; mk(a, { vx: Math.cos(a) * sp * rnd(0.8, 1.1), vy: Math.sin(a) * sp * rnd(0.8, 1.1), life: (ex.range || 420) / sp, dmg: dm * 1.3 }); } snd = 'cannon'; vol = 0.3; break;
    case 'spiral': { p.spA = (p.spA || 0) + 0.55; for (let i = 0; i < Math.max(1, Math.round(n / 2)); i++) { const a = ang0 + Math.sin(p.spA + i * Math.PI) * 0.7; mk(a); } break; }
    case 'burst': { p.burstN = (p.burstN || 0) + 1; mk(ang0 + rnd(-0.03, 0.03), { dmg: dm * 1.1 }); if (p.burstN >= n + 3) { p.burstN = 0; p.fireT = 0.45; } break; }
    case 'rain': {
      const tg = [];
      for (const e of G.enemies) if (!e.dead && e.y > 0) tg.push(e);
      for (let i = 0; i < n; i++) {
        const e = tg.length ? pick(tg) : null, x = e ? e.x + rnd(-20, 20) : rnd(60, W - 60);
        pushPB(p, { kind: 'rain', x, y: -30 - i * 40, vx: 0, vy: 900, dmg: dm * 1.5, spr: ps, size: sz, rot: Math.PI });
      }
      if (G.boss && G.boss.vulnerable && !tg.length) pushPB(p, { kind: 'rain', x: G.boss.x + rnd(-60, 60), y: -30, vx: 0, vy: 900, dmg: dm * 1.5, spr: ps, size: sz, rot: Math.PI });
      snd = 'whoosh'; vol = 0.2; break;
    }
    case 'split': for (let i = 0; i < Math.max(1, Math.round(n / 2)); i++) mk(ang0 + (i - 0.5) * 0.1 * (n > 1), { splitT: 0.32, parts: (ex.parts || 5), dmg: dm * 1.5, size: sz * 1.3 }); break;
    case 'flame': for (let i = 0; i < n; i++) { const a = ang0 + rnd(-1, 1) * (A.spread || 24) * Math.PI / 360; mk(a, { kind: 'flame', vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp * 0.6, life: 0.4, pierce: 99, dmg: dm * 0.7, grow: 1.6, r: 18 }); } snd = 'whoosh'; vol = 0.12; break;
    default: mk(ang0);
  }
  fx('shots_player', 15, 1, p.x, p.y - 62, 54, { life: 0.05, follow: p, fdy: -62 });
  // у каждой атаки свой звук: базовый × свой тон
  const al = SND_ALIAS[snd]; if (al) snd = al[0];
  sfx(snd, { vol, gap: 0.08, rate: (al ? al[1] : 1) * (A.pitch || (0.82 + (A.proj % 9) * 0.05)), vary: 0.03 });
}

// непрерывный луч (как у Квака): бьёт всех в колонке до первого щита
function beamAttack(p, dt, A, dm) {
  const ex = A.extra || {};
  const w = (ex.width || 36) + p.power * 10 + (p.rage > 0 ? 50 : 0);
  const dps = dm * 14 * (A.rate || 1);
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
      hurtEnemy(e, dps * dt, e.x + rnd(-10, 10), e.y + e.def.r * 0.5, true, p);
    }
  }
  if (G.boss && G.boss.vulnerable && G.boss.y < p.y) {
    const b = G.boss;
    if (Math.abs(b.x - p.x) < w / 2 + b.rx * 0.8 && b.y + b.ry > top) hurtBoss(dps * dt, p.x + rnd(-10, 10), b.y + b.ry * 0.6, true, p);
  }
  for (const h of G.hazards) {
    if (h.hp && Math.abs(h.x - p.x) < w / 2 + h.r && h.y < p.y) { h.hp -= dps * dt; if (h.hp <= 0 && !h.dead) { h.dead = true; poof(h.x, h.y, 80); sfx('pop'); } }
  }
  p.beamFx -= dt;
  if (p.beamFx <= 0) { p.beamFx = 0.2; sfx('beam', { vol: 0.22, gap: 0.18, vary: 0.03, rate: 0.85 + (A.proj % 9) * 0.05 }); }
}
function drawBeamOf(p) {
  if (!p.alive || p.beamTop === null || p.hitT > 0.35 || p.A.pattern !== 'beam') return;
  if (!(G.state === 'play' || G.state === 'boss' || G.state === 'waveGap' || G.state === 'bossIntro' || G.state === 'intro')) return;
  const y0 = p.y - 58, top = p.beamTop, seg = 64;
  const fi = Math.floor(G.t * 18) % 4, wk = p.beamW / 44;
  const ps = projSpr(p.A);
  for (let y = y0; y > top - seg; y -= seg * 0.92) {
    if (ps[2] > 1) spr(ps[0], ps[1] + ((fi + Math.floor(y / seg)) & 3), p.x, y - seg / 2, seg, { sx: wk });
    else spr(ps[0], ps[1], p.x, y - seg / 2, seg, { sx: wk, flip: ((fi + Math.floor(y / seg)) & 1) === 1 });
  }
  if (top > 0) spr('fx_small', Math.floor(G.t * 20) % 4, p.x, top, 60, { rot: G.t * 9 });
}

// снаряды кружат вокруг самолёта
function orbitAttack(p, dt, A, dm, n) {
  p.orbA = (p.orbA || 0) + dt * 4.2;
  const R = (A.extra && A.extra.radius) || 95;
  p.orbs = [];
  for (let i = 0; i < n + 1; i++) {
    const a = p.orbA + i * Math.PI * 2 / (n + 1), x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R * 0.85;
    p.orbs.push([x, y, a]);
    damageArea(x, y, 26, dm * 9 * dt, true, p);
    eatBullets(x, y, 18);
  }
}
function drawOrbs(p) {
  if (!p.orbs || !p.alive || p.A.pattern !== 'orbit') return;
  const ps = projSpr(p.A);
  for (const [x, y, a] of p.orbs) spr(ps[0], ps[1], x, y, 46, { rot: G.t * 8 });
}

// цепная молния: от самолёта к ближайшему врагу и дальше
function chainZap(p, dmg, jumps, from) {
  const o = from || { x: p.x, y: p.y - 50 };
  const pts = [[o.x, o.y]];
  const hit = new Set();
  let cx = o.x, cy = o.y, range = from ? 900 : 560;
  for (let j = 0; j <= jumps; j++) {
    let best = null, bd = range * range;
    for (const e of G.enemies) {
      if (e.dead || hit.has(e) || e.y < -20) continue;
      const d = dist2(cx, cy, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    let bossHit = false;
    if (!best && G.boss && G.boss.vulnerable && !hit.has(G.boss) && dist2(cx, cy, G.boss.x, G.boss.y) < range * range * 1.6) bossHit = true;
    if (!best && !bossHit) break;
    if (bossHit) { hit.add(G.boss); pts.push([G.boss.x + rnd(-30, 30), G.boss.y + G.boss.ry * 0.4]); hurtBoss(dmg, G.boss.x, G.boss.y, false, p); break; }
    hit.add(best); pts.push([best.x, best.y]);
    hurtEnemy(best, dmg * (j === 0 ? 1 : 0.75), best.x, best.y, false, p);
    cx = best.x; cy = best.y; range = 300;
  }
  if (pts.length > 1) G.zaps.push({ pts, t: 0 });
}
function drawZaps() {
  const sh = has('shots_boss2') ? 'shots_boss2' : 'shots_player', f0 = has('shots_boss2') ? 4 : 8;
  for (const z of G.zaps) {
    for (let i = 1; i < z.pts.length; i++) {
      const [x0, y0] = z.pts[i - 1], [x1, y1] = z.pts[i];
      const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
      spr(sh, f0 + (Math.floor(z.t * 30) + i) % 2, (x0 + x1) / 2, (y0 + y1) / 2, L, { rot: a - Math.PI / 2, sx: 0.35, alpha: 1 - z.t / 0.25 });
    }
  }
}

// ---------- полёт снарядов игрока ----------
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
function steer(b, tx, ty, turn, dt, maxSp, acc) {
  const want = Math.atan2(ty - b.y, tx - b.x), cur = Math.atan2(b.vy, b.vx);
  let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  const na = cur + clamp(d, -turn * dt, turn * dt), sp = Math.min(maxSp, Math.hypot(b.vx, b.vy) + acc * dt);
  b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
}
function updatePB(dt) {
  const add = [];
  for (const b of G.pb) {
    b.t += dt;
    if (b.kind === 'rocket') {
      b.vy -= 900 * dt;
      if (b.home && b.t > 0.12) {
        if (!b.target || b.target.dead || (b.target === G.boss && !G.boss.vulnerable)) b.target = nearestEnemy(b.x, b.y);
        if (b.target) steer(b, b.target.x, b.target.y, b.home, dt, 1100, 900);
      }
      if (Math.random() < dt * 25) smoke(b.x, b.y + 20, 22);
    }
    if (b.kind === 'big' && b.met) {
      if (b.y > b.ty) { bigBlast(b); continue; }
    } else if (b.kind === 'big') {
      b.vy -= 300 * dt;
      const t = nearestEnemy(b.x, b.y);
      if (t) b.vx = lerp(b.vx, clamp((t.x - b.x) * 3, -500, 500), dt * 3);
      if (Math.random() < dt * 30) smoke(b.x + rnd(-10, 10), b.y + 60, 40);
    }
    if (b.kind === 'ball') {
      damageArea(b.x, b.y, b.r, b.dps * dt, true, b.own);
      eatBullets(b.x, b.y, b.r);
      if (Math.random() < dt * 20) spark(b.x + rnd(-b.r, b.r), b.y + rnd(-b.r, b.r), 60);
    }
    if (b.kind === 'boomer') {
      b.vy += b.back * dt; b.vx *= (1 - dt * 1.2);
      if (b.vy > 0 && b.own && b.own.alive) steer(b, b.own.x, b.own.y, 4, dt, 1200, 0);
      if (b.vy > 0 && b.own && dist2(b.x, b.y, b.own.x, b.own.y) < 60 * 60) b.dead = true;
      if (b.t > 2.4) b.dead = true;
    }
    if (b.kind === 'mine') {
      b.vx *= (1 - dt * 3); b.vy *= (1 - dt * 3);
      let trig = b.t > b.life;
      for (const e of G.enemies) if (!e.dead && dist2(b.x, b.y, e.x, e.y) < (e.def.r + 50) * (e.def.r + 50)) trig = true;
      if (G.boss && G.boss.vulnerable && dist2(b.x, b.y, G.boss.x, G.boss.y) < (G.boss.rx + 40) * (G.boss.rx + 40)) trig = true;
      if (trig && b.t > 0.25) { b.dead = true; boom(b.x, b.y, b.blast * 1.6, { fps: 20 }); sfx('boom_small', { vol: 0.5, gap: 0.05 }); damageArea(b.x, b.y, b.blast, b.dmg, true, b.own); eatBullets(b.x, b.y, b.blast * 0.6); }
      b.x += b.vx * dt; b.y += b.vy * dt + G.lv.speed * 0.3 * dt;
      continue;
    }
    if (b.amp) { b.y += b.vy * dt; b.x = b.bx + Math.sin(b.t * b.freq) * b.amp * Math.min(1, b.t * 4); b.rot = Math.cos(b.t * b.freq) * b.amp * 0.004; }
    else { b.x += b.vx * dt; b.y += b.vy * dt; }
    if (b.bounce && (b.x < 12 || b.x > W - 12)) { b.vx = -b.vx; b.bounce--; b.x = clamp(b.x, 12, W - 12); b.rot = Math.atan2(b.vy, b.vx) + Math.PI / 2; spark(b.x, b.y, 30); }
    if (b.splitT && b.t > b.splitT) {
      b.dead = true;
      for (let i = 0; i < b.parts; i++) { const a = -Math.PI / 2 + (i - (b.parts - 1) / 2) * 0.32; add.push({ kind: 'shot', own: b.own, t: 0, x: b.x, y: b.y, vx: Math.cos(a) * 1100, vy: Math.sin(a) * 1100, dmg: b.dmg * 0.45, r: 11, size: b.size * 0.7, spr: b.spr, rot: a + Math.PI / 2, pierce: 0 }); }
      poof(b.x, b.y, 50);
      continue;
    }
    if (b.life && b.t > b.life) { b.dead = true; continue; }
    if (b.y < -140 || b.y > H + 100 || b.x < -100 || b.x > W + 100) b.dead = true;
    if (b.dead || b.kind === 'ball') continue;
    pbHits(b);
    if (b.kind === 'big' && !b.met && b.y < 120) bigBlast(b);
  }
  if (add.length) G.pb.push(...add);
  G.pb = G.pb.filter(b => !b.dead);
  for (const z of G.zaps) z.t += dt;
  G.zaps = G.zaps.filter(z => z.t < 0.25);
}
function pbHits(b) {
  const multi = b.pierce > 0;
  for (const e of G.enemies) {
    if (e.dead || e.y < -40) continue;
    if (multi && b.hitSet && b.hitSet.has(e)) continue;
    if (e.hidden) continue;
    const rr = e.def.r + b.r;
    if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
      if (e.def.shield && !e.vuln && b.y > e.y && b.kind !== 'rain' && b.kind !== 'flame') {
        b.dead = true; spark(b.x, b.y - 6, 36); sfx('clank', { vol: 0.35, gap: 0.08 });
        e.sq = 0.4; return;
      }
      if (b.kind === 'big') { bigBlast(b); return; }
      hurtEnemy(e, b.dmg, b.x, b.y, b.kind === 'flame', b.own);
      if (b.kind === 'rocket') { boom(b.x, b.y, 70, { fps: 22 }); sfx('pop', { vol: 0.4, gap: 0.06 }); }
      if (multi) { (b.hitSet || (b.hitSet = new Set())).add(e); b.pierce--; if (b.pierce <= 0 && b.kind !== 'boomer' && b.kind !== 'flame') { b.dead = true; return; } continue; }
      b.dead = true; return;
    }
  }
  if (!b.dead && G.boss && G.boss.vulnerable) {
    const bo = G.boss;
    const dx = (b.x - bo.x) / bo.rx, dy = (b.y - bo.y) / bo.ry;
    if (dx * dx + dy * dy < 1 && !(b.hitSet && b.hitSet.has(bo) && (b.t - (b.bossHitT || 0)) < 0.2)) {
      if (b.kind === 'big') bigBlast(b);
      else {
        hurtBoss(b.dmg, b.x, b.y, b.kind === 'flame', b.own);
        if (b.kind === 'rocket') { boom(b.x, b.y, 70, { fps: 22 }); sfx('pop', { vol: 0.4, gap: 0.06 }); }
        if (b.kind === 'boomer' || b.kind === 'flame') { (b.hitSet || (b.hitSet = new Set())).add(bo); b.bossHitT = b.t; if (b.kind === 'flame') b.dead = true; }
        else b.dead = true;
      }
    }
  }
  for (const h of G.hazards) {
    if (h.hp && !h.dead && dist2(b.x, b.y, h.x, h.y) < (h.r + b.r) * (h.r + b.r)) {
      b.dead = true; h.hp -= b.dmg; spark(b.x, b.y, 30);
      if (h.hp <= 0) { h.dead = true; poof(h.x, h.y, 80); sfx('pop'); addScore(50, h.x, h.y); }
    }
  }
}
function bigBlast(b) {
  b.dead = true;
  const R = b.blast || 200;
  boom(b.x, b.y, R * 1.6, { fps: 14 });
  sfx('boom_big'); sfx('bdysh');
  G.shake = 14;
  damageArea(b.x, b.y, R, b.bdmg || 60, false, b.own);
  eatBullets(b.x, b.y, R * 1.1);
}
function damageArea(x, y, r, dmg, quiet, p) {
  for (const e of G.enemies) if (!e.dead && dist2(x, y, e.x, e.y) < (r + e.def.r) * (r + e.def.r)) hurtEnemy(e, dmg, e.x, e.y, quiet, p);
  if (G.boss && G.boss.vulnerable) {
    const bo = G.boss, dx = (x - bo.x) / (bo.rx + r), dy = (y - bo.y) / (bo.ry + r);
    if (dx * dx + dy * dy < 1) hurtBoss(dmg, x, y, quiet, p);
  }
}
function eatBullets(x, y, r) {
  for (const b of G.eb) if (!b.dead && dist2(b.x, b.y, x, y) < (r + b.r) * (r + b.r)) { b.dead = true; poof(b.x, b.y, 40); }
}
function drawPB() {
  for (const b of G.pb) {
    const s = b.spr || ['shots_player', 0, 4];
    const fi = s[1] + (s[2] > 1 ? Math.floor(b.t * 20) % s[2] : 0);
    if (b.kind === 'rocket') spr(s[0], fi, b.x, b.y, b.size, { rot: Math.atan2(b.vy, b.vx) + Math.PI / 2 });
    else if (b.kind === 'big') spr('shots_player', 13, b.x, b.y, b.size, { rot: Math.atan2(b.vy, b.vx) + Math.PI / 2 + Math.sin(b.t * 20) * 0.08 });
    else if (b.kind === 'ball') spr(b.bspr ? b.bspr[0] : 'shots_player', b.bspr ? b.bspr[1] + Math.floor(b.t * 10) % 4 : 14, b.x, b.y, b.size, { rot: b.t * 6, sx: 1 + Math.sin(b.t * 25) * 0.06 });
    else if (b.kind === 'flame') spr(s[0], fi, b.x, b.y, b.size * (1 + b.t * (b.grow || 1)), { rot: b.t * 5, alpha: 1 - b.t / b.life });
    else if (b.spin) spr(s[0], fi, b.x, b.y, b.size, { rot: b.t * b.spin });
    else spr(s[0], fi, b.x, b.y, b.size, { rot: b.rot || 0 });
  }
  drawZaps();
}

// ---------- суперспособности ----------
// эффект → { start(a), update(a, dt) → true = закончить, draw(a) }; a = { p, S, k (сила), t, dur, st }
function superFxSpr(S) {
  const sh = 'supfx' + (1 + Math.floor((S.fx || 0) / 4));
  if (has(sh)) return [sh, ((S.fx || 0) % 4) * 4, 4];
  return null;
}
function fxDraw(a, x, y, size, o, fb) {
  const s = superFxSpr(a.S);
  if (s) spr(s[0], s[1] + Math.floor(a.t * 12) % s[2], x, y, size, o);
  else if (fb) spr(fb[0], fb[1] + (fb[2] > 1 ? Math.floor(a.t * 12) % fb[2] : 0), x, y, size, o);
}
const SUPER = {
  nova: {
    update(a, dt) {
      a.st.f = (a.st.f || 0) - dt;
      if (a.st.f <= 0) {
        a.st.f = 0.3; const n = Math.round(12 + 6 * a.k), p = a.p; a.st.ph = (a.st.ph || 0) + 0.2;
        for (let i = 0; i < n; i++) { const an = a.st.ph + i * Math.PI * 2 / n; pushPB(p, { x: p.x, y: p.y, vx: Math.cos(an) * 850, vy: Math.sin(an) * 850, dmg: 1.4 * a.k * a.dm, r: 14, size: 40, spr: projSpr(p.A), rot: an + Math.PI / 2 }); }
        sfx('shoot_a', { vol: 0.5 });
      }
    },
    draw(a) { fxDraw(a, a.p.x, a.p.y, 240, { alpha: 0.6, rot: a.t * 2 }, ['fx_engine', 12, 4]); }
  },
  orbit: {
    update(a, dt) {
      const p = a.p; a.st.a = (a.st.a || 0) + dt * 5.5; const n = 4 + Math.round(a.k);
      for (let i = 0; i < n; i++) { const an = a.st.a + i * Math.PI * 2 / n, x = p.x + Math.cos(an) * 125, y = p.y + Math.sin(an) * 125; damageArea(x, y, 48, 24 * a.k * a.dm * dt, true, p); eatBullets(x, y, 44); }
    },
    draw(a) { const p = a.p, n = 4 + Math.round(a.k); for (let i = 0; i < n; i++) { const an = a.st.a + i * Math.PI * 2 / n; fxDraw(a, p.x + Math.cos(an) * 125, p.y + Math.sin(an) * 125, 76, { rot: G.t * 8 }, ['shots_player', 12, 1]); } }
  },
  missiles: {
    update(a, dt) {
      a.st.f = (a.st.f || 0) - dt; a.st.n = a.st.n || 0;
      if (a.st.f <= 0 && a.st.n < 8 * a.k + 6) { a.st.f = 0.07; a.st.n++; const p = a.p, s = a.st.n % 2 ? -1 : 1; pushPB(p, { kind: 'rocket', x: p.x + s * 50, y: p.y, vx: s * 420, vy: -200, dmg: 5 * a.dm, r: 18, size: 54, home: 7, spr: ['shots_player', 4, 4] }); sfx('rocket', { vol: 0.5 }); }
    }
  },
  swarm: {
    update(a, dt) {
      a.st.f = (a.st.f || 0) - dt; a.st.n = a.st.n || 0;
      if (a.st.f <= 0 && a.st.n < 14 * a.k + 8) { a.st.f = 0.05; a.st.n++; const p = a.p, an = rnd(0, Math.PI * 2); pushPB(p, { kind: 'rocket', x: p.x + Math.cos(an) * 40, y: p.y + Math.sin(an) * 40, vx: Math.cos(an) * 500, vy: Math.sin(an) * 500, dmg: 2.2 * a.dm, r: 14, size: 40, home: 9, spr: superFxSpr(a.S) || ['shots_player', 4, 4] }); sfx('buzz', { vol: 0.3, gap: 0.15 }); }
    }
  },
  ball: {
    start(a) { const p = a.p; G.pb.push({ kind: 'ball', own: p, x: p.x, y: p.y - 80, vx: 0, vy: -260, dmg: 0, dps: 85 * a.k * a.dm, r: 90 + 25 * a.k, t: 0, size: 200 + 40 * a.k, bspr: superFxSpr(a.S) }); }
  },
  bigrocket: {
    start(a) { const p = a.p; G.pb.push({ kind: 'big', own: p, x: p.x, y: p.y - 60, vx: 0, vy: -320, dmg: 0, r: 46, t: 0, size: 120, blast: 170 + 40 * a.k, bdmg: 50 * a.k * a.dm }); }
  },
  shield: { start(a) { a.p.shieldT = Math.max(a.p.shieldT, 4 + 3 * a.k); popText('Щит!', a.p.x, a.p.y - 100, '#9fe3ff', 34); } },
  heal: { start(a) { const p = a.p, n = a.k > 2 ? 2 : 1; p.lives = Math.min(p.maxLives + 2, p.lives + n); popText('+' + n + ' жизнь', p.x, p.y - 100, '#ff9aa6', 34); fx('fx_engine', 12, 4, p.x, p.y, 220, { fps: 10 }); } },
  clear: { start(a) { for (const b of G.eb) poof(b.x, b.y, 40); G.eb = []; for (const e of G.enemies) if (!e.dead) hurtEnemy(e, 6 * a.k * a.dm, e.x, e.y, true, a.p); G.flash = 0.3; sfx('poof'); } },
  bomb: {
    start(a) {
      G.flash = 0.6; G.shake = 18; sfx('boom_big'); sfx('bdysh');
      for (const b of G.eb) poof(b.x, b.y, 40); G.eb = [];
      for (const e of G.enemies) if (!e.dead) { hurtEnemy(e, 30 * a.k * a.dm, e.x, e.y, true, a.p); boom(e.x, e.y, 140); }
      if (G.boss && G.boss.vulnerable) hurtBoss(70 * a.k * a.dm, G.boss.x, G.boss.y, false, a.p);
    }
  },
  slowmo: { update(a) { G.slowE = 0.4; }, end() { G.slowE = 1; } },
  timestop: { update(a) { G.slowE = 0.02; }, end() { G.slowE = 1; }, draw(a) { ctx.fillStyle = 'rgba(160,190,255,0.12)'; ctx.fillRect(0, 0, W, H); } },
  freeze: { update(a) { G.freeze = 0.15; }, draw(a) { for (const e of G.enemies) if (!e.dead) fxDraw(a, e.x, e.y, e.def.size * 1.2, { alpha: 0.55 }, ['fx_shield', 0, 4]); } },
  laser: {
    update(a, dt) {
      const p = a.p, w = 120 + 40 * a.k, dps = 60 * a.k * a.dm;
      for (const e of G.enemies) if (!e.dead && e.y < p.y && Math.abs(e.x - p.x) < w / 2 + e.def.r) hurtEnemy(e, dps * dt, e.x, e.y, true, p);
      if (G.boss && G.boss.vulnerable && Math.abs(G.boss.x - p.x) < w / 2 + G.boss.rx) hurtBoss(dps * dt, p.x, G.boss.y + G.boss.ry * 0.5, true, p);
      for (const b of G.eb) if (b.y < p.y && Math.abs(b.x - p.x) < w / 2) b.dead = true;
      if (Math.random() < dt * 6) sfx('beam', { vol: 0.4, gap: 0.15 });
    },
    draw(a) {
      const p = a.p, w = 120 + 40 * a.k, seg = 120;
      const s = superFxSpr(a.S);
      for (let y = p.y - 60; y > -seg; y -= seg * 0.9) {
        if (s) spr(s[0], s[1] + (Math.floor(G.t * 16) + Math.floor(y / seg)) % 4, p.x, y - seg / 2, seg, { sx: w / 70 });
        else spr('shots_player', 8 + ((Math.floor(G.t * 18) + Math.floor(y / seg)) & 3), p.x, y - seg / 2, seg, { sx: w / 44 });
      }
    }
  },
  sunbeam: {
    start(a) {
      const p = a.p; let t = G.boss && G.boss.vulnerable ? G.boss : null;
      if (!t) { let hp = -1; for (const e of G.enemies) if (!e.dead && e.hp > hp && e.y > 0) { hp = e.hp; t = e; } }
      a.st.t = t; if (!t) return;
      if (t === G.boss) hurtBoss(120 * a.k * a.dm, t.x, t.y, false, p); else hurtEnemy(t, 200 * a.k, t.x, t.y, false, p);
      G.flash = 0.4; sfx('sun', { vary: 0 }); boom(t.x, t.y, 300);
    },
    draw(a) { const t = a.st.t; if (!t || a.t > 0.8) return; for (let y = t.y; y > -100; y -= 110) spr('shots_player', 8 + (Math.floor(G.t * 20) + Math.floor(y / 110)) % 4, t.x, y, 120, { sx: 2.6, alpha: 1 - a.t / 0.8 }); }
  },
  meteor: {
    update(a, dt) {
      a.st.f = (a.st.f || 0) - dt;
      if (a.st.f <= 0) {
        a.st.f = 0.22 / a.k;
        const tg = G.enemies.filter(e => !e.dead && e.y > 0);
        const e = tg.length ? pick(tg) : null;
        const x = e ? e.x : (G.boss ? G.boss.x + rnd(-80, 80) : rnd(60, W - 60)), ty = e ? e.y : (G.boss ? G.boss.y : H * 0.35);
        G.pb.push({ kind: 'big', own: a.p, x, y: -60, vx: 0, vy: 900, dmg: 0, r: 30, t: 0, size: 90, blast: 90, bdmg: 14 * a.k * a.dm, met: true, ty });
      }
    }
  },
  lightning: {
    update(a, dt) {
      a.st.f = (a.st.f || 0) - dt;
      if (a.st.f <= 0) { a.st.f = 0.2; const p = a.p; chainZap(p, 8 * a.k * a.dm, 2 + Math.round(a.k), { x: rnd(80, W - 80), y: -20 }); sfx('beam', { vol: 0.5, gap: 0.1, rate: 1.8 }); G.lightning = 0.15; }
    }
  },
  drones: {
    update(a, dt) {
      const p = a.p; a.st.f = (a.st.f || 0) - dt;
      if (a.st.f <= 0) { a.st.f = 0.12; for (const s of [-1, 1]) pushPB(p, { x: p.x + s * 110, y: p.y - 10, vx: 0, vy: -1200, dmg: 1.2 * a.k * a.dm, r: 12, size: 34, spr: projSpr(p.A) }); }
    },
    draw(a) { const p = a.p; for (const s of [-1, 1]) spr(p.Pl.fly, Math.floor(G.t * 14) % 4, p.x + s * 110, p.y + 20, 80, { alpha: 0.9 }); }
  },
  clone: {
    update(a, dt) {
      const p = a.p; a.st.f = (a.st.f || 0) - dt;
      if (a.st.f <= 0) { a.st.f = 0.11; const x = W - p.x; for (const d of [-0.1, 0, 0.1]) pushPB(p, { x, y: p.y - 50, vx: Math.sin(d) * 1200, vy: -Math.cos(d) * 1200, dmg: 1.3 * a.k * a.dm, r: 12, size: 36, spr: projSpr(p.A), rot: d }); }
    },
    draw(a) { const p = a.p; spr(p.Pl.fly, Math.floor(G.t * 14) % 4, W - p.x, p.y, PLAYER_SIZE, { alpha: 0.55 }); }
  },
  magnet: { start(a) { for (let i = 0; i < 6 + 4 * a.k; i++) dropPickup('coin', rnd(60, W - 60), rnd(0, H * 0.5)); }, update(a) { G.magnet = a.p; }, end() { G.magnet = null; } },
  rage: { update(a) { a.p.rage = 0.2; }, draw(a) { fxDraw(a, a.p.x, a.p.y, 220, { alpha: 0.5, rot: G.t * 3 }, ['fx_engine', 12, 4]); } },
  ghost: { update(a) { a.p.inv = Math.max(a.p.inv, 0.2); a.p.ghost = 0.2; }, draw(a) { fxDraw(a, a.p.x, a.p.y, 200, { alpha: 0.45 }, ['fx_shield', 0, 4]); } },
  wall: {
    update(a) { const p = a.p, y = p.y - 150; for (const b of G.eb) if (Math.abs(b.y - y) < 30 && Math.abs(b.x - p.x) < 220) { b.dead = true; poof(b.x, b.y, 30); } },
    draw(a) { const p = a.p; for (let i = -2; i <= 2; i++) fxDraw(a, p.x + i * 88, p.y - 150, 90, { alpha: 0.85 }, ['fx_shield', Math.floor(G.t * 8) % 4, 1]); }
  },
  mines: { start(a) { const n = 6 + 3 * Math.round(a.k); for (let i = 0; i < n; i++) pushPB(a.p, { kind: 'mine', x: rnd(60, W - 60), y: rnd(H * 0.15, H * 0.6), vx: 0, vy: 0, dmg: 14 * a.k * a.dm, r: 22, size: 52, spr: superFxSpr(a.S) || ['pickups', 7, 1], life: 6, blast: 120, spin: 2 }); sfx('chain'); } },
  vortex: {
    update(a, dt) {
      const x = W / 2, y = H * 0.3; a.st.x = x; a.st.y = y;
      for (const e of G.enemies) if (!e.dead && !e.def.big) { e.x = lerp(e.x, x, dt * 1.2); e.y = lerp(e.y, y, dt * 1.2); }
      for (const b of G.eb) { b.vx += (x - b.x) * dt * 4; b.vy += (y - b.y) * dt * 4; if (dist2(b.x, b.y, x, y) < 60 * 60) b.dead = true; }
      damageArea(x, y, 120, 20 * a.k * a.dm * dt, true, a.p);
    },
    draw(a) { fxDraw(a, a.st.x || W / 2, a.st.y || H * 0.3, 300, { rot: -a.t * 6, alpha: 0.85 }, ['fx_engine', 12, 4]); }
  },
  tornado: {
    start(a) { a.st.x = a.p.x; a.st.y = a.p.y - 80; },
    update(a, dt) { a.st.y -= 160 * dt; a.st.x += Math.sin(a.t * 3) * 220 * dt; damageArea(a.st.x, a.st.y, 90, 40 * a.k * a.dm * dt, true, a.p); eatBullets(a.st.x, a.st.y, 90); if (a.st.y < -150) a.st.y = a.p.y; },
    draw(a) { fxDraw(a, a.st.x, a.st.y, 220, { sx: Math.sin(a.t * 18) > 0 ? 1 : -1 }, ['shots_boss', 5, 1]); }
  },
  firewall: {
    start(a) { a.st.y = H; },
    update(a, dt) { a.st.y -= 380 * dt; for (const e of G.enemies) if (!e.dead && Math.abs(e.y - a.st.y) < 60) hurtEnemy(e, 80 * a.k * a.dm * dt, e.x, e.y, true, a.p); for (const b of G.eb) if (Math.abs(b.y - a.st.y) < 50) b.dead = true; if (G.boss && G.boss.vulnerable && Math.abs(G.boss.y - a.st.y) < G.boss.ry) hurtBoss(50 * a.k * a.dm * dt, G.boss.x, a.st.y, true, a.p); if (a.st.y < -80) a.st.y = H; },
    draw(a) { for (let x = 40; x < W; x += 80) fxDraw(a, x, a.st.y + Math.sin(x + a.t * 10) * 8, 110, {}, ['fx_engine', 0, 4]); }
  },
  quake: {
    update(a, dt) { a.st.r = (a.st.r || 0) + 700 * dt; if (a.st.r > 900) a.st.r = 0; const p = a.p; for (const e of G.enemies) if (!e.dead && Math.abs(Math.sqrt(dist2(e.x, e.y, p.x, p.y)) - a.st.r) < 40) hurtEnemy(e, 50 * a.k * a.dm * dt, e.x, e.y, true, p); for (const b of G.eb) if (Math.abs(Math.sqrt(dist2(b.x, b.y, p.x, p.y)) - a.st.r) < 30) b.dead = true; },
    draw(a) { const p = a.p, r = a.st.r || 0; for (let i = 0; i < 16; i++) { const an = i * Math.PI / 8; fxDraw(a, p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, 70, { rot: an, alpha: 0.8 }, ['fx_small', 4, 4]); } }
  },
  boomerangs: {
    update(a, dt) { a.st.f = (a.st.f || 0) - dt; if (a.st.f <= 0) { a.st.f = 0.5; const p = a.p; for (let i = 0; i < 3 + Math.round(a.k); i++) { const an = -Math.PI / 2 + (i - 2) * 0.4; pushPB(p, { kind: 'boomer', x: p.x, y: p.y - 40, vx: Math.cos(an) * 900, vy: Math.sin(an) * 1100, dmg: 3 * a.k * a.dm, r: 22, size: 60, pierce: 99, spin: 14, back: 1700, spr: superFxSpr(a.S) || ['shots_player', 12, 1] }); } sfx('whoosh'); } }
  },
  spiral: {
    update(a, dt) { a.st.f = (a.st.f || 0) - dt; if (a.st.f <= 0) { a.st.f = 0.04; a.st.a = (a.st.a || 0) + 0.45; const p = a.p; for (const o of [0, Math.PI]) { const an = a.st.a + o; pushPB(p, { x: p.x, y: p.y, vx: Math.cos(an) * 800, vy: Math.sin(an) * 800, dmg: 1.2 * a.k * a.dm, r: 13, size: 38, spr: projSpr(p.A), rot: an + Math.PI / 2 }); } } }
  }
};
// эффект по имени; неизвестный — «кольцо»
function startSuper(p, S) {
  const eff = SUPER[S.effect] ? S.effect : 'nova';
  const k = S.k || [0, 1, 1.8, 3.2][S.tier];   // сила растёт с туром выдачи (gen_content.py rate_supers)
  const a = { p, S, k, t: 0, dur: S.dur || [0, 2, 3.5, 5][S.tier], st: {}, eff, dm: TUNE.playerDmg * (G.coop ? TUNE.coopDmg : 1) };
  G.sups.push(a);
  if (SUPER[eff].start) SUPER[eff].start(a);
  return a;
}
function trySuper(p, slot) {
  p = p || G.player;
  if (slot === undefined) { for (let s = 2; s >= 0; s--) if (p.supers[s] && p.charge[s] >= 1) { slot = s; break; } if (slot === undefined) return false; }
  const S = p.supers[slot];
  if (!S || !p.alive || p.charge[slot] < 1 || !(G.state === 'play' || G.state === 'boss' || G.state === 'waveGap')) return false;
  p.charge[slot] = 0; p.poseT = 0.6; p.inv = Math.max(p.inv, 0.5 + 0.3 * S.tier);
  G.superUsed++; G.events.push('super:' + S.id + ':' + S.effect);
  sfx('super', { vary: 0, rate: [1, 1.25, 1.1, 0.9][S.tier] }); sfx('voice_super', { vary: 0.02, who: p.pilotId });
  G.flash = 0.15 + 0.1 * S.tier; G.shake = Math.max(G.shake, 3 + 3 * S.tier);
  popText(S.name, p.x, p.y - 130, ['#fff', '#9fe3ff', '#ffd34d', '#ff7ab8'][S.tier], 30 + S.tier * 4);
  startSuper(p, S);
  return true;
}
function updateSupers(dt) {
  G.slowE = 1; G.freeze = 0;
  for (const p of G.players) { p.rage = Math.max(0, (p.rage || 0) - dt); p.ghost = Math.max(0, (p.ghost || 0) - dt); }
  for (const a of G.sups) {
    a.t += dt;
    const fx_ = SUPER[a.eff];
    if (fx_.update && a.p.alive) fx_.update(a, dt);
    if (a.t >= a.dur || !a.p.alive) { a.done = true; if (fx_.end) fx_.end(a); }
  }
  G.sups = G.sups.filter(a => !a.done);
  if (G.sups.some(a => a.eff === 'slowmo' || a.eff === 'timestop')) { for (const a of G.sups) if (a.eff === 'slowmo' || a.eff === 'timestop') SUPER[a.eff].update(a, dt); }
}
function drawSupers() {
  // одинаковые заливки экрана (остановка времени) рисуем один раз, а не по разу на каждый супер
  let ts = false;
  for (const a of G.sups) { if (a.eff === 'timestop') { if (ts) continue; ts = true; } if (SUPER[a.eff].draw) SUPER[a.eff].draw(a); }
}
function chargeSupers(p, dmg) {
  if (!p) return;
  // быстрее копится: у сильных суперов (S.chg) и у лучших самолётов (Pl.chg)
  const pk = (p.Pl && p.Pl.chg) || 1;
  for (let s = 0; s < 3; s++) { const S = p.supers[s]; if (S) p.charge[s] = Math.min(1, p.charge[s] + dmg * TUNE.charge[s] * (S.chg || 1) * pk); }
}

// ---------- помощь другу ----------
const HELP = {
  shield(p, f) { f.shieldT = Math.max(f.shieldT, 8); popText('Щит другу!', f.x, f.y - 100, '#9fe3ff', 32); },
  heal(p, f) { f.lives = Math.min(f.maxLives + 2, f.lives + 1); popText('+1 жизнь другу', f.x, f.y - 100, '#ff9aa6', 32); },
  charge(p, f) { for (let s = 0; s < 3; s++) f.charge[s] = Math.min(1, f.charge[s] + 0.5); popText('Заряд другу!', f.x, f.y - 100, '#fff27a', 32); },
  barrage(p, f) { for (let i = 0; i < 12; i++) { const an = i * Math.PI / 6; pushPB(p, { kind: 'rocket', x: f.x, y: f.y, vx: Math.cos(an) * 400, vy: Math.sin(an) * 400, dmg: 5, r: 16, size: 50, home: 8, spr: ['shots_player', 4, 4] }); } sfx('rocket'); },
  clear(p, f) { for (const b of G.eb) if (dist2(b.x, b.y, f.x, f.y) < 320 * 320) { b.dead = true; poof(b.x, b.y, 40); } fx('fx_small', 4, 4, f.x, f.y, 300, { fps: 12 }); },
  magnet(p, f) { for (const k of G.pickups) { k.x = lerp(k.x, f.x, 0.8); k.y = lerp(k.y, f.y, 0.8); } for (let i = 0; i < 6; i++) dropPickup('coin', f.x + rnd(-80, 80), f.y - 200); dropPickup(pick(['power', 'shield', 'battery']), f.x, f.y - 220); },
  slow(p, f) { f.slowAura = 6; popText('Пули медленнее!', f.x, f.y - 100, '#c8f', 30); },
  power(p, f) { if (f.power < 4) f.power++; popText('Пушки другу +1!', f.x, f.y - 100, '#ffd34d', 32); },
  ghost(p, f) { f.inv = Math.max(f.inv, 3); f.ghost = 3; popText('Призрак!', f.x, f.y - 100, '#cfe', 32); },
  revive(p, f) { if (f.lives < f.maxLives) f.lives++; f.inv = Math.max(f.inv, 2); popText('Держись, друг!', f.x, f.y - 100, '#9f9', 32); }
};
function friendOf(p) { return G.players.find(q => q !== p) || null; }
function tryHelp(p) {
  const f = friendOf(p);
  if (!f || p.helpCd > 0 || !p.alive || !(G.state === 'play' || G.state === 'boss' || G.state === 'waveGap')) return false;
  const P = pilotDef(p.pilotId), type = (P.help && P.help.type) || 'shield';
  if (!f.alive) {
    if (type !== 'revive' && !QS.get('anyrevive')) { popText('Друга поднимет только спасатель', p.x, p.y - 90, '#fff', 24); return false; }
    reviveFriend(f);
  } else (HELP[type] || HELP.shield)(p, f);
  p.helpCd = TUNE.helpCd;
  G.events.push('help:' + type);
  sfx('powerup'); sfx('voice_help', { vary: 0.02, who: p.pilotId });
  fx('fx_engine', 12, 4, f.x, f.y, 200, { fps: 12 });
  return true;
}
function reviveFriend(f) {
  f.alive = true; f.lives = 1; f.inv = 3; f.hitT = 0; f.x = W / 2; f.y = H - 200; f.tx = f.x; f.ty = f.y; f.vx = f.vy = 0; f.deadT = 0;
  popText('Друг снова в строю!', W / 2, H * 0.5, '#9f9', 36);
  if (G.state === 'dead') { G.state = G.boss ? 'boss' : 'play'; }
}
