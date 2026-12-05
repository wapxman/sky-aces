'use strict';
// Облачные асы — у каждого из 300 боссов своя система боя (рецепт B.r из tools/boss_recipes.py):
// размер (крошка/обычный/большой/великан, хитбокс по размеру), движение по фазам, фазы по здоровью со сменой поведения,
// фирменный приём с параметрами, слабое место / окно уязвимости, смешная привычка. Подключается после boss.js.

// ---------- движение ----------
function bossHome(b) {
  const R = b.R, big = R.size === 'giant' ? 1 : 0;
  return { y: big ? 300 : R.size === 'big' ? 270 : 250, low: big ? 380 : H * 0.4 };
}
const BMOVE = {
  hover(b, dt, s) { const hy = bossHome(b).y; return [W / 2 + Math.sin(b.t * 0.6 * s) * 170, hy + Math.sin(b.t * 1.3) * 14]; },
  fly(b, dt, s) { const hy = bossHome(b).y; return [W / 2 + Math.sin(b.t * 0.75 * s) * 230, hy + Math.sin(b.t * 1.5 * s) * 80]; },
  circle(b, dt, s) { const hy = bossHome(b).y + 40; return [W / 2 + Math.cos(b.t * 0.9 * s) * 200, hy + Math.sin(b.t * 0.9 * s) * 90]; },
  low(b, dt, s) { const h = bossHome(b); return [W / 2 + Math.sin(b.t * 0.5 * s) * 150, h.low + Math.sin(b.t * 1.1) * 20]; },
  chase(b, dt, s) { const p = tgt(b.x, b.y); return [clamp(p.x, b.rx * 0.6, W - b.rx * 0.6), bossHome(b).y + Math.sin(b.t) * 12]; },
  zigzag(b, dt, s) { const u = (b.t * 0.45 * s) % 2, tri = u < 1 ? u : 2 - u; return [100 + tri * (W - 200), bossHome(b).y + Math.sin(b.t * 5) * 30]; },
  side(b, dt, s) {
    const m = b.mvs; m.side = m.side || 1; m.st = (m.st || 0) + dt;
    if (m.st > 6.5) { m.st = 0; m.side = -m.side; }
    return [W / 2 + m.side * (W / 2 - Math.max(90, b.rx * 0.7)), 230 + (Math.sin(b.t * 0.8 * s) * 0.5 + 0.5) * (H * 0.3)];
  },
  bounce(b, dt, s) {
    const m = b.mvs; if (m.vx === undefined) { m.vx = 150 * s; m.vy = 95 * s; m.x = b.x; m.y = b.y; }
    m.x += m.vx * dt; m.y += m.vy * dt;
    const lx = Math.max(70, b.rx * 0.8), ty = 170, by = H * 0.46;
    if (m.x < lx || m.x > W - lx) { m.vx = -m.vx; m.x = clamp(m.x, lx, W - lx); sfx('boing', { vol: 0.4, gap: 0.3 }); }
    if (m.y < ty || m.y > by) { m.vy = -m.vy; m.y = clamp(m.y, ty, by); }
    return [m.x, m.y];
  },
  jump(b, dt, s) {
    const m = b.mvs; m.jt = (m.jt || 0) + dt;
    const hy = bossHome(b).y;
    if (m.x0 === undefined) { m.x0 = b.x; m.x1 = b.x; }
    const per = 2.3 / s;
    if (m.jt > per) { m.jt = 0; m.x0 = m.x1; m.x1 = clamp(tgt(b.x, b.y).x + rnd(-160, 160), b.rx * 0.6, W - b.rx * 0.6); m.landed = false; }
    const u = clamp(m.jt / 0.7, 0, 1);
    if (u >= 1 && !m.landed) { m.landed = true; b.sq = 1; G.shake = Math.max(G.shake, b.R.size === 'giant' ? 10 : 5); sfx('bonk', { vol: 0.6, gap: 0.3 }); poof(b.x, b.y + b.ry * 0.8, 120); }
    return [lerp(m.x0, m.x1, u), hy - Math.sin(u * Math.PI) * (b.R.size === 'giant' ? 60 : 140)];
  },
  dive(b, dt, s) {
    const m = b.mvs; m.dt = (m.dt || 0) + dt;
    const hy = bossHome(b).y, per = 5.5 / s;
    if (m.dt > per) m.dt = 0;
    if (m.dt < 3.4) return [W / 2 + Math.sin(b.t * 0.7) * 160, hy];
    if (m.dt < 3.9) { b.x += Math.sin(b.t * 60) * 2; if (!m.aim) { m.aim = tgt(b.x, b.y).x; sfx('dive', { vol: 0.6 }); } return [b.x, hy - 30]; }
    const u = (m.dt - 3.9) / (per - 3.9); m.aimT = u;
    if (u > 0.95) m.aim = null;
    return [lerp(b.x, m.aim || b.x, 0.3), hy + Math.sin(u * Math.PI) * (H * 0.38)];
  },
  teleport(b, dt, s) {
    const m = b.mvs; m.tt = (m.tt || 0) + dt;
    if (m.tx === undefined) { m.tx = b.x; m.ty = b.y; }
    const per = 3.4 / s;
    if (m.tt > per) { m.tt = 0; m.tx = rnd(b.rx * 0.7, W - b.rx * 0.7); m.ty = rnd(200, H * 0.38); }
    // исчезает 0,35 с, появляется в новом месте
    const k = m.tt < 0.35 ? m.tt / 0.35 : 1;
    b.alpha = m.tt < 0.35 ? (m.tt < 0.17 ? 1 - m.tt / 0.17 : (m.tt - 0.17) / 0.18) : 1;
    if (m.tt > 0.17 && !m.jumped) { m.jumped = true; b.x = m.tx; b.y = m.ty; poof(b.x, b.y, 160); sfx('poof', { vol: 0.5 }); }
    if (m.tt > 0.35) m.jumped = false;
    b.hidden = m.tt > 0.05 && m.tt < 0.3;
    return [m.tx, m.ty + Math.sin(b.t * 2) * 10 * k];
  }
};

