import Phaser from 'phaser';
import SPR from './data/sprites.json';
import { World, W, H, DT } from './sim/world.js';
import { audio } from './audio.js';

const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIGHT = { krill: [26, 0xff9060], jelly: [54, 0xc070ff], manta: [44, 0x60a0ff], cuda: [34, 0xff6060], puffer: [40, 0xffc060], nautilus: [62, 0xffb060], charge: [32, 0xff5050], angler: [150, 0x60ffe0], squid: [190, 0xff9070], ship: [220, 0xffffff] };

export class GameScene extends Phaser.Scene {
  constructor(S, ui) { super('game'); this.S = S; this.ui = ui; }
  preload() {
    this.load.setPath('assets/');
    for (const [n, m] of Object.entries(SPR)) { this.load.spritesheet(n, n + '.png', { frameWidth: m.w, frameHeight: m.h }); if (m.e) this.load.spritesheet(n + '_e', n + '_e.png', { frameWidth: m.w, frameHeight: m.h }); }
    for (const i of [1, 2, 3]) for (const k of ['far', 'near', 'near_e']) this.load.image(`bg${i}_${k}`, `bg${i}_${k}.png`);
    this.load.image('surface', 'surface.png');
  }
  create() {
    this.cameras.main.setZoom(this.S).centerOn(W / 2, H / 2).setRoundPixels(false);
    const d = this.textures.createCanvas('bub', 6, 6), x = d.context; x.fillStyle = '#d8fff4'; [[2, 0], [3, 0], [0, 2], [0, 3], [5, 2], [5, 3], [2, 5], [3, 5], [1, 1], [4, 1], [1, 4], [4, 4]].forEach(p => x.fillRect(...p, 1, 1)); d.refresh();
    this.far = this.add.tileSprite(-8, -8, W + 16, H + 16, 'bg1_far').setOrigin(0).setDepth(0); this.near = this.add.tileSprite(-8, -8, W + 16, H + 16, 'bg1_near').setOrigin(0).setDepth(2); this.nearE = this.add.tileSprite(-8, -8, W + 16, H + 16, 'bg1_near_e').setOrigin(0).setDepth(21);
    this.end = this.add.image(0, 0, 'surface').setOrigin(0).setDepth(60).setVisible(false);
    this.lc = this.textures.createCanvas('lightmap', W / 2, H / 2); this.lc.setFilter(Phaser.Textures.FilterMode.LINEAR); this.glows = {};
    this.lm = this.add.image(-8, -8, 'lightmap').setOrigin(0).setDisplaySize(W + 16, H + 16).setDepth(20).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.g = this.add.graphics().setDepth(28); this.gUnder = this.add.graphics().setDepth(9);
    this.sub = this.add.sprite(W / 2, H - 70, 'sub', 2).setDepth(12); this.subE = this.add.sprite(0, 0, 'sub_e', 2).setDepth(22); this.core = this.add.circle(0, 0, 2.6, 0xffffff).setStrokeStyle(1.4, 0xff4060).setDepth(29).setVisible(false);
    const P = (cfg, depth) => this.add.particles(0, 0, 'bub', cfg).setDepth(depth);
    this.trail = P({ speedY: { min: 50, max: 110 }, speedX: { min: -14, max: 14 }, lifespan: 620, scale: { start: .9, end: .2 }, alpha: { start: .7, end: 0 }, frequency: 45 }, 11);
    this.amb = P({ x: { min: 0, max: W }, y: H + 8, speedY: { min: -46, max: -16 }, speedX: { min: -5, max: 5 }, lifespan: 13000, scale: { min: .35, max: 1.1 }, alpha: .28, frequency: 420, advance: 9000 }, 3);
    this.pop = P({ speed: { min: 20, max: 90 }, lifespan: 420, scale: { start: 1, end: .2 }, emitting: false }, 26);
    this.maps = { e: new Map(), b: new Map(), s: new Map(), i: new Map(), a: new Map() }; this.fx = []; this.acc = 0; this.scroll = 0; this.glow = 0; this.stop = 0; this.lights = 1; this.inkA = 0;
    for (const [n, m] of Object.entries({ boom: SPR.boom, boomL: SPR.boomL })) this.anims.create({ key: n, frames: this.anims.generateFrameNumbers(n, {}), frameRate: m.fps });
    this.world = new World({ stage: 0 }); this.demo = true; this.paused = false; this.setStage(0); this.ui.ready(this);
  }
  // 光照圖：低解析度畫布上疊加各色光暈，再以「色彩增值」蓋在畫面上
  glowOf(tint) {
    if (this.glows[tint]) return this.glows[tint]; const c = this.glows[tint] = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64), rgb = `${tint >> 16},${tint >> 8 & 255},${tint & 255}`;
    for (const [o, a] of [[0, 1], [.3, .7], [.6, .27], [.82, .07], [1, 0]]) g.addColorStop(o, `rgba(${rgb},${a})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
  }
  setStage(i) { for (const [o, k] of [[this.far, 'far'], [this.near, 'near'], [this.nearE, 'near_e']]) o.setTexture(`bg${i + 1}_${k}`); this.near.setTint([0xffffff, 0xd8e4e8, 0xb8ccd8][i]); }
  begin(opts) {
    for (const m of Object.values(this.maps)) { m.forEach(s => { s.em?.destroy(); s.destroy(); }); m.clear(); }
    this.fx.forEach(f => f.destroy()); this.fx = []; this.world = new World({ seed: (Math.random() * 1e9) | 0, ...opts }); this.demo = false; this.paused = false; this.acc = 0; this.stop = 0; this.lights = 1; this.exit = 0;
    this.end.setVisible(false); this.setStage(opts.stage); this.sub.setVisible(true).setDepth(12); this.subE.setVisible(true).setDepth(22); this.trail.setDepth(11); this.cameras.main.fadeIn(500, 4, 6, 14); audio.setSong(opts.stage, false);
  }
  toTitle() { this.begin({ stage: 0 }); this.demo = true; audio.setSong(0, false); }
  ending() { this.demo = 'end'; this.end.setVisible(true); this.sub.setDepth(61).setVisible(true).setFrame(2).clearTint().setAlpha(1); this.subE.setVisible(false); this.trail.setDepth(0); this.core.setVisible(false); this.cameras.main.flash(1600, 255, 250, 228); audio.setSong(2, false); }

  update(time, delta) {
    const w = this.world, dt = Math.min(.05, delta / 1000);
    if (this.demo === 'end') { this.sub.setPosition(104, 292 + Math.sin(time / 900) * 3).setRotation(Math.sin(time / 1300) * .06); return; }
    this.g.clear(); this.gUnder.clear();
    if (this.paused) { this.draw(time, 0); return; }
    if (this.demo) { this.scroll += dt * 30; this.sub.setPosition(W / 2 + Math.sin(time / 1700) * 8, 252 + Math.sin(time / 1100) * 4); this.draw(time, dt); return; }
    if (this.stop > 0) this.stop -= dt; else {
      this.acc += dt * (w.state === 'dead' ? .35 : 1); let n = 0;
      while (this.acc >= DT && n++ < 5) { this.acc -= DT; w.step(this.ui.input()); this.handle(); }
    }
    this.scroll += dt * (w.boss ? 26 : 62);
    if (w.state === 'clear') { this.exit += dt; if (this.exit > 1.4) w.p.y -= dt * 160 * (this.exit - 1.2); }
    this.draw(time, dt); this.ui.sync(w);
  }
  boom(x, y, big, scale = 1) { const s = this.add.sprite(x, y, big ? 'boomL' : 'boom').setDepth(24).setScale(scale).setRotation(Math.floor(Math.random() * 4) * Math.PI / 2).play(big ? 'boomL' : 'boom'); s.L = big ? 130 : 70; this.fx.push(s); s.once('animationcomplete', () => { s.destroy(); this.fx = this.fx.filter(f => f !== s); }); }
  shake(ms, k) { if (!calmMotion) this.cameras.main.shake(ms, k); }
  say(x, y, s, color = '#7cfce0') { const t = this.add.text(Phaser.Math.Clamp(x, 44, W - 44), y, s, { fontFamily: 'Cubic11', fontSize: '12px', color, stroke: '#070a18', strokeThickness: 3, resolution: this.S }).setOrigin(.5).setDepth(40); this.tweens.add({ targets: t, y: y - 24, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Quad.in', onComplete: () => t.destroy() }); }
  handle() {
    const w = this.world;
    for (const e of w.events) {
      if (e.type !== 'pop') audio.play(e.type);
      switch (e.type) {
        case 'kill': this.boom(e.x, e.y, e.r > 17, e.r > 17 ? .8 : 1); if (e.r > 12) this.shake(90, .004); this.pop.explode(5, e.x, e.y); break;
        case 'pop': this.pop.explode(1, e.x, e.y); break;
        case 'hit': if (Math.random() < .5) this.pop.explode(1, e.x, e.y); break;
        case 'graze': this.pop.explode(1, e.x, e.y); break;
        case 'hurt': this.boom(e.x, e.y, false); this.shake(260, .014); this.stop = .07; this.ui.hurt(); break;
        case 'burst': this.glow = 1; this.shake(320, .006); break;
        case 'take': this.say(e.x, e.y, e.s, { part: '#ffd970', repair: '#74dc70' }[e.kind]); break;
        case 'text': this.say(e.x, e.y, e.s, '#ffd970'); break;
        case 'phase': this.boom(e.x, e.y, true, 1.2); this.shake(420, .012); this.stop = .1; break;
        case 'ink': this.inkA = 1; break;
        case 'warning': this.ui.warning(w); break;
        case 'boss': audio.setSong(w.stageIndex, true); break;
        case 'bossdead': this.stop = .16; this.shake(1300, .012); for (let i = 0; i < 12; i++) this.time.delayedCall(i * 110, () => this.boom(e.x + (Math.random() - .5) * 150, e.y + (Math.random() - .5) * 90, i % 2 === 0, 1 + Math.random() * .5)); break;
        case 'dead': this.sub.setVisible(false); this.subE.setVisible(false); this.boom(e.x, e.y, true, 1.1); this.shake(600, .014); audio.setSong(0, false, false); this.time.delayedCall(1500, () => this.ui.dead(w)); break;
        case 'clear': audio.setSong(w.stageIndex, false, false); this.time.delayedCall(3400, () => { if (this.world === w) this.ui.clear(w); }); break;
      }
    }
    w.events.length = 0;
  }
  pool(map, list, make, upd) { const seen = new Set(); for (const o of list) { seen.add(o.id); let s = map.get(o.id); if (!s) { s = make(o); map.set(o.id, s); } upd(s, o); } for (const [id, s] of map) if (!seen.has(id)) { s.em?.destroy(); s.destroy(); map.delete(id); } }

  draw(time, dt) {
    const w = this.world, p = w.p, m = this.maps, T = time / 1000;
    this.far.tilePositionY = -this.scroll * .35; this.far.tilePositionX = this.near.tilePositionX = this.nearE.tilePositionX = -8; this.near.tilePositionY = this.nearE.tilePositionY = -this.scroll;
    if (!this.demo) { this.sub.setPosition(p.x, p.y); const bank = p.vx < -40 ? 0 : p.vx > 40 ? 2 : 1; const f = bank * 2 + (Math.floor(T * 14) % 2); this.sub.setFrame(f); }
    const blink = p.inv > 0 && p.inv < 50 && w.state === 'play' && Math.floor(T * 14) % 2 && !this.demo; this.sub.setAlpha(blink ? .35 : 1);
    this.subE.setPosition(this.sub.x, this.sub.y).setFrame(this.sub.frame.name).setAlpha(this.sub.alpha);
    this.trail.setPosition(0, 0); this.trail.particleX = this.sub.x; this.trail.particleY = this.sub.y + 18; this.trail.emitting = this.sub.visible;
    this.core.setPosition(p.x, p.y).setVisible(!this.demo && w.state === 'play' && this.ui.slow);

    this.pool(m.e, w.enemies.filter(e => !e.ghost), e => { const s = this.add.sprite(e.x, e.y, e.type).setDepth(e.boss ? 8 : 10); if (SPR[e.type].e) s.em = this.add.sprite(e.x, e.y, e.type + '_e').setDepth(22); return s; }, (s, e) => {
      const M = SPR[e.type]; let f = e.type === 'puffer' ? (e.arm ? e.frame : Math.floor(e.t * M.fps) % 2) : e.type === 'charge' ? e.frame : e.boss ? Math.floor(e.t * M.fps) % 6 + (e.mad ? 6 : 0) : Math.floor(e.t * M.fps + e.k) % M.n;
      const jx = e.tell && !calmMotion ? Math.sin(T * 70) * 1.5 : 0; s.setPosition(e.x + jx, e.y).setFrame(f).setRotation(e.rot || 0);
      if (e.flash > 0) e.max > 16 ? s.setTint(Math.floor(T * 16) % 2 ? 0xffa890 : 0xffffff) : s.setTintFill(0xfff4e0); else s.clearTint();
      if (s.em) s.em.setPosition(s.x, s.y).setFrame(f).setRotation(s.rotation).setAlpha(e.lights === 0 ? .25 : 1);
      if (e.tell && e.type === 'cuda') { this.g.lineStyle(1, 0xff4c4c, .35 + .3 * Math.sin(T * 40)); const a = w.aim(e.x, e.y), l = Math.max(-.7, Math.min(.7, a - Math.PI / 2)) + Math.PI / 2; this.g.lineBetween(e.x, e.y + 22, e.x + Math.cos(l) * 420, e.y + Math.sin(l) * 420); }
    });
    this.pool(m.b, w.bullets, b => this.add.image(b.x, b.y, 'b_' + b.kind).setDepth(27).setRotation(b.kind === 'dart' ? Math.atan2(b.vy, b.vx) - Math.PI / 2 : 0), (s, b) => s.setPosition(b.x, b.y).setScale(b.kind === 'dart' ? 1 : 1 + .08 * Math.sin(T * 16 + b.id)));
    this.pool(m.s, w.shots, b => this.add.image(b.x, b.y, b.big ? 'shot2' : 'shot').setDepth(23).setRotation(b.vx / 480).setTint(0x9cf4e4).setAlpha(.88), (s, b) => s.setPosition(b.x, b.y));
    this.pool(m.i, w.items, i => this.add.sprite(i.x, i.y, i.kind).setDepth(25).setScale(i.kind === 'spark' ? 1.6 : 1), (s, i) => s.setPosition(i.x, i.y + Math.sin(i.t * 4) * 1.5).setFrame(Math.floor(i.t * 10) % SPR[i.kind].n));
    for (const i of w.items) this.g.lineStyle(1, { part: 0xffd970, repair: 0x74dc70, spark: 0x7cfce0 }[i.kind], .5 + .3 * Math.sin(T * 6)).strokeCircle(i.x, i.y, 13 + Math.sin(T * 6) * 1.5);
    this.drawBeams(w, T);
    const b = w.burst; if (b) for (let k = 0; k < 3; k++) { const r = b.r - k * 17; if (r > 0) this.g.lineStyle(4 - k, [0xffffff, 0x7cfce0, 0x34ccc0][k], (1 - b.t / .9) * .9).strokeCircle(b.x, b.y, r); }
    if (p.energy >= 100 && !this.demo && w.state === 'play') this.g.lineStyle(1, 0x7cfce0, .35 + .3 * Math.sin(T * 7)).strokeCircle(p.x, p.y, 23 + Math.sin(T * 7) * 1.5);

    // ---------- 光影 ----------
    this.glow = Math.max(0, this.glow - dt * .7); this.inkA = Math.max(0, this.inkA - dt * .28);
    const boss = w.boss; this.lights += ((boss?.lights === 0 ? 0 : 1) - this.lights) * Math.min(1, dt * 6);
    let dark = this.demo ? .8 : w.stage.dark * (w.stageIndex === 0 ? 1 - w.progress * .16 : w.stageIndex === 1 ? 1 - w.progress * .35 : 1); dark = Math.max(dark, Math.min(1, this.inkA * 1.6) * .93); dark = dark + (1 - dark) * (1 - this.lights) * .7; dark *= 1 - this.glow * .85; if (w.state === 'clear') dark *= Math.max(0, 1 - this.exit * .4);
    this.lm.setVisible(dark > .02); this.nearE.setAlpha(.9);
    if (dark > .02) {
      const ctx = this.lc.context, L = (x, y, r, tint = 0xffffff, a = 1) => { ctx.globalAlpha = a; ctx.drawImage(this.glowOf(tint), (x - r) / 2, (y - r) / 2, r, r); };
      const a = 1 - dark, q = (v) => Math.round(255 * Math.min(1, v)); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = `rgb(${q(a * .92)},${q(a * .97)},${q(a * 1.12)})`; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
      if (this.sub.visible) { L(this.sub.x, this.sub.y - 40, 165, 0xfff0c8, .95); L(this.sub.x, this.sub.y, 60, 0xffe0a0, .8); L(this.sub.x, this.sub.y - 150, 120, 0xd8f0ff, .6); }
      for (const e of w.enemies) { const l = LIGHT[e.type]; if (l) L(e.x + (e.type === 'angler' ? 18 : 0), e.y - (e.type === 'angler' ? 28 : 0), l[0], l[1], e.boss ? (e.lights === 0 ? .3 : .9) : .75); }
      let n = 0; for (const s of w.shots) if (n++ % 3 === 0) L(s.x, s.y, 24, 0x7cfce0, .5);
      for (const s of w.bullets) L(s.x, s.y, 17, 0xff8060, .5); for (const f of this.fx) L(f.x, f.y, f.L * f.scale, 0xffc880, 1 - (f.anims.getProgress() || 0)); for (const i of w.items) L(i.x, i.y, 40, 0xffffff, .7);
      for (const z of w.beams) if (z.t > z.tell) for (let k = 0; k < 7; k++) L(z.x + Math.cos(z.ang) * k * 66, z.y + Math.sin(z.ang) * k * 66, 70, z.kind === 'arm' ? 0xff9070 : 0xc8f0ff, .7);
      this.lc.refresh();
    }
  }
  drawBeams(w, T) {
    const arms = []; const g = this.g;
    for (const b of w.beams) {
      if (b.own && w.boss) { b.x = w.boss.x; b.y = w.boss.y + b.oy; }
      const c = Math.cos(b.ang), s = Math.sin(b.ang), on = b.t > b.tell, k = on ? Math.max(0, 1 - Math.max(0, b.t - b.tell - b.life) / .18) : 0, P = (u, v) => [b.x + c * u - s * v, b.y + s * u + c * v];
      const quad = (w0, w1, col, a) => { g.fillStyle(col, a); g.fillPoints([P(0, -w0), P(b.len, -w1), P(b.len, w1), P(0, w0)].map(([x, y]) => ({ x, y })), true); };
      if (!on) { const f = b.t / b.tell; quad(b.w / 2, b.w / 2, 0xff4c4c, .1 + .12 * f * (Math.sin(T * 26) > 0 ? 1 : .4)); g.lineStyle(1, 0xff9470, .4 + .5 * f); for (const v of [-b.w / 2, b.w / 2]) for (let u = (T * 60) % 14; u < b.len; u += 14) g.lineBetween(...P(u, v), ...P(u + 7, v)); }
      else if (b.kind === 'arm') arms.push(b);
      else if (b.kind === 'lamp') { quad(4, b.w / 2 + 6, 0xffc048, .28 * k); quad(3, b.w / 2, 0xffe88c, .5 * k); quad(1.5, b.w / 5, 0xffffff, .85 * k); }
      else { quad(b.w / 2, b.w / 2, 0x34ccc0, .22 * k); for (let q = 0; q < 3; q++) { g.lineStyle(q ? 1 : 2.5, q ? 0x7cfce0 : 0xffffff, k); let a = P(0, 0); for (let u = 12; u <= b.len; u += 12) { const n = P(u, (Math.random() - .5) * b.w * (q ? 1.3 : .7)); g.lineBetween(...a, ...n); a = n; } } }
    }
    this.pool(this.maps.a, arms, b => this.add.image(b.x, 0, 'arm').setOrigin(.5, 1).setDepth(21), (s, b) => { const u = b.t - b.tell, d = Math.min(1, u / .09), out = Math.max(0, (u - b.life) / .18); s.setPosition(b.x, (H + 24) * d * (1 - out)); });
  }
}
