import Phaser from 'phaser';
import './style.css';
import { GameScene } from './scene.js';
import { audio } from './audio.js';
import { W, H } from './sim/world.js';
import { STAGES } from './data/waves.js';
import { PARTS_NEEDED } from './data/tuning.js';

const $ = s => document.querySelector(s), root = document.documentElement;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('surf.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('surf.' + k, JSON.stringify(v)); } catch { /* 無法儲存就算了 */ } } };
let scene, mode = store.get('mode', 'normal'), run = null, state = 'title';

// ---------- 輸入：鍵盤、觸控拖曳 ----------
const keys = new Set(); let polled = false, wantBurst = false, drag = null, dragAcc = { x: 0, y: 0 }, touching = false;
const GAMEKEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', e => {
  if (state === 'play' && GAMEKEYS.includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  if (state === 'play' && e.code === 'Space') wantBurst = true;
  if (e.code === 'KeyP' || e.code === 'Escape') state === 'play' ? pause() : state === 'pause' && resume();
  if (e.code === 'KeyM') { audio.toggle('sfx') !== audio.music && audio.toggle('music'); labels(); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
const stageEl = $('#stage');
stageEl.addEventListener('pointerdown', e => { if (state !== 'play' || e.target.closest('button')) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; touching = true; stageEl.setPointerCapture(e.pointerId); });
stageEl.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const k = W / stageEl.clientWidth * 1.15; dragAcc.x += (e.clientX - drag.x) * k; dragAcc.y += (e.clientY - drag.y) * k; drag.x = e.clientX; drag.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) stageEl.addEventListener(n, () => { drag = null; touching = false; dragAcc = { x: 0, y: 0 }; });
$('#burst').addEventListener('pointerdown', e => { e.stopPropagation(); wantBurst = true; });

const ui = {
  get slow() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
  ready(s) { scene = s; window.__surf = { scene, ui, get state() { return state; }, start }; $('#loading').hidden = true; title(); },
  input() {
    const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0; const i = { x: k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), y: k('ArrowDown', 'KeyS') - k('ArrowUp', 'KeyW'), slow: k('ShiftLeft', 'ShiftRight'), burst: wantBurst };
    polled = true;
    if (window.__bot) return window.__bot(scene.world);
    if (touching) { const c = v => Math.max(-7, Math.min(7, v)); i.drag = { x: c(dragAcc.x), y: c(dragAcc.y) }; dragAcc.x -= i.drag.x; dragAcc.y -= i.drag.y; }
    return i;
  },
  sync(w) {
    if (polled) { wantBurst = false; polled = false; } const p = w.p; set('#score', String(w.score).padStart(7, '0')); set('#mult', w.mult > 1 ? `×${w.mult}` : '');
    if (hull !== p.hull + '/' + w.mode.hull) { hull = p.hull + '/' + w.mode.hull; $('#hull').innerHTML = Array.from({ length: w.mode.hull }, (_, i) => `<i class="${i < p.hull ? 'on' : ''}"></i>`).join(''); $('#hull').setAttribute('aria-label', `船殼 ${hull}`); }
    set('#lv', p.lv < 5 ? `火力 ${p.lv}　零件 ${p.parts}/${PARTS_NEEDED[p.lv - 1]}` : '火力 MAX');
    $('#energy b').style.transform = `scaleX(${p.energy / 100})`; $('#energy').classList.toggle('full', p.energy >= 100); set('#elabel', p.energy >= 100 ? '聲納就緒' : `聲納 ${Math.floor(p.energy)}%`); $('#burst').classList.toggle('full', p.energy >= 100);
    const b = w.boss; $('#boss').hidden = !b; if (b) { set('#bossname', w.stage.bossName); $('#bossbar b').style.transform = `scaleX(${b.hp / b.max})`; }
    depth(w.depth);
  },
  hurt() { stageEl.classList.remove('hurt'); void stageEl.offsetWidth; stageEl.classList.add('hurt'); },
  warning(w) { banner(`<small>巨大聲納回波</small>${w.stage.bossName}`, 2400, 'warn'); },
  dead(w) {
    state = 'dead'; const boss = !!w.bossWarn; best(w.score);
    panel(`<h2>艙壓歸零</h2><p>深度 −${w.depth.toLocaleString()} m，得分 ${w.score.toLocaleString()}</p>${boss ? '<button data-a="boss" class="main">從 Boss 前再試</button>' : ''}<button data-a="retry" class="${boss ? '' : 'main'}">重新挑戰${STAGES[w.stageIndex].name}</button><button data-a="title">回到標題</button>`);
  },
  clear(w) {
    state = 'clear'; best(w.score); run.hits += w.hits; run.kills += w.kills; run.grazes += w.grazes; const rows = `<dl><dt>擊破</dt><dd>${w.kills}</dd><dt>擦彈</dt><dd>${w.grazes}</dd><dt>中彈</dt><dd>${w.hits}</dd><dt>得分</dt><dd>${w.score.toLocaleString()}</dd></dl>`;
    store.set('open', Math.max(store.get('open', 0), Math.min(2, w.stageIndex + 1)));
    if (w.stageIndex < 2) { run.carry = w.carry(); panel(`<h2>穿越${w.stage.name}</h2>${rows}<p>船殼修復 +2</p><button data-a="next" class="main">繼續上浮</button>`); }
    else { scene.ending(); depth(0); $('#hud').hidden = true; setTimeout(() => panel(`<h2>浮出海面</h2><p>無聲號的纜線斷了，鯨群重新聽見彼此。</p><dl><dt>總擊破</dt><dd>${run.kills}</dd><dt>總擦彈</dt><dd>${run.grazes}</dd><dt>總中彈</dt><dd>${run.hits}</dd><dt>最終得分</dt><dd>${w.score.toLocaleString()}</dd></dl><button data-a="title" class="main">再潛一次</button>`, 'end'), 2200); }
  },
};
const cache = {}; let hull = ''; const set = (s, v) => { if (cache[s] !== v) { cache[s] = v; $(s).textContent = v; } };
const best = s => { if (s > store.get('best', 0)) store.set('best', s); };

// ---------- 深度計：整個頁面的水色跟著深度變亮 ----------
const STOPS = [[10900, [4, 5, 16]], [4000, [5, 18, 36]], [200, [9, 58, 92]], [0, [16, 88, 124]]], LEG = STOPS.length - 1; let lastD = -1;
function depth(d) {
  if (d === lastD) return; lastD = d; let i = 0; while (i < LEG - 1 && d < STOPS[i + 1][0]) i++;
  const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1], f = (a - d) / (a - b); root.style.setProperty('--sea', `rgb(${ca.map((v, k) => Math.round(v + (cb[k] - v) * f)).join(' ')})`); root.style.setProperty('--at', ((i + f) / LEG).toFixed(4)); set('#depth', d ? `−${d.toLocaleString()} m` : '0 m');
}
function banner(html, ms, cls = '') { const b = $('#banner'); b.className = cls; b.innerHTML = html; b.hidden = false; clearTimeout(banner.t); banner.t = setTimeout(() => { b.hidden = true; }, ms); }
function panel(html, cls = '') { const p = $('#panel'); p.className = cls; p.innerHTML = html; p.hidden = false; p.querySelector('.main')?.focus({ preventScroll: true }); }
function labels() { document.querySelectorAll('[data-t]').forEach(b => { const on = audio[b.dataset.t]; b.textContent = `${{ sfx: '音效', music: '配樂' }[b.dataset.t]}：${on ? '開' : '關'}`; b.setAttribute('aria-pressed', on); }); }

