'use strict';
// Облачные асы — автопилот для проверки (идеальный и «человек») и сторож ошибок.

function makeBot() { return {
  on: false, mode: 'perfect', tx: W / 2, ty: 1000, next: 0, queue: [], last: {},
  rt: [0.2, 0.35], err: 0.07, noise: 28, look: 0.55,
  setup(mode) {
    this.on = true; this.mode = mode;
    if (mode === 'human') { this.rt = [0.2, 0.35]; this.err = 0.07; this.noise = 30; this.look = 0.45; }
    if (mode === 'perfect') { this.rt = [0, 0]; this.err = 0; this.noise = 0; this.look = 0.7; }
    if (mode === 'novice') { this.rt = [0.3, 0.5]; this.err = 0.15; this.noise = 45; this.look = 0.35; }
  },
  update(dt, p) {
    p = p || G.player;
    this.next -= dt;
    if (this.next <= 0) {
      const d = this.decide(p);
      const delay = rnd(this.rt[0], this.rt[1]);
      this.next = Math.max(dt, delay * 0.6);
      this.queue.push({ at: G.t + delay, x: d.x, y: d.y });
    }
    while (this.queue.length && this.queue[0].at <= G.t) { const q = this.queue.shift(); this.tx = q.x; this.ty = q.y; }
    // суперы: слабую — сразу, среднюю — при толпе, сильную — на боссе
    if (p.charge[0] >= 1 && G.enemies.length >= 3 && Math.random() < dt * 2) trySuper(p, 0);
    if (p.charge[1] >= 1 && (G.boss || G.enemies.length >= 5) && Math.random() < dt * 2) trySuper(p, 1);
    if (p.charge[2] >= 1 && (G.boss || G.enemies.length >= 7) && Math.random() < dt * 2) trySuper(p, 2);
  },
  danger(cx, cy, p) {
    // насколько опасно оказаться в (cx,cy) в ближайшие look секунд
    let d = 0;
    const steps = 6, look = this.look;
    for (let s = 1; s <= steps; s++) {
      const t = look * s / steps;
      const k = Math.min(1, t / 0.22);
      const px = lerp(p.x, cx, k), py = lerp(p.y, cy, k);
      for (const b of G.eb) {
        const bx = b.x + b.vx * t + (b.ax || 0) * t * t / 2, by = b.y + b.vy * t + (b.ay || 0) * t * t / 2;
        const rr = b.r + 34;
        const q = dist2(bx, by, px, py);
        if (q < rr * rr) d += 30 / s; else if (q < (rr + 40) * (rr + 40)) d += 2 / s;
      }
      for (const e of G.enemies) {
        if (e.dead) continue;
        const l = this.last[e.__id] || { x: e.x, y: e.y };
        const vx = (e.x - l.x) * 60, vy = (e.y - l.y) * 60;
        const ex = e.x + vx * t, ey = e.y + vy * t, rr = e.def.r + 50;
        if (dist2(ex, ey, px, py) < rr * rr) d += 25 / s;
      }
      for (const h of G.hazards) {
        if (h.type === 'bolt' && !(h.struck && h.t > (h.sweep ? h.life : h.warn + 0.55)) && Math.abs(px - (h.x + (h.vx && h.struck ? h.vx * t : 0))) < h.w / 2 + 34) d += 40 / s;
        if (h.type === 'tornado' && dist2(px, py, h.x, h.y + 95 * t) < 110 * 110) d += 25 / s;
        if (h.type === 'anchor' && dist2(px, py, h.x, h.y) < 120 * 120) d += 25 / s;
        if (h.type === 'meteor' && !h.struck && h.t > -0.3 && dist2(px, py, h.x, h.y) < 110 * 110) d += 40 / s;
      }
      if (G.boss && G.boss.vulnerable) {
        const bo = G.boss, dx = (px - bo.x) / (bo.rx + 40), dy = (py - bo.y) / (bo.ry + 40);
        if (dx * dx + dy * dy < 1) d += 40 / s;
      }
    }
    return d;
  },
  decide(p) {
    for (const e of G.enemies) { if (!e.__id) e.__id = ++BOTIDC.n; }
    const f = G.players.find(q => q !== p && q.alive);
    // цель: под боссом или под ближайшим врагом
    let tx = W / 2;
    if (G.boss && G.boss.vulnerable) { const bo = G.boss; tx = bo.x + (bo.R && bo.R.weak === 'spot' ? bo.R.spot[0] * bo.rx : 0); }
    else {
      let best = null, by = -1e9;
      for (const e of G.enemies) if (!e.dead && e.y > 0 && e.y < p.y - 120 && e.y > by) { by = e.y; best = e; }
      if (best) tx = best.x;
    }
    let pk = null;
    for (const k of G.pickups) if (k.kind !== 'coin' && k.y > 200) { pk = k; break; }
    const ignore = Math.random() < this.err;
    let bestC = null, bs = 1e18;
    for (let dx = -200; dx <= 200; dx += 40) for (let dy = -160; dy <= 160; dy += 40) {
      const cx = clamp(p.x + dx, 50, W - 50), cy = clamp(p.y + dy, H * 0.45, H - 90);
      let s = ignore ? 0 : this.danger(cx, cy, p) * 100;
      s += Math.abs(cx - tx) * 0.9 + Math.abs(cy - H * 0.76) * 0.5;
      if (pk) s += Math.hypot(cx - pk.x, cy - pk.y) * 0.4;
      s += (Math.abs(dx) + Math.abs(dy)) * 0.15;
      if (f && dist2(cx, cy, f.x, f.y) < 130 * 130) s += 200;   // не толкаться с другом
      if (s < bs) { bs = s; bestC = { x: cx, y: cy }; }
    }
    for (const e of G.enemies) this.last[e.__id] = { x: e.x, y: e.y };
    return { x: bestC.x + rnd(-this.noise, this.noise), y: bestC.y + rnd(-this.noise, this.noise) * 0.6 };
  }
}; }
const BOTIDC = { n: 0 };
const BOT = makeBot();          // игрок 1 (автопрогон ?bot=)
const BOT2 = makeBot();         // друг-бот (игрок 2)
BOT2.setup('human');

// Сторож: ловит невозможные состояния во время игры
const QA = {
  on: false, issues: [], fps: [], worst: 0,
  seen: {},
  add(kind, info) { const k = kind + '|' + info; if (this.seen[k]) return; this.seen[k] = 1; if (this.issues.length < 300) this.issues.push({ kind, info, t: G ? +G.t.toFixed(2) : 0, lv: G ? G.li : -1 }); },
  check(dt) {
    const p = G.player;
    if (!isFinite(p.x) || !isFinite(p.y)) this.add('nan', 'player');
    for (const e of G.enemies) {
      if (!isFinite(e.x) || !isFinite(e.y)) this.add('nan', e.type);
      if (!e.falling && e.t > 40) { this.add('stuck', e.type + ' ' + e.beh + ' ' + e.x.toFixed(0) + ',' + e.y.toFixed(0)); e.t = -999; }
    }
    if (G.eb.length > 500) this.add('bullets', G.eb.length);
    if (G.boss && (!isFinite(G.boss.x) || !isFinite(G.boss.y))) this.add('nan', 'boss');
    if (ATLAS.missing.size) { this.add('missing', [...ATLAS.missing].join(',')); ATLAS.missing.clear(); }
    if (G.state === 'play' && G.waveT > 40) this.add('wave_stuck', G.wave);
  }
};