// ---------- смешные привычки ----------
const QUIRK = {
  snack: { dur: 2.4, mul: 1.6, say: ['Ням-ням, пончик!', 'Перекусим!', 'Ой, печенька!'], start(b) { sfx('pop', { vol: 0.5 }); }, tick(b, q) { if (Math.random() < 0.15) poof(b.x + rnd(-30, 30), b.y + b.ry * 0.3, 40); } },
  sneeze: { dur: 1.8, mul: 1.3, say: ['А-а-а…'], tick(b, q) { if (q.t > 0.9 && !q.done) { q.done = true; popText('АПЧХИ!', b.x, b.y - b.ry - 20, '#fff', 44); G.shake = 12; b.y -= 50; sfx('honk', { rate: 1.6, vol: 0.6 }); for (let i = 0; i < 10; i++) poof(b.x + Math.cos(i) * 120, b.y + Math.sin(i) * 90, 70); } } },
  mom: { dur: 2.6, mul: 1.4, say: ['Мама-а-а!'], tick(b, q) { if (q.t > 1.4 && !q.done) { q.done = true; popText('…мама не пришла', b.x, b.y - b.ry - 10, '#cfe3ff', 30); } } },
  coins: { dur: 1.3, mul: 1.2, say: ['Ой, мои денежки!', 'Копилка рассыпалась!'], start(b) { for (let i = 0; i < 7; i++) dropPickup('coin', b.x + rnd(-80, 80), b.y + rnd(-20, 40)); sfx('coin'); } },
  nap: { dur: 2.8, mul: 1.6, say: ['Хр-р-р…', 'Пять минуточек…'], start(b, q) { q.dz = dizzy(b.x, b.y - b.ry - 30, 90, 2.8); q.dz.follow = b; q.dz.fdy = -b.ry - 30; } },
  mirror: { dur: 2.0, mul: 1.5, say: ['Ах, какой я красавчик!', 'Ну разве не прелесть?'] },
  hiccup: { dur: 0.7, mul: 1.1, say: ['Ик!'], start(b) { b.y -= 30; b.sq = 1; sfx('boing', { vol: 0.6 }); ebullet(bk('small'), b.x, b.y + b.ry * 0.4, 0, bsp(150)); } },
  dance: { dur: 2.3, mul: 1.3, say: ['Ча-ча-ча!', 'Танцуют все!'], tick(b, q) { b.qrot = Math.sin(q.t * 9) * 0.25; } },
  tantrum: { dur: 1.9, mul: 1.3, say: ['Нечестно-о-о!', 'Я так не играю!'], tick(b, q) { if (Math.floor(q.t * 3) !== q.k) { q.k = Math.floor(q.t * 3); G.shake = 9; b.sq = 1; sfx('bonk', { vol: 0.5 }); dropPickup('coin', b.x + rnd(-60, 60), b.y); } } },
  butter: { dur: 1.6, mul: 1.6, say: ['Ой, уронил!', 'Где мои пушки?'], start(b) { b.atk = null; b.pose = null; sfx('clank'); } },
  trip: { dur: 1.7, mul: 1.6, say: ['Ай-ай-ай!', 'Кто поставил тут облако?'], start(b, q) { q.dz = dizzy(b.x, b.y - b.ry - 20, 80, 1.7); q.dz.follow = b; q.dz.fdy = -b.ry - 20; }, tick(b, q) { b.qrot = Math.sin(q.t * 14) * 0.35 * (1 - q.t / 1.7); } },
  selfie: { dur: 1.8, mul: 1.4, say: ['Улыбочку!', 'Селфи с героями!'], tick(b, q) { if (q.t > 1.0 && !q.done) { q.done = true; G.flash = 0.35; sfx('page', { rate: 1.4 }); } } }
};

