// 會閃子彈的自動玩家，用來檢查關卡能不能通、難度落在哪裡
import { World, W, H } from '../src/sim/world.js';
export function runBot({ stage, seed, mode = 'normal', carry, skill = 1, max = 260, bossOnly }) {
  const w = new World({ stage, seed, mode, carry, bossOnly }); let inp = { x: 0, y: 0 }; let peak = 0, f = 0;
  while (w.state === 'play' && w.t < max) {
    if (f++ % Math.round(5 / skill) === 0) inp = think(w, skill);
    w.step(inp); w.events.length = 0; peak = Math.max(peak, w.bullets.length);
    if (!Number.isFinite(w.p.x + w.p.y + w.score)) throw new Error('NaN');
  }
  return { w, peak };
}
function think(w, skill) {
  const p = w.p; let best = null, bs = 1e9;
  let tx = W / 2, ty = H - 80; const foe = w.enemies.filter(e => !e.ghost && e.y > 0 && e.y < p.y - 40).sort((a, b) => b.y - a.y)[0]; if (foe) tx = foe.x;
  const it = w.items.filter(i => i.y > 100).sort((a, b) => b.y - a.y)[0]; if (it) { tx = it.x; ty = Math.min(H - 40, Math.max(200, it.y)); }
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
    const l = Math.hypot(dx, dy) || 1; let c = 0;
    for (const t of [.06, .15, .28, .42]) {
      const x = Math.max(14, Math.min(W - 14, p.x + dx / l * 158 * t)), y = Math.max(30, Math.min(H - 22, p.y + dy / l * 158 * t));
      for (const b of w.bullets) { const d = Math.hypot(b.x + b.vx * t - x, b.y + b.vy * t - y); if (d < 17) c += (17 - d) * 9 * (1.1 - t); }
      for (const e of w.enemies) if (!e.ghost) for (const [hx, hy, r] of e.hitbox) { const d = Math.hypot(e.x + hx + e.vx * t - x, e.y + hy + e.vy * t - y) - r; if (d < 16) c += (16 - d) * 12; }
      for (const b of w.beams) { const X = x - b.x, Y = y - b.y, v = Math.abs(-X * Math.sin(b.ang) + Y * Math.cos(b.ang)); if (v < b.w / 2 + 14 && b.t < b.tell + b.life) c += (b.w / 2 + 14 - v) * 7; }
      if (t === .42) c += Math.abs(x - tx) * .14 + Math.abs(y - ty) * .1;
    }
    if (c < bs) { bs = c; best = { x: dx, y: dy }; }
  }
  const danger = bs > 160; best.burst = p.energy >= 100 && (danger || w.enemies.length > 7 || w.boss && w.bullets.length > 40); return best;
}
