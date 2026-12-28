// 遊戲規則本體：不碰畫面也不碰瀏覽器，所以能在 Node 裡直接跑測試。
import { STAGES } from '../data/waves.js';
import { ENEMY, WEAPON, PARTS_NEEDED, FIRE_EVERY, SHOT_SPEED, PLAYER, BURST, MODES } from '../data/tuning.js';
import { BRAINS } from './brains.js';

export const W = 288, H = 432, DT = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class World {
  constructor({ stage = 0, mode = 'normal', seed = 1, carry = null, bossOnly = false } = {}) {
    this.stageIndex = stage; this.stage = STAGES[stage]; this.mode = MODES[mode];
    this.rs = seed >>> 0 || 1;
    this.t = 0; this.state = 'play'; this.wave = 0; this.queue = [];
    this.enemies = []; this.shots = []; this.bullets = []; this.items = []; this.beams = []; this.events = [];
    this.burst = null; this.boss = null; this.bossWarn = 0; this.groups = new Map(); this.gid = 0; this.uid = 0;
    this.p = { x: W / 2, y: H - 70, vx: 0, hull: this.mode.hull, inv: 2, fire: 0, lv: 1, parts: 0, energy: 0, ...(carry || {}) };
    this.score = carry?.score || 0; this.kills = 0; this.grazes = 0; this.hits = 0; this.chain = 0;
    delete this.p.score;
    if (bossOnly) this.t = this.stage.len;
  }
  rnd(a = 1, b) { this.rs = (Math.imul(this.rs, 1664525) + 1013904223) >>> 0; const r = this.rs / 4294967296; return b === undefined ? r * a : a + r * (b - a); }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get mult() { return Math.min(4, 1 + Math.floor(this.chain / 15) * 0.5); }
  get progress() { return clamp(this.t / this.stage.len, 0, 1); }
  get depth() { const s = this.stage; return Math.round(s.from + (s.to - s.from) * this.progress); }

  // ---------- 生成 ----------
  spawn(type, x, y, extra = {}) {
    const d = ENEMY[type];
    const e = { id: ++this.uid, type, x, y, vx: 0, vy: 0, hp: d.hp, max: d.hp, r: d.r, t: 0, wait: 0, flash: 0, frame: 0, g: 0, k: 0, ...d, hitbox: d.hit || [[0, 0, d.r]], ...extra };
    e.hp = e.max = d.hp;
    e.brain = BRAINS[type](this, e);
    this.enemies.push(e); return e;
  }
  shoot(x, y, ang, spd, kind = 'orb') {
    spd *= this.mode.bullet;
    this.bullets.push({ id: ++this.uid, x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, kind, r: kind === 'big' ? 5.5 : 3.2, grazed: false });
  }
  ring(x, y, n, spd, off = 0, kind) { for (let i = 0; i < n; i++) this.shoot(x, y, off + i / n * Math.PI * 2, spd, kind); }
  fan(x, y, n, spread, spd, kind, ang = this.aim(x, y)) { for (let i = 0; i < n; i++) this.shoot(x, y, ang + (n > 1 ? (i / (n - 1) - .5) * spread : 0), spd, kind); }
  aim(x, y) { return Math.atan2(this.p.y - y, this.p.x - x); }
  // 光束 / 電流 / 觸手：先亮預警線，再造成傷害
  beam(b) { this.beams.push({ id: ++this.uid, t: 0, tell: .9, life: .5, w: 14, x: 0, y: 0, ang: 0, len: 600, kind: 'zap', ...b }); this.emit('tell'); }
  drop(kind, x, y) { this.items.push({ id: ++this.uid, kind, x: clamp(x, 24, W - 24), y, vy: -40, t: 0 }); }

  // ---------- 每一格 ----------
  step(input) {
    if (this.state !== 'play') { this.moveLeftovers(); return; }
    this.t += DT;
    this.updatePlayer(input); this.updateWaves(); this.updateEnemies(); this.updateShots(); this.updateBurst();
    this.updateBullets(); this.updateBeams(); this.updateItems();
  }
  moveLeftovers() { for (const b of this.bullets) { b.x += b.vx * DT; b.y += b.vy * DT; } }

  updatePlayer(i) {
    const p = this.p, sp = i.slow ? PLAYER.slow : PLAYER.speed; const ox = p.x;
    if (i.drag) { const dx = i.drag.x, dy = i.drag.y; p.x += clamp(dx, -7, 7); p.y += clamp(dy, -7, 7); }
    else { const l = Math.hypot(i.x || 0, i.y || 0) || 1; const k = Math.min(1, l) / l; p.x += (i.x || 0) * k * sp * DT; p.y += (i.y || 0) * k * sp * DT; }
    p.x = clamp(p.x, 14, W - 14); p.y = clamp(p.y, 30, H - 22); p.vx = (p.x - ox) / DT;
    p.inv = Math.max(0, p.inv - DT); p.fire -= DT;
    if (p.fire <= 0) {
      p.fire = FIRE_EVERY;
      for (const [dx, vx, dmg] of WEAPON[p.lv - 1]) this.shots.push({ id: ++this.uid, x: p.x + dx, y: p.y - 16, vx, vy: -SHOT_SPEED, dmg, big: dmg > 1.6 });
      this.emit('shot');
    }
    if (i.burst && p.energy >= 100 && !this.burst) {
      p.energy = 0; p.inv = Math.max(p.inv, 1.3); this.burst = { x: p.x, y: p.y, t: 0, hit: new Set() }; this.emit('burst', { x: p.x, y: p.y });
    }
  }
  charge(n) { const p = this.p; if (this.burst) return; const was = p.energy; p.energy = Math.min(100, p.energy + n); if (was < 100 && p.energy >= 100) this.emit('ready'); }

  updateWaves() {
    const w = this.stage.waves;
    while (this.wave < w.length && this.t >= w[this.wave][0] && this.t < this.stage.len + 1 && !this.boss) {
      const [, type, n, x, gap, dt, loot] = w[this.wave++]; const g = ++this.gid;
      this.groups.set(g, { left: n, killed: 0, n, loot });
      for (let k = 0; k < n; k++) this.queue.push({ at: this.t + k * dt, type, x: x * W + k * gap * W, g, k, side: k % 2 });
    }
    if (this.queue.length) this.queue = this.queue.filter(q => { if (q.at > this.t) return true; this.spawn(q.type, clamp(q.x, 14, W - 14), -26, { g: q.g, k: q.k, side: q.side }); return false; });
    if (this.t >= this.stage.len && !this.boss && !this.bossDone && !this.queue.length && !this.enemies.some(e => !e.ghost)) {
      if (!this.bossWarn) { this.bossWarn = this.t; this.emit('warning'); }
      if (this.t - this.bossWarn > 2.6) { this.boss = this.spawn(this.stage.boss, W / 2, -90, { phase: 0, armored: true }); this.emit('boss'); }
    }
  }

  updateEnemies() {
    const p = this.p;
    for (const e of this.enemies) {
      e.t += DT; e.flash = Math.max(0, e.flash - DT);
      e.wait -= DT;
      while (e.brain && e.wait <= 0) { const r = e.brain.next(); if (r.done) { e.brain = null; break; } e.wait += Math.max(DT / 2, r.value ?? DT); }
      if (e.move) e.move(DT);
      e.x += e.vx * DT; e.y += e.vy * DT;
      if (!e.ghost && p.inv <= 0) for (const [hx, hy, r] of e.hitbox) if (Math.hypot(e.x + hx - p.x, e.y + hy - p.y) < r * .8 + PLAYER.hitR) { this.hurt(); break; }
      if (!e.boss && (e.y > H + 40 || e.x < -70 || e.x > W + 70 || (e.y < -60 && e.t > 2))) { e.gone = true; }
    }
    for (const e of this.enemies) if (e.gone && !e.dead) this.leaveGroup(e, false);
    this.enemies = this.enemies.filter(e => !e.gone && !e.dead);
  }
  leaveGroup(e, killed) {
    const g = this.groups.get(e.g); if (!g) return; g.left--; if (killed) g.killed++;
    if (killed && g.killed === g.n && g.loot) { this.drop(g.loot, e.x, e.y); if (g.n > 1) { this.score += 300; this.emit('text', { x: e.x, y: e.y - 14, s: '全滅 +300' }); } }
    // 逃掉幾隻也不至於斷糧：至少擊落一半時，補給仍有機會掉落
    else if (g.left === 0 && g.loot && g.killed >= g.n / 2 && this.rnd() < .5) this.drop(g.loot, clamp(e.x, 40, W - 40), clamp(e.y, 20, H * .5));
  }
  damage(e, n) {
    if (e.ghost || e.dead) return;
    if (e.armored) { e.flash = .03; return; }
    e.hp -= n; e.flash = .06;
    if (e.hp <= 0) this.kill(e);
  }
  kill(e) {
    e.dead = true; this.kills++; this.chain++; this.score += Math.round(e.score * this.mult); this.charge(e.charge);
    this.emit(e.boss ? 'bossdead' : 'kill', { x: e.x, y: e.y, r: e.r, kind: e.type });
    if (e.boss) { this.bossDone = true; this.boss = null; this.wipe(); this.beams = []; this.enemies.forEach(o => { if (o !== e && !o.dead) { o.dead = true; this.emit('kill', { x: o.x, y: o.y, r: o.r }); } }); this.state = 'clear'; this.p.inv = 99; this.emit('clear'); return; }
    this.leaveGroup(e, true);
    if (e.type === 'charge') this.ring(e.x, e.y, 0, 0);
  }
  wipe() { for (const b of this.bullets) this.emit('pop', { x: b.x, y: b.y }); this.bullets = []; }

  updateShots() {
    for (const s of this.shots) {
      s.x += s.vx * DT; s.y += s.vy * DT;
      if (s.y < -14) { s.dead = true; continue; }
      for (const e of this.enemies) {
        if (e.ghost || e.dead || e.y < -20 && !e.boss) continue;
        if (e.hitbox.some(([hx, hy, r]) => Math.hypot(e.x + hx - s.x, e.y + hy - s.y) < r + 3)) {
          s.dead = true; this.emit('hit', { x: s.x, y: s.y - 4 }); if (e.boss) this.charge(.22); this.damage(e, s.dmg); break;
        }
      }
    }
    this.shots = this.shots.filter(s => !s.dead); this.enemies = this.enemies.filter(e => !e.dead);
  }
  // 聲納爆發：一圈往外推的波，會穿透所有敵人並清掉子彈
  updateBurst() {
    const b = this.burst; if (!b) return; b.t += DT; b.r = BURST.radius * Math.min(1, b.t / BURST.time);
    for (const e of [...this.enemies]) if (!b.hit.has(e.id) && !e.ghost && Math.hypot(e.x - b.x, e.y - b.y) < b.r + e.r) { b.hit.add(e.id); this.damage(e, e.boss ? BURST.bossDmg : BURST.dmg); }
    this.bullets = this.bullets.filter(q => { if (Math.hypot(q.x - b.x, q.y - b.y) < b.r) { this.score += 10; this.emit('pop', { x: q.x, y: q.y }); return false; } return true; });
    this.enemies = this.enemies.filter(e => !e.dead);
    if (b.t >= BURST.time) this.burst = null;
  }
  updateBullets() {
    const p = this.p;
    for (const b of this.bullets) {
      b.x += b.vx * DT; b.y += b.vy * DT;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < b.r + PLAYER.hitR && p.inv <= 0) { b.dead = true; this.hurt(); }
      else if (!b.grazed && d < PLAYER.grazeR && p.inv <= 0) { b.grazed = true; this.grazes++; this.score += 20; this.charge(3); this.emit('graze', { x: b.x, y: b.y }); }
      if (b.x < -20 || b.x > W + 20 || b.y < -30 || b.y > H + 20) b.dead = true;
    }
    this.bullets = this.bullets.filter(b => !b.dead);
  }
  updateBeams() {
    const p = this.p;
    for (const b of this.beams) {
      const was = b.t; b.t += DT; if (was < b.tell && b.t >= b.tell) this.emit('zap', { kind: b.kind });
      if (b.sweep && b.t > b.tell) b.ang += b.sweep * DT;
      if (b.t > b.tell && b.t < b.tell + b.life && p.inv <= 0) {
        const dx = p.x - b.x, dy = p.y - b.y, u = dx * Math.cos(b.ang) + dy * Math.sin(b.ang), v = Math.abs(-dx * Math.sin(b.ang) + dy * Math.cos(b.ang));
        if (u > 0 && u < b.len && v < b.w / 2 + PLAYER.hitR - 1) this.hurt();
      }
    }
    this.beams = this.beams.filter(b => b.t < b.tell + b.life + .18);
  }
  updateItems() {
    const p = this.p;
    for (const i of this.items) {
      i.t += DT; i.vy = Math.min(42, i.vy + 90 * DT); i.y += i.vy * DT;
      const d = Math.hypot(i.x - p.x, i.y - p.y);
      if (d < 62) { i.x += (p.x - i.x) / d * 150 * DT; i.y += (p.y - i.y) / d * 150 * DT; }
      if (d < 18) { i.dead = true; this.take(i); }
      if (i.y > H + 20) i.dead = true;
    }
    this.items = this.items.filter(i => !i.dead);
  }
  take(i) {
    const p = this.p; let s = '';
    if (i.kind === 'part') {
      if (p.lv >= 5) { this.score += 500; this.charge(25); s = '+500'; }
      else { p.parts++; s = `零件 ${p.parts}/${PARTS_NEEDED[p.lv - 1]}`; if (p.parts >= PARTS_NEEDED[p.lv - 1]) { p.parts = 0; p.lv++; s = `火力 Lv.${p.lv}`; this.emit('levelup'); } }
    } else if (i.kind === 'repair') { if (p.hull < this.mode.hull) { p.hull++; s = '船殼 +1'; } else { this.charge(40); s = '能量 +40'; } }
    else { this.charge(35); this.score += 100; s = '能量 +35'; }
    this.emit('take', { x: p.x, y: p.y - 24, s, kind: i.kind });
  }
  hurt() {
    const p = this.p; if (p.inv > 0 || this.state !== 'play') return;
    p.hull--; p.inv = PLAYER.inv; this.hits++; this.chain = 0; this.emit('hurt', { x: p.x, y: p.y });
    this.bullets = this.bullets.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > 60);
    if (p.hull <= 0) { this.state = 'dead'; this.emit('dead', { x: p.x, y: p.y }); }
  }
  carry() { const { lv, parts, energy, hull } = this.p; return { lv, parts, energy, hull: Math.min(this.mode.hull, hull + 2), score: this.score }; }
}
