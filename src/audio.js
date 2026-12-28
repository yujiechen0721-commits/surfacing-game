// 所有聲音都用 Web Audio 即時合成，沒有音檔。
const LS = k => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 私密瀏覽 */ } };
export const audio = {
  sfx: LS('surf.sfx') !== '0', music: LS('surf.music') !== '0', ctx: null, last: {},
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.master = c.createGain(); this.master.gain.value = .55;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    this.sg = c.createGain(); this.mg = c.createGain(); this.sg.connect(this.master); this.mg.connect(this.master);
    // 水下的悶響：音樂過低通再加一點回音
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900;
    const d = c.createDelay(1), fb = c.createGain(); d.delayTime.value = .36; fb.gain.value = .38; this.lp.connect(this.mg); this.lp.connect(d); d.connect(fb).connect(d); d.connect(this.mg);
    const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const a = n.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    this.apply(); this.next = c.currentTime + .1; this.beat = 0; setInterval(() => this.tick(), 60);
  },
  apply() { if (this.ctx) { this.sg.gain.value = this.sfx ? .8 : 0; this.mg.gain.value = this.music ? .5 : 0; } },
  toggle(k) { this[k] = !this[k]; save('surf.' + k, this[k] ? '1' : '0'); this.apply(); return this[k]; },
  tone(f0, f1, dur, type = 'square', vol = .2, at = 0, out = this.sg) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
  },
  hiss(dur, f0, f1, vol = .3, at = 0) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(g).connect(this.sg); s.start(t, Math.random()); s.stop(t + dur + .02);
  },
  play(n) {
    if (!this.ctx || !this.sfx) return; const now = this.ctx.currentTime; const gap = { shot: .1, hit: .06, kill: .05, eshot: .08, graze: .05, pop: .04, tell: .15 }[n] || 0; if (now - (this.last[n] || -9) < gap) return; this.last[n] = now;
    const t = (...a) => this.tone(...a), h = (...a) => this.hiss(...a);
    switch (n) {
      case 'shot': t(820, 380, .06, 'triangle', .07); break;
      case 'hit': t(240, 160, .04, 'square', .04); break;
      case 'kill': h(.32, 1800, 120, .3); t(190, 50, .22, 'sine', .32); break;
      case 'eshot': t(320, 520, .09, 'sine', .09); break;
      case 'graze': t(1500, 2100, .05, 'sine', .07); break;
      case 'tell': t(660, 660, .09, 'square', .06); t(660, 660, .09, 'square', .06, .16); break;
      case 'beep': t(990, 990, .06, 'square', .06); break;
      case 'dash': h(.3, 500, 2600, .16); break;
      case 'zap': h(.3, 5000, 900, .2); t(110, 70, .3, 'sawtooth', .14); break;
      case 'hurt': h(.5, 900, 80, .5); t(130, 38, .5, 'sawtooth', .28); break;
      case 'take': t(520, 780, .08, 'triangle', .2); t(780, 1170, .12, 'triangle', .2, .07); break;
      case 'levelup': [523, 659, 784, 1047].forEach((f, i) => t(f, f, .16, 'triangle', .2, i * .07)); break;
      case 'ready': t(700, 1400, .3, 'sine', .22); break;
      case 'burst': t(1250, 1180, 1.3, 'sine', .34); t(625, 590, 1.3, 'sine', .22); h(.8, 200, 3000, .16); break;
      case 'warning': for (let i = 0; i < 3; i++) { t(220, 220, .34, 'sawtooth', .13, i * .7); t(155, 155, .34, 'sawtooth', .13, i * .7 + .35); } break;
      case 'phase': h(.7, 2400, 80, .45); t(90, 40, .7, 'sawtooth', .25); break;
      case 'dead': case 'bossdead': for (let i = 0; i < 6; i++) h(.7, 2200 - i * 200, 60, .42, i * .17); t(120, 26, 1.4, 'sawtooth', .3); break;
      case 'clear': [392, 523, 659, 784, 1047].forEach((f, i) => t(f, f, .5, 'triangle', .16, .9 + i * .13)); break;
      case 'ui': t(600, 800, .05, 'triangle', .12); break;
    }
  },
  song: { stage: 0, boss: false, on: false },
  setSong(stage, boss, on = true) { this.song = { stage, boss, on }; if (this.lp) this.lp.frequency.setTargetAtTime([800, 1300, 2600][stage] * (boss ? 1.5 : 1), this.ctx.currentTime, 1); },
  tick() {
    const c = this.ctx; if (!this.song.on || c.state !== 'running') { this.next = Math.max(this.next, c.currentTime + .05); return; }
    if (this.next < c.currentTime - .5) this.next = c.currentTime + .05;
    const { stage, boss } = this.song, step = 60 / ([84, 100, 116][stage] * (boss ? 1.3 : 1)) / 4;
    const roots = [[0, 0, -4, -2], [0, 3, -2, -5], [0, -4, 3, -2]][stage], scale = stage === 2 && !boss ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10], base = [41, 45, 48][stage];
    while (this.next < c.currentTime + .2) {
      const b = this.beat++, bar = Math.floor(b / 16), s = b % 16, root = base + roots[bar % 4], at = this.next - c.currentTime, F = m => 440 * 2 ** ((m - 69) / 12), T = (m, d, ty, v) => this.tone(F(m), F(m), d, ty, v, at, this.lp);
      if (s === 0) { T(root, step * 15, 'triangle', .3); T(root + 7, step * 15, 'sine', .12); }
      if (boss ? s % 2 === 0 : s % 8 === 6) T(root - (boss ? 0 : 12), step * 1.6, 'sawtooth', boss ? .13 : .1);
      const h = (b * 7 + bar * 3) % 11; if (h < (boss ? 7 : 4) || s === 0) T(root + 24 + scale[(h + s) % 5] + (h % 3 === 0 ? 12 : 0), step * 3, 'triangle', .11);
      if (stage || boss) { if (s % 8 === 0) this.tone(110, 40, .16, 'sine', .34, at, this.mg); if (s % 8 === 4 && this.music) this.tone(300, 120, .07, 'triangle', .1, at, this.mg); }
      this.next += step;
    }
  },
};
