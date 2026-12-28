// 每種敵人的行為腳本。yield 的數字是「等待幾秒」。
const W = 288, H = 432, PI = Math.PI;
const ease = (e, tx, ty, k) => { e.vx = (tx - e.x) * k; e.vy = (ty - e.y) * k; };

export const BRAINS = {
  // 磷蝦：排成一列蛇行
  *krill(w, e) { const x0 = e.x, a = 26 + (e.g % 3) * 14, dir = e.g % 2 ? 1 : -1; e.vy = 78 + w.stageIndex * 9; e.move = () => { e.x = x0 + Math.sin(e.t * 2.3) * a * dir; }; 
    if (w.stageIndex && e.k % 4 === 1) { yield 1.1 + w.rnd(.6); if (e.y < 250) w.fan(e.x, e.y, 1, 0, 95); } },
  // 水母：一縮一放地下沉，縮的時候放一圈孢子
  *jelly(w, e) { e.move = () => { e.vy = 24 + Math.max(0, Math.sin(e.t * 2.6)) * 46; e.vx = Math.sin(e.t * .9 + e.k) * 16; }; yield 1.2;
    while (e.y < H * .66) { w.ring(e.x, e.y, 8 + w.stageIndex * 2, 62, w.rnd(PI)); w.emit('eshot'); yield 2.3; } },
  // 蝠鱝：俯衝到一半突然折返
  *manta(w, e) { const s = e.x < W / 2 ? 1 : -1; e.vy = 118; yield 1.3 + w.rnd(.4); e.vy = 20; w.fan(e.x, e.y, 3, .5, 112); w.emit('eshot'); yield .45;
    e.move = dt => { e.vy = Math.max(-150, e.vy - 260 * dt); e.vx += s * 60 * dt; }; yield .8; if (w.stageIndex) { w.fan(e.x, e.y, 1 + w.stageIndex, .4, 105, 'dart'); w.emit('eshot'); } },
  // 梭魚：停下來瞄準，再高速衝刺
  *cuda(w, e) { e.vy = 95; yield .75; e.vy = 6; e.tell = true; w.emit('tell'); yield .62; e.tell = false; const a = w.aim(e.x, e.y); const lim = Math.max(-.7, Math.min(.7, a - PI / 2)); e.rot = lim; e.vx = Math.cos(PI / 2 + lim) * 330; e.vy = Math.sin(PI / 2 + lim) * 330; w.emit('dash'); },
  // 河豚：快離開畫面或太靠近玩家時膨脹、自爆，噴出散彈
  *puffer(w, e) { e.vy = 46; e.move = () => { if (!e.arm) e.vx = Math.sin(e.t * 1.7) * 22; };
    while (e.y < H * .58 && Math.hypot(e.x - w.p.x, e.y - w.p.y) > 74) yield .05;
    e.arm = true; e.vx = 0; e.vy = 14; e.frame = 2; e.r = 14; e.hitbox = [[0, 0, 14]]; w.emit('tell'); yield .45; e.frame = 3; yield .35;
    w.ring(e.x, e.y, 12, 98, w.rnd(PI)); w.ring(e.x, e.y, 8, 66, w.rnd(PI)); w.emit('kill', { x: e.x, y: e.y, r: 18 }); e.gone = true; yield 1; },
  // 鸚鵡螺：重裝甲，停在上方轉出螺旋彈幕
  *nautilus(w, e) { e.vy = 70; yield 1.5; e.vy = 0; e.move = () => { e.vx = Math.sin(e.t * .8 + e.k * PI) * 20; }; let a = w.rnd(PI);
    for (let i = 0; i < 90; i++) { w.shoot(e.x, e.y + 8, a, 78); w.shoot(e.x, e.y + 8, a + PI, 78); a += .37; if (i % 5 === 0) w.emit('eshot'); if (i % 30 === 29) { w.fan(e.x, e.y, 5, .9, 110, 'dart'); yield .8; } yield .1; }
    e.move = null; e.vx = 0; e.vy = -60; },
  // 深水炸彈：到達深度就爆，提前打掉就沒事
  *charge(w, e) { e.vy = 66; const at = 230 + w.rnd(70); while (e.y < at) yield .05; e.vy = 10; for (let i = 0; i < 6; i++) { e.frame = i % 2; if (i % 2) w.emit('beep'); yield .12; }
    w.ring(e.x, e.y, 10, 84, w.rnd(PI)); w.emit('kill', { x: e.x, y: e.y, r: 16 }); e.gone = true; yield 1; },
  // 電鰻：看不見本體，只有橫貫畫面的電流
  *eel(w, e) { e.x = -20; e.y = Math.max(80, Math.min(H - 40, w.p.y + w.rnd(-14, 14))); w.beam({ x: 0, y: e.y, ang: w.rnd(-.12, .12), len: 320, w: 15, tell: 1, life: .45 }); yield 1.6; e.gone = true; yield 1; },

  // ---------- Boss 一：鮟鱇 ----------
  *angler(w, e) {
    while (e.y < 88) { e.vy = 52; yield .03; } e.armored = false; e.vy = 0; const lure = () => [e.x + 18, e.y - 28];
    e.move = () => { e.vx = Math.cos(e.t * .7) * 34; e.vy = Math.cos(e.t * 1.3) * 8 + (88 - e.y) * .8; };
    for (;;) {
      phase(w, e, [.62, .3]);
      if (e.phase === 0) { for (let k = 0; k < 3; k++) { const [x, y] = lure(); w.ring(x, y, 14, 74, k * .22); w.emit('eshot'); yield .75; } yield .5; w.fan(e.x, e.y + 26, 5, .9, 118, 'dart'); w.emit('eshot'); yield 1.1; }
      else if (e.phase === 1) { for (let k = 0; k < 14; k++) { const a = PI / 2 + Math.sin(k * .62) * .95; w.shoot(e.x, e.y + 26, a, 112, 'big'); w.shoot(e.x, e.y + 26, PI - a, 82); if (k % 2) w.emit('eshot'); yield .15; }
        w.spawn('krill', e.x - 40, e.y); w.spawn('krill', e.x + 40, e.y); yield .9; const [x, y] = lure(); w.ring(x, y, 18, 80); w.emit('eshot'); yield .9; }
      else { // 熄燈咬擊
        e.tell = true; w.emit('tell'); e.lights = 0; const keep = e.move; yield .8; e.tell = false; const tx = w.p.x; e.move = () => ease(e, tx, 200, 5.5); w.emit('dash'); yield .5;
        w.ring(e.x, e.y, 16, 92, w.rnd(PI)); w.emit('eshot'); yield .35; e.move = () => ease(e, W / 2, 84, 2.4); yield 1; e.move = keep; e.lights = 1;
        for (let k = 0; k < 3; k++) { w.fan(...lure(), 7, 1.5, 98); w.emit('eshot'); yield .5; } yield .5; }
    }
  },
  // ---------- Boss 二：大王烏賊 ----------
  *squid(w, e) {
    while (e.y < 92) { e.vy = 60; yield .03; } e.armored = false; e.vy = 0;
    e.move = () => { e.vx = Math.cos(e.t * .8) * 40; e.vy = (92 + Math.sin(e.t * 1.7) * 10 - e.y) * 2; };
    const slam = (x, tell = .95) => w.beam({ x, y: -10, ang: PI / 2, len: H + 30, w: 28, tell, life: .55, kind: 'arm' });
    for (;;) {
      phase(w, e, [.66, .33]);
      if (e.phase === 0) { slam(w.p.x); yield .4; for (let k = 0; k < 3; k++) { w.fan(e.x, e.y + 20, 6, 1.7, 92); w.emit('eshot'); yield .45; } yield .6; w.ring(e.x, e.y, 18, 78, w.rnd(PI)); w.emit('eshot'); yield .8; }
      else if (e.phase === 1) { const s = w.rnd() < .5 ? 0 : 1; for (let k = 0; k < 4; k++) slam(26 + (k * 2 + s) * 40, 1.15); yield 1.7; let a = w.rnd(PI); for (let k = 0; k < 26; k++) { for (let q = 0; q < 3; q++) w.shoot(e.x, e.y, a + q * PI * 2 / 3, 86); a += .29; if (k % 4 === 0) w.emit('eshot'); yield .085; } yield .7; }
      else { // 噴墨遮蔽視線 + 連續拍擊
        w.emit('ink'); e.ink = 3.6; for (let k = 0; k < 4; k++) { slam(w.p.x, .8); yield .28; w.fan(e.x, e.y + 20, 3, .5, 120, 'dart'); w.emit('eshot'); yield .42; } for (let k = 0; k < 3; k++) { w.ring(e.x, e.y, 20, 70 + k * 16, k * .16, k === 1 ? 'big' : 'orb'); w.emit('eshot'); yield .4; } yield .9; }
    }
  },
  // ---------- Boss 三：牽引母船 ----------
  *ship(w, e) {
    while (e.y < 62) { e.vy = 34; yield .03; } e.armored = false; e.vy = 0;
    e.move = () => { e.vx = Math.cos(e.t * .5) * 15; e.vy = (62 - e.y) * 2; };
    const gun = s => [e.x + 32 * s, e.y + 30], eye = () => [e.x, e.y + 22];
    for (;;) {
      phase(w, e, [.72, .42, .16]);
      if (e.phase === 0) { for (let k = 0; k < 4; k++) { const s = k % 2 ? 1 : -1; w.fan(...gun(s), 5, .8, 108, 'dart'); w.emit('eshot'); yield .42; } w.spawn('charge', e.x - 100, e.y + 20); w.spawn('charge', e.x + 100, e.y + 20); yield 1.3; w.ring(...eye(), 20, 80, w.rnd(PI)); w.emit('eshot'); yield .8; }
      else if (e.phase === 1) { // 探照燈掃射
        const s = w.p.x < W / 2 ? 1 : -1, [x, y] = eye(); w.beam({ x, y, ang: PI / 2 + s * .95, len: 480, w: 20, tell: 1.05, life: 1.7, sweep: -s * .95, kind: 'lamp', own: e.id, oy: 22 }); yield 1.2;
        for (let k = 0; k < 6; k++) { w.fan(...gun(k % 2 ? 1 : -1), 3, .7, 88); w.emit('eshot'); yield .27; } yield .9; }
      else if (e.phase === 2) { let a = 0; for (let k = 0; k < 30; k++) { w.shoot(...gun(-1), PI / 2 + Math.sin(a) * 1.1, 94); w.shoot(...gun(1), PI / 2 - Math.sin(a) * 1.1, 94); a += .4; if (k % 9 === 4) w.fan(...eye(), 3, .34, 120, 'big'); if (k % 3 === 0) w.emit('eshot'); yield .11; }
        for (let k = 0; k < 4; k++) w.spawn('charge', 40 + k * 69, -10); yield 1.7; }
      else { // 最後：纜線全數斷裂
        const g = Math.floor(w.rnd(4)); for (let k = 0; k < 4; k++) if (k !== g) w.beam({ x: 36 + k * 72, y: 0, ang: PI / 2, len: 460, w: 26, tell: 1.1, life: .4, kind: 'zap' }); yield 1.2; for (let k = 0; k < 3; k++) { w.ring(...eye(), 22, 92, k * .14); w.emit('eshot'); yield .42; } yield .5; }
    }
  },
};
function phase(w, e, cuts) { const f = e.hp / e.max; let p = 0; for (const c of cuts) if (f < c) p++; if (p > e.phase) { e.phase = p; e.mad = p === cuts.length; w.wipe(); w.emit('phase', { x: e.x, y: e.y }); if (w.stageIndex < 2 || p === 2) w.drop(p === cuts.length ? 'repair' : 'spark', e.x, e.y + 40); } }
