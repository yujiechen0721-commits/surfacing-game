// 所有平衡數值集中在這裡
export const ENEMY = {
  krill:    { hp: 2,  r: 7,  score: 50,  charge: 2 },
  jelly:    { hp: 14, r: 13, score: 200, charge: 5 },
  manta:    { hp: 12, r: 14, score: 250, charge: 5 },
  cuda:     { hp: 10, r: 9,  score: 220, charge: 5 },
  puffer:   { hp: 16, r: 11, score: 300, charge: 6 },
  nautilus: { hp: 90, r: 20, score: 900, charge: 14 },
  charge:   { hp: 9,  r: 9,  score: 120, charge: 3 },
  eel:      { hp: 1e9, r: 0, score: 0, charge: 0, ghost: true },
  angler:   { hp: 620,  r: 40, score: 5000,  charge: 0, boss: true, hit: [[0, -6, 40], [0, 20, 36]] },
  squid:    { hp: 1250, r: 30, score: 8000,  charge: 0, boss: true, hit: [[0, -48, 24], [0, 6, 30]] },
  ship:     { hp: 2300, r: 40, score: 15000, charge: 0, boss: true, hit: [[-66, -14, 34], [0, -10, 40], [66, -14, 34], [0, 18, 20]] },
};
// 武器五級：每發 [x位移, 橫向速度, 傷害]
export const WEAPON = [
  [[0, 0, 1.6]],
  [[-5, 0, 1.3], [5, 0, 1.3]],
  [[0, 0, 1.7], [-7, -45, 1], [7, 45, 1]],
  [[-5, 0, 1.5], [5, 0, 1.5], [-9, -60, 1], [9, 60, 1]],
  [[0, 0, 2.2], [-7, 0, 1.4], [7, 0, 1.4], [-10, -80, 1.1], [10, 80, 1.1]],
];
export const PARTS_NEEDED = [1, 2, 3, 4];     // 升到下一級需要的零件數，逐級加一
export const FIRE_EVERY = 0.115, SHOT_SPEED = 430;
export const PLAYER = { speed: 158, slow: 78, hitR: 3.2, grazeR: 15, inv: 1.7 };
export const BURST = { time: 0.85, radius: 480, dmg: 34, bossDmg: 70 };
export const MODES = {
  calm:   { hull: 8, bullet: 0.8 },
  normal: { hull: 5, bullet: 1 },
};
