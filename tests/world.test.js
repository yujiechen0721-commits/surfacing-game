import test from 'node:test';
import assert from 'node:assert/strict';
import { World, DT } from '../src/sim/world.js';
import { STAGES } from '../src/data/waves.js';
import { runBot } from './bot.js';
const idle = { x: 0, y: 0 };
const quiet = o => { const w = new World(o); w.stage = { ...w.stage, waves: [], len: 999 }; w.p.inv = 0; return w; };

test('三關從頭打到尾都能通關', () => { let carry = null; for (let s = 0; s < 3; s++) { let ok = null; for (let i = 0; i < 8 && !ok; i++) { const { w } = runBot({ stage: s, seed: 100 + i, carry }); if (w.state === 'clear') ok = w; } assert.ok(ok, `第 ${s + 1} 關無法通關`); carry = ok.carry(); } });
test('單發子彈每次扣一格船殼，扣完會死亡', () => { const w = quiet(); for (let i = 5; i > 0; i--) { assert.equal(w.p.hull, i); w.p.inv = 0; w.shoot(w.p.x, w.p.y, 0, 0); w.step(idle); } assert.equal(w.state, 'dead'); });
test('受傷後有短暫無敵', () => { const w = quiet(); w.hurt(); w.hurt(); assert.equal(w.p.hull, 4); });
test('聲納要滿能量才能放，會清彈並穿透所有敵人', () => {
  const w = quiet(); w.p.energy = 99; w.step({ ...idle, burst: true }); assert.equal(w.burst, null);
  w.p.energy = 100; for (let i = 0; i < 5; i++) w.spawn('krill', 40 + i * 50, 150); w.ring(140, 200, 30, 5); w.step({ ...idle, burst: true }); for (let t = 0; t < 1; t += DT) w.step(idle);
  assert.equal(w.enemies.length, 0); assert.equal(w.bullets.length, 0); });
test('零件需求逐級加一：1、2、3、4 個升到滿級', () => { const w = quiet(); const got = []; for (let i = 0; i < 10; i++) { w.take({ kind: 'part' }); got.push(w.p.lv); } assert.deepEqual(got, [2, 2, 3, 3, 3, 4, 4, 4, 4, 5]); });
test('河豚沒打掉會自爆成散彈，提早擊破就不會', () => { const a = quiet(); a.p.y = 400; a.spawn('puffer', 60, 230); let peak = 0; for (let t = 0; t < 3; t += DT) { a.step(idle); peak = Math.max(peak, a.bullets.length); } assert.equal(peak, 20);
  const b = quiet(); const e = b.spawn('puffer', 60, 100); b.step(idle); b.damage(e, 99); b.step(idle); assert.equal(b.bullets.length, 0); });
test('梭魚先停下預警再衝刺', () => { const w = quiet(); w.p.x = 30; const e = w.spawn('cuda', 140, -20); let told = false; for (let t = 0; t < 2 && !e.gone; t += DT) { w.step(idle); if (e.tell) told = true; if (e.vy > 200) { assert.ok(told); return; } } assert.fail('沒有衝刺'); });
test('擦彈會充能而不受傷', () => { const w = quiet(); w.shoot(w.p.x + 10, w.p.y, 0, 0); w.step(idle); assert.equal(w.grazes, 1); assert.equal(w.p.energy, 3); assert.equal(w.p.hull, 5); });
test('關卡資料依時間排序，且不超過關卡長度', () => { for (const s of STAGES) { const t = s.waves.map(w => w[0]); assert.deepEqual(t, [...t].sort((a, b) => a - b)); assert.ok(t.at(-1) < s.len); } });