// ---------- фирменные приёмы (параметры из рецепта: n, sp, a, g) ----------
const SIGF = {
  rings(b, a, dt, P) { const k = every(a, Array.from({ length: P.n + 1 }, (_, i) => 0.3 + i * 0.45)); if (k) { const n = 14 + P.a * 3, gap = 0.6 + P.g; for (let i = 0; i < n; i++) { const an = k * 0.4 + i * Math.PI * 2 / n; if (Math.abs(((an - k * 0.9) % (Math.PI * 2)) - Math.PI) < gap / 2) continue; ebullet(bk('med'), b.x, b.y + 30, Math.cos(an) * bsp(170 * P.sp), Math.sin(an) * bsp(170 * P.sp)); } sfx('pop', { vol: 0.6 }); } return a.t > 0.75 + (P.n + 1) * 0.45; },
  spiral(b, a, dt, P) { a.acc = (a.acc || 0) + dt; const arms = 2 + P.a; while (a.acc > 0.11) { a.acc -= 0.11; a.ang = (a.ang || 0) + 0.22 + P.g * 0.3; for (let i = 0; i < arms; i++) { const an = a.ang + i * Math.PI * 2 / arms; ebullet(bk('small'), b.x, b.y + 20, Math.cos(an) * bsp(190 * P.sp), Math.sin(an) * bsp(190 * P.sp)); } } if (every(a, [0.05])) sfx('whoosh'); return a.t > 2.2 + P.n * 0.3; },
  rain(b, a, dt, P) { a.acc = (a.acc || 0) + dt; const gap = clamp(tgt(b.x, b.y).x, 120, W - 120) + Math.sin(a.t * 2) * 80; while (a.acc > 0.08) { a.acc -= 0.08; let x = rnd(30, W - 30); if (Math.abs(x - (a.gx || gap)) < 95) x = x < gap ? x - 190 : x + 190; if (x > 20 && x < W - 20) ebullet(bk('spin'), x, -20, 0, bsp(250 * P.sp)); } if (!a.gx) a.gx = gap; a.gx = lerp(a.gx, gap, dt); if (every(a, [0.05])) sfx('rain', { vol: 0.7 }); return a.t > 2 + P.n * 0.35; },
  stomp(b, a, dt, P) { const k = every(a, Array.from({ length: P.n + 1 }, (_, i) => 0.4 + i * 0.55)); if (k) { b.sq = 1; G.shake = 8; sfx('bonk'); const gx = rnd(130, W - 130), gw = 110 + P.g * 100; for (let x = 25; x < W; x += 46) if (Math.abs(x - gx) > gw / 2) ebullet(bk('med'), x, b.y + b.ry * 0.5, 0, bsp(200 * P.sp)); } return a.t > 0.9 + (P.n + 1) * 0.55; },
  clones(b, a, dt, P) {
    if (every(a, [0.1])) { b.clones = []; const nn = 2 + (P.n % 2); for (let i = 0; i < nn; i++) b.clones.push({ x: (i + 1) * W / (nn + 1), y: bossHome(b).y + rnd(-30, 60), t: 0 }); sfx('poof'); popText('Найди настоящего!', W / 2, 420, '#fff3d6', 34); }
    for (const c of b.clones || []) { c.t += dt; if (Math.floor(c.t / 0.8) !== c.k) { c.k = Math.floor(c.t / 0.8); const p = tgt(c.x, c.y), an = Math.atan2(p.y - c.y, p.x - c.x); for (let i = -2; i <= 2; i++) ebullet(bk('small'), c.x, c.y + 40, Math.cos(an + i * 0.2) * bsp(200 * P.sp), Math.sin(an + i * 0.2) * bsp(200 * P.sp)); } }
    if (a.t > 2.6 + P.n * 0.2) { for (const c of b.clones || []) poof(c.x, c.y, 160); b.clones = null; return true; } return false;
  },
  vacuum(b, a, dt, P) {
    const dur = 1.4 + P.n * 0.2; b.pose = 1;
    if (a.t < dur) { for (const p of G.players) if (p.alive) { const d = Math.hypot(b.x - p.x, b.y - p.y) || 1, f = 150 * P.sp * dt; p.x += (b.x - p.x) / d * f; p.y += (b.y - p.y) / d * f; p.tx = p.x; p.ty = p.y; } if (Math.random() < 0.5) fx('fx_small', 4, 4, rnd(0, W), rnd(b.y, H), 50, { fps: 12, vx: 0, vy: -300 }); if (every(a, [0.05])) { sfx('wind'); popText('Пылесос!', b.x, b.y - b.ry - 20, '#fff', 34); } return false; }
    if (every(a, [dur + 0.05])) { const p = tgt(b.x, b.y), an = Math.atan2(p.y - b.y, p.x - b.x); for (let i = -(P.a + 1); i <= P.a + 1; i++) ebullet(bk('big'), b.x, b.y + 40, Math.cos(an + i * 0.25) * bsp(230), Math.sin(an + i * 0.25) * bsp(230)); sfx('cannon'); }
    return a.t > dur + 0.6;
  },
  sweep(b, a, dt, P) { if (every(a, [0.1])) { const dir = P.a % 2 ? 1 : -1; G.hazards.push({ type: 'bolt', x: dir > 0 ? 60 : W - 60, vx: dir * (220 + P.g * 200) * P.sp, w: 76, t: 0, warn: 0.9, life: 0.9 + 2.6, sweep: true, src: 'sweep' }); sfx('thunder_warn'); } b.pose = 1; return a.t > 3.4; },
  bouncers(b, a, dt, P) { const k = every(a, Array.from({ length: P.n }, (_, i) => 0.3 + i * 0.35)); if (k) { const s = k % 2 ? 1 : -1; ebullet(bk('big'), b.x, b.y + 40, s * bsp(200 * P.sp), bsp(170 * P.sp), { bounce: 3 + P.a, r: 18, life: 7 }); sfx('boing'); } return a.t > 0.6 + P.n * 0.35; },
  homing(b, a, dt, P) { const k = every(a, Array.from({ length: P.n }, (_, i) => 0.3 + i * 0.4)); if (k) { const an = Math.PI / 2 + (k - P.n / 2) * 0.5; ebullet(bk('bomb'), b.x, b.y + 40, Math.cos(an) * bsp(150), Math.sin(an) * bsp(150), { homing: 2.4, turn: 1.1 + P.g, life: 6 }); sfx('squeak'); } return a.t > 0.7 + P.n * 0.4; },
  flower(b, a, dt, P) { const k = every(a, Array.from({ length: P.n + 1 }, (_, i) => 0.3 + i * 0.4)); if (k) { const pet = 5 + P.a; for (let i = 0; i < pet; i++) for (const d of [-0.08, 0, 0.08]) { const an = k * 0.35 + i * Math.PI * 2 / pet + d; ebullet(bk('med'), b.x, b.y + 30, Math.cos(an) * bsp((150 + Math.abs(d) * 600) * P.sp), Math.sin(an) * bsp((150 + Math.abs(d) * 600) * P.sp)); } sfx('pop'); } return a.t > 0.7 + (P.n + 1) * 0.4; },
  maze(b, a, dt, P) { const k = every(a, Array.from({ length: P.n + 1 }, (_, i) => 0.2 + i * 0.6)); if (k) { const gx = 120 + ((k * 197 + P.a * 61) % (W - 240)); for (let x = 30; x < W; x += 52) if (Math.abs(x - gx) > 80) ebullet(bk('long'), x, -20, 0, bsp(210 * P.sp)); sfx('whoosh'); } return a.t > 0.8 + (P.n + 1) * 0.6; },
  meteor(b, a, dt, P) { if (every(a, [0.15])) { const n = P.n + 2, xs = []; for (let k = 0; k < 40 && xs.length < n; k++) { const p = tgt(b.x, b.y), x = xs.length === 0 ? clamp(p.x, 70, W - 70) : rnd(70, W - 70), y = xs.length === 0 ? p.y : rnd(H * 0.45, H - 120); if (xs.every(q => dist2(q[0], q[1], x, y) > 150 * 150)) xs.push([x, y]); } xs.forEach(([x, y], i) => G.hazards.push({ type: 'meteor', x, y, t: -i * 0.22, warn: 1.1 / Math.sqrt(G.diff), life: 5 })); sfx('whoosh'); } return a.t > 2.4; }
};

