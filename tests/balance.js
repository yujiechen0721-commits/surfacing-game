import { runBot } from './bot.js';
const skill = +(process.argv[2] || 1), mode = process.argv[3] || 'normal', N = 24;
for (let s = 0; s < 3; s++) { const lv = [1, 3, 5][s]; const r = []; for (let i = 0; i < N; i++) r.push(runBot({ stage: s, seed: i * 77 + 5, mode, skill, carry: { lv } }));
  const a = f => (r.reduce((x, y) => x + f(y), 0) / N).toFixed(1);
  console.log(`第${s + 1}關 skill=${skill} ${mode} 通關 ${r.filter(x => x.w.state === 'clear').length}/${N} 時間 ${a(x => x.w.t)}s 中彈 ${a(x => x.w.hits)} 火力 ${a(x => x.w.p.lv)} 擊破 ${a(x => x.w.kills)} 擦彈 ${a(x => x.w.grazes)} 最多子彈 ${Math.max(...r.map(x => x.peak))} 到Boss ${r.filter(x => x.w.bossWarn).length}`); }