function title() {
  state = 'title'; $('#hud').hidden = true; $('#banner').hidden = true; depth(10900); const m = mode === 'normal', b = store.get('best', 0);
  panel(`<h1>上浮</h1><p>一萬零九百公尺深，纜線斷了。<br>回家的路只有一個方向。</p><button data-a="start" class="main">開始上浮</button>
  <div class="row"><span>從這裡開始</span>${STAGES.map((s, i) => `<button data-a="stage" data-i="${i}">${s.name}</button>`).join('')}</div>
  <div class="row"><span>難度</span><button data-a="mode" data-m="normal" aria-pressed="${m}">標準</button><button data-a="mode" data-m="calm" aria-pressed="${!m}">平靜</button></div>
  <p class="best">${b ? `最高得分 ${b.toLocaleString()}` : matchMedia('(pointer: coarse)').matches ? '拖曳移動，右下按鈕放聲納' : '方向鍵移動，空白鍵放聲納'}</p>`, 'title');
}
const START_LV = [1, 3, 5];
function start(stage, carry = null, bossOnly = false) {
  if (!carry && stage) carry = { lv: START_LV[stage], energy: 50 };
  run.stage = stage; run.start = carry; state = 'play'; $('#panel').hidden = true; $('#hud').hidden = false; keys.clear(); wantBurst = false; hull = '';
  scene.begin({ stage, mode, carry, bossOnly }); const s = STAGES[stage]; if (!bossOnly) banner(`<small>第 ${stage + 1} 層</small>${s.name}<em>${s.line}</em>`, 3200);
}
function pause() { state = 'pause'; scene.paused = true; $('#banner').hidden = true; panel('<h2>暫停</h2><button data-a="resume" class="main">繼續</button><button data-a="retry">重打這一關</button><button data-a="title">回到標題</button>'); }
function resume() { state = 'play'; scene.paused = false; $('#panel').hidden = true; keys.clear(); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-t]'); if (t) { audio.start(); audio.toggle(t.dataset.t); labels(); t.blur(); return; }
  const b = e.target.closest('[data-a]'); if (!b) return; audio.start(); audio.play('ui'); const fresh = () => { run = { kills: 0, grazes: 0, hits: 0 }; };
  const again = over => ({ ...(run.start || {}), hull: undefined, ...over });
  const clean = o => { Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); return o; };
  switch (b.dataset.a) {
    case 'start': fresh(); start(0); break;
    case 'stage': fresh(); start(+b.dataset.i); break;
    case 'mode': mode = b.dataset.m; store.set('mode', mode); title(); break;
    case 'next': start(run.stage + 1, run.carry); break;
    case 'retry': start(run.stage, clean(again())); break;
    case 'boss': { const w = scene.world, keep = run.start; start(run.stage, clean(again({ lv: w.p.lv, parts: w.p.parts, energy: 50 })), true); run.start = keep; break; }
    case 'resume': resume(); break;
    case 'pause': pause(); break;
    case 'title': scene.toTitle(); title(); break;
  }
});

// ---------- 啟動 ----------
const fit = () => { const r = $('#mid').getBoundingClientRect(), h = Math.min(r.height, r.width * H / W); stageEl.style.height = h + 'px'; stageEl.style.width = h * W / H + 'px'; stageEl.style.setProperty('--u', h / H + 'px'); return h; };
addEventListener('resize', fit); labels(); depth(10900);
const S = Math.max(2, Math.min(4, Math.ceil(fit() * (devicePixelRatio || 1) / H)));
const go = () => new Phaser.Game({ type: Phaser.WEBGL, parent: 'canvas', width: W * S, height: H * S, backgroundColor: '#04040e', pixelArt: true, audio: { noAudio: true }, banner: false, input: false, scale: { mode: Phaser.Scale.NONE }, scene: new GameScene(S, ui) });
const fontReady = document.fonts?.load ? Promise.race([document.fonts.load('12px Cubic11', '上浮'), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve();
fontReady.catch(() => {}).then(() => { try { go(); } catch { $('#loading').textContent = '這個瀏覽器無法啟用 WebGL，請改用新版 Chrome、Edge 或 Safari。'; } });