// ---------- новые общие приёмы (к 30 прежним) ----------
Object.assign(ATK, {
  stomp(b, a) { const k = every(a, [0.4, 1.0, b.anger ? 1.6 : 99]); b.pose = a.t < 1.8; if (k) { b.sq = 1; G.shake = 7; sfx('bonk'); const gx = clamp(tgt(b.x, b.y).x + rnd(-150, 150), 120, W - 120); for (let x = 25; x < W; x += 50) if (Math.abs(x - gx) > 75) ebullet(bk('med'), x, b.y + b.ry * 0.5, 0, bsp(180)); } return a.t > 2.0; },
  vacuum(b, a, dt) { b.pose = 1; if (a.t < 1.3) { for (const p of G.players) if (p.alive) { const d = Math.hypot(b.x - p.x, b.y - p.y) || 1; p.x += (b.x - p.x) / d * 120 * dt; p.y += (b.y - p.y) / d * 120 * dt; p.tx = p.x; p.ty = p.y; } if (Math.random() < 0.4) fx('fx_small', 4, 4, rnd(0, W), rnd(b.y, H), 46, { fps: 12, vy: -280 }); if (every(a, [0.05])) sfx('wind'); return false; } if (every(a, [1.35])) { for (let i = 0; i < 8; i++) { const an = Math.PI / 2 + (i - 3.5) * 0.22; ebullet(bk('small'), b.x, b.y + 40, Math.cos(an) * bsp(260), Math.sin(an) * bsp(260)); } sfx('pop'); } return a.t > 1.8; },
  cross(b, a) { const k = every(a, [0.3, 0.75, 1.2, b.anger ? 1.65 : 99]); b.pose = a.t < 1.5; if (k) { const off = k % 2 ? Math.PI / 4 : 0; for (let i = 0; i < 4; i++) for (const sp of [150, 210, 270]) { const an = off + i * Math.PI / 2; ebullet(bk('med'), b.x, b.y + 20, Math.cos(an) * bsp(sp), Math.sin(an) * bsp(sp)); } sfx('pop', { vol: 0.6 }); } return a.t > 1.8; },
  pinwheel(b, a, dt) { b.pose = 1; a.acc = (a.acc || 0) + dt; while (a.acc > 0.12) { a.acc -= 0.12; a.ang = (a.ang || 0) + (b.anger ? 0.32 : 0.26); for (let i = 0; i < 4; i++) { const an = a.ang + i * Math.PI / 2; ebullet(bk('long'), b.x, b.y + 20, Math.cos(an) * bsp(200), Math.sin(an) * bsp(200)); } } if (every(a, [0.05])) sfx('whoosh'); return a.t > 2.2; },
  curtain(b, a) { const k = every(a, [0.3, 0.9, b.anger ? 1.5 : 99]); b.pose = a.t < 1.7; if (k) { const gx = clamp(tgt(b.x, b.y).x + rnd(-200, 200), 110, W - 110); for (let x = 20; x < W; x += 56) if (Math.abs(x - gx) > 85) ebullet(bk('small'), x, -10, 0, bsp(230)); sfx('rain', { vol: 0.5 }); } return a.t > 1.9; },
  bigball(b, a) { if (every(a, [0.4])) { b.pose = 1; const p = tgt(b.x, b.y), an = Math.atan2(p.y - b.y, p.x - b.x); ebullet(bk('big'), b.x, b.y + 50, Math.cos(an) * bsp(140), Math.sin(an) * bsp(140), { homing: 3, turn: 1.0, life: 7, size: 90, r: 30 }); sfx('cannon', { rate: 0.7 }); } if (a.t > 1.0) b.pose = null; return a.t > 1.6; },
  trap(b, a) { if (every(a, [0.2])) { b.pose = 1; const p = tgt(b.x, b.y); for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3; G.hazards.push({ type: 'meteor', x: clamp(p.x + Math.cos(an) * 150, 50, W - 50), y: clamp(p.y + Math.sin(an) * 150, 200, H - 60), t: -0.1 * i, warn: 1.2 / Math.sqrt(G.diff), life: 5 }); } sfx('chain'); } if (a.t > 0.8) b.pose = null; return a.t > 2.0; },
  scatter(b, a, dt) { b.pose = 1; a.acc = (a.acc || 0) + dt; while (a.acc > 0.05) { a.acc -= 0.05; const an = Math.PI / 2 + rnd(-1.0, 1.0); ebullet(bk('small'), b.x, b.y + 30, Math.cos(an) * bsp(rnd(170, 300)), Math.sin(an) * bsp(rnd(170, 300))); } if (every(a, [0.05])) sfx('shoot_b', { vol: 0.4 }); return a.t > 1.4; },
  lob(b, a) { const k = every(a, [0.3, 0.8, 1.3]); b.pose = a.t < 1.5; if (k) { const x = clamp(tgt(b.x, b.y).x + rnd(-120, 120), 60, W - 60), T = 1.2; ebullet(bk('bomb'), b.x, b.y + 30, (x - b.x) / T, -260, { ay: 520, burst: T, burstKind: bk('small'), burstN: 10 }); sfx('throw'); } return a.t > 1.8; },
  sine(b, a, dt) { b.pose = 1; a.acc = (a.acc || 0) + dt; while (a.acc > 0.16) { a.acc -= 0.16; for (const s of [-1, 1]) ebullet(bk('med'), b.x + s * 60, b.y + 40, 0, bsp(200), { wave: 110 * s }); } if (every(a, [0.05])) sfx('boing', { vol: 0.4 }); return a.t > 2.0; },
  SIG(b, a, dt) { return SIGF[b.R.sig.t](b, a, dt, b.R.sig); }
});

// ---------- шаг босса с рецептом ----------
function updateGenBoss(b, dt) {
  const R = b.R;
  // фаза по здоровью
  const frac = b.hp / b.maxHp;
  if (b.rph < R.ph.length - 1 && frac < R.ph[b.rph + 1]) {
    b.rph++; b.mvs = {}; b.atk = null; b.pose = null; b.cd = 1.2; b.alpha = 1; b.hidden = false; b.clones = null;
    if (b.rph === R.ph.length - 1) b.anger = true;
    bossVoice(b, 'anger'); sfx('alarm', { vol: 0.6 }); G.shake = 12;
    popText(b.def.name + ': фаза ' + (b.rph + 1) + '!', W / 2, 420, '#ff7a5c', 36);
    dropPickup('battery', b.x, b.y); if (b.rph === 1) dropPickup('heart', b.x - 40, b.y);
    G.events.push('rphase:' + (b.rph + 1));
  }
  // привычка
  b.qrot = 0;
  if (b.qz) {
    const q = b.qz, Q = QUIRK[q.name]; q.t += dt;
    if (Q.tick) Q.tick(b, q);
    if (q.t >= Q.dur) { b.qz = null; b.qT = R.qt * rnd(0.8, 1.2); }
  } else if (!b.atk) {
    b.qT -= dt;
    if (b.qT <= 0) { const Q = QUIRK[R.quirk], q = { name: R.quirk, t: 0 }; b.qz = q; if (Q.start) Q.start(b, q); popText(pick(Q.say), b.x, Math.max(140, b.y - b.ry - 50), '#fff3d6', 32); G.events.push('quirk:' + R.quirk); }
  }
  b.tiredT = Math.max(0, (b.tiredT || 0) - dt); b.openT = Math.max(0, (b.openT || 0) - dt);
  // движение (кроме рывков и привычек на месте)
  const busy = b.atk && (b.atk.name === 'dive' || b.atk.name === 'charge');
  if (!busy) {
    const mv = BMOVE[R.mv[b.rph]] || BMOVE.hover, slow = b.qz || b.tiredT > 0 ? 0.25 : 1;
    const s = R.spd * (b.anger ? 1.2 : 1);
    const [tx, ty] = mv(b, dt * slow, s);
    const k = R.mv[b.rph] === 'bounce' || R.mv[b.rph] === 'teleport' ? 1 : Math.min(1, dt * 3 * slow);
    b.x = lerp(b.x, tx, k); b.y = lerp(b.y, ty, k);
  }
  b.vulnerable = !b.hidden;
  // атаки: фирменный приём по своему таймеру, остальное — набор текущей фазы
  if (b.qz || b.tiredT > 0) return;
  if (!b.atk) {
    b.sigT -= dt;
    b.cd -= dt * (b.anger ? 1.35 : 1) * Math.sqrt(G.fireMul);
    if (b.sigT <= 0 && b.cd <= 0.4) {
      b.atk = { name: 'SIG', t: 0, n: 0 }; b.sigT = rnd(9, 12) / R.spd;
      popText(R.sigName, W / 2, Math.max(150, b.y - b.ry - 40), '#ffd34d', 34); sfx('alarm', { vol: 0.4, rate: 1.3 });
      G.events.push('sig:' + R.sig.t);
    } else if (b.cd <= 0) {
      const list = R.atk[b.rph].filter(a => ATK[a] && a !== b.last);
      const name = pick(list.length ? list : R.atk[b.rph]);
      b.atk = { name, t: 0, n: 0 }; b.last = name;
      G.events.push('atk:' + name);
    }
  } else {
    b.atk.t += dt * (b.anger ? 1.2 : 1);
    const nm = b.atk.name;
    if (ATK[nm](b, b.atk, dt)) {
      b.atk = null; b.pose = null; b.cd = rnd(0.7, 1.3);
      if (R.weak === 'window') { b.openT = 1.8; popText('Открыт!', b.x, b.y - b.ry - 10, '#9f9', 28); }
      if (nm === 'SIG' && R.weak === 'tired') { b.tiredT = 2.6; popText('Устал… уф-ф', b.x, b.y - b.ry - 10, '#9fe3ff', 30); const dz = dizzy(b.x, b.y - b.ry - 20, 90, 2.6); dz.follow = b; dz.fdy = -b.ry - 20; }
    }
  }
}
// множитель урона по боссу: слабое место, окно, усталость, привычка
function bossDmgMul(b, x, y) {
  if (!b.R) return 1;
  let m = 1;
  const W_ = b.R.weak;
  if (W_ === 'window') m = b.openT > 0 ? 1.5 : 0.6;
  else if (W_ === 'tired') m = b.tiredT > 0 ? 2.2 : 0.95;
  else if (W_ === 'spot') {
    const sx = b.x + b.R.spot[0] * b.rx, sy = b.y + b.R.spot[1] * b.ry, rr = Math.max(48, Math.min(b.rx, b.ry) * 0.42);
    m = x !== undefined && dist2(x, y, sx, sy) < rr * rr ? 2.0 : 0.75;
  }
  if (b.qz) m *= QUIRK[b.qz.name].mul;
  return m;
}
function drawGenBossExtras(b, under) {
  if (!b.R || b.state !== 'fight') return;
  if (under) {
    // двойники и подсветка «открыт» — под боссом
    for (const c of b.clones || []) { const [key, fi] = bossSprite(b); spr(key, fi, c.x, c.y, b.size, { alpha: 0.55, rot: Math.sin(c.t * 3) * 0.05 }); }
    if (b.openT > 0 || b.tiredT > 0 || b.qz) spr('fx_engine', 12 + Math.floor(G.t * 8) % 4, b.x, b.y, b.size * 1.25, { alpha: 0.35 });
    return;
  }
  if (b.R.weak === 'spot' && !b.hidden) {
    const sx = b.x + b.R.spot[0] * b.rx, sy = b.y + b.R.spot[1] * b.ry;
    spr('fx_small', Math.floor(G.t * 10) % 4, sx, sy, 64 + Math.sin(G.t * 6) * 8, { alpha: 0.85, rot: G.t * 2 });
  }
}
