// 物種與招式資料：平衡數值都在這裡，不要寫死在其他檔案
// 單位：距離 = 公尺，時間 = 秒，角度 = 度
// 招式時間軸：windup（蓄力，可被打斷）→ active（判定中）→ recovery（收招破綻）
// 體型照真實比例：暴龍約比三角龍長 35%、高 30%（scale = 模型放大倍率）
// 數值是遊戲平衡用的起點，不是古生物學事實

export const ARENA_RADIUS = 26;

// 場地障礙物（只擋移動，不擋攻擊）
// rock：圓形；log：膠囊形（中心 x,z、長度 len、角度 angle 度）
export const OBSTACLES = [
  { type: 'rock', x: -11, z: -7, r: 2.6 },
  { type: 'rock', x: -8.6, z: -10, r: 1.4 },
  { type: 'rock', x: 10, z: 9, r: 3.0 },
  { type: 'rock', x: 12.6, z: 6.4, r: 1.5 },
  { type: 'rock', x: 4, z: -15, r: 2.2 },
  { type: 'rock', x: -15, z: 11, r: 2.4 },
  { type: 'rock', x: -2, z: 17, r: 1.8 },
  { type: 'rock', x: 18, z: -9, r: 2.0 },
  { type: 'log', x: -1, z: -7, len: 8, angle: 30, r: 0.8 },
  { type: 'log', x: 14, z: -1, len: 7, angle: -55, r: 0.75 },
  { type: 'log', x: -16, z: 0, len: 7, angle: 80, r: 0.75 },
];

export const SPAWNS = [{ x: -6, z: 2, facing: 0 }, { x: 6, z: -2, facing: Math.PI }];

// 共用規則
export const RULES = {
  energyMax: 100,
  energyOnDeal: 1.0,     // 每造成 1 點傷害得幾點能量
  energyOnTake: 0.7,     // 每受到 1 點傷害得幾點能量
  energyOnBlock: 6,
  energyOnParry: 18,
  parryWindow: 0.15,     // 按下防禦後多快被打中算完美格擋（秒）
  parryStagger: 0.6,     // 完美格擋讓攻擊方踉蹌多久
  dodgeTapMax: 0.18,     // 防禦鍵按下又放開少於這個時間 = 閃避
  blockMoveMult: 0.35,   // 防禦時移動速度
  attackMoveMult: 0.3,   // 出招時移動速度
  comboWindow: 0.32,     // 連段：上一段判定結束後多久內再按可以接下一段
  aimAssistRange: 8,     // 出招時對手在這個距離內會自動轉向
  downTime: 0.85,        // 倒地時間
  getupTime: 0.45,       // 起身（無敵）
  hitstopBase: 0.05,     // 頓幀：基本秒數
  hitstopPerDamage: 0.003,
  hitstopMax: 0.2,
};

// 招式欄位：windup/active/recovery 秒、damage、range 公尺、arc 度、knockback、hitstun 秒
// lunge = 判定期間往前衝的距離；knockdown = 打倒；class = light|heavy（霸體只擋 light）
export const SPECIES = {
  trex: {
    id: 'trex',
    name: '暴龍',
    latin: 'Tyrannosaurus rex',
    role: '重擊霸體',
    blurb: '咬擊不會被輕攻擊打斷，傷害最高，但比較慢',
    scale: 1.3,
    hp: 290,
    speed: 6.0,
    turnRate: 9,
    radius: 1.6,
    weight: 0.8,           // 被擊退倍率（越小越不會被推走）
    colors: { skin: 0x9c3b2b, belly: 0xd9a36a, stripe: 0x5e2318 },
    model: 'trex',
    armor: ['light', 'heavy'], // 出這些招時有霸體（輕攻擊打不斷）
    combo: [
      { name: '咬擊', windup: 0.2, active: 0.12, recovery: 0.3, damage: 9, range: 3.2, arc: 80, knockback: 1.5, hitstun: 0.32, lunge: 0.8, class: 'light', sfx: 'bite' },
      { name: '咬擊', windup: 0.2, active: 0.12, recovery: 0.32, damage: 10, range: 3.2, arc: 80, knockback: 1.5, hitstun: 0.34, lunge: 0.8, class: 'light', sfx: 'bite' },
      { name: '撕咬', windup: 0.3, active: 0.16, recovery: 0.45, damage: 16, range: 3.6, arc: 70, knockback: 6, hitstun: 0.5, lunge: 1.8, class: 'light', knockdown: true, sfx: 'bite' },
    ],
    heavy: { name: '甩尾', windup: 0.5, active: 0.4, recovery: 0.5, damage: 20, range: 4.6, arc: 360, knockback: 9, hitstun: 0.6, lunge: 0, class: 'heavy', knockdown: true, sfx: 'swing' },
    grab: { name: '咬甩', windup: 0.16, range: 2.4, whiff: 0.5, hold: 0.55, damage: 24, throwDist: 9, launch: 0, sfx: 'bite' },
    block: { damageMult: 0.25, arc: 180, pushback: 1.2 },
    dodge: { duration: 0.34, distance: 4.4, cooldown: 0.9, iframes: 0.24 },
    special: { name: '暴君咆哮', type: 'roar', roarAt: 0.35, roarRange: 10, roarArc: 110, stun: 1.2, biteAt: 1.0, biteActive: 0.2, total: 1.6, lunge: 4.5, damage: 32, range: 3.8, arc: 90, knockback: 10, sfx: 'roar' },
  },
  triceratops: {
    id: 'triceratops',
    name: '三角龍',
    latin: 'Triceratops',
    role: '頸盾反擊',
    blurb: '正面格擋幾乎不扣血，被打退得少，比暴龍靈活',
    scale: 1.0,
    hp: 350,
    speed: 7.4,
    turnRate: 13,
    radius: 1.35,
    weight: 0.55,
    colors: { skin: 0x8e6e3e, belly: 0xd8c18f, stripe: 0x5a4224, frillColor: 0xb5532f },
    model: 'triceratops',
    armor: [],
    combo: [
      { name: '角刺', windup: 0.14, active: 0.1, recovery: 0.24, damage: 8, range: 2.9, arc: 60, knockback: 1.2, hitstun: 0.3, lunge: 0.7, class: 'light', sfx: 'stab' },
      { name: '角刺', windup: 0.14, active: 0.1, recovery: 0.26, damage: 9, range: 2.9, arc: 60, knockback: 1.2, hitstun: 0.32, lunge: 0.7, class: 'light', sfx: 'stab' },
      { name: '上挑', windup: 0.24, active: 0.14, recovery: 0.4, damage: 14, range: 3.1, arc: 70, knockback: 5, hitstun: 0.5, lunge: 1.2, class: 'light', knockdown: true, sfx: 'stab' },
    ],
    heavy: { name: '衝撞', windup: 0.45, active: 0.38, recovery: 0.42, damage: 24, range: 2.4, arc: 70, knockback: 11, hitstun: 0.6, lunge: 7, class: 'heavy', knockdown: true, sfx: 'charge' },
    grab: { name: '角挑', windup: 0.14, range: 2.3, whiff: 0.45, hold: 0.45, damage: 20, throwDist: 6, launch: 4, sfx: 'stab' },
    block: { damageMult: 0.05, arc: 200, pushback: 0.6 }, // 頸盾：正面幾乎不扣血
    dodge: { duration: 0.32, distance: 4.8, cooldown: 0.8, iframes: 0.24 },
    special: { name: '狂暴衝鋒', type: 'charge3', dashes: 3, dashWindup: 0.16, dashActive: 0.32, dashGap: 0.1, lunge: 6, damage: 14, range: 2.6, arc: 80, knockback: 6, hitstun: 0.45, sfx: 'charge' },
  },
};

export const SPECIES_LIST = Object.values(SPECIES);

// 同種對打時，對手換成這組配色
export const ALT_COLORS = {
  trex: { skin: 0x3f6f8f, belly: 0xc9d3a0, stripe: 0x1f3a4f },
  triceratops: { skin: 0x5f6f45, belly: 0xd2d0a0, stripe: 0x37402a, frillColor: 0x7a4aa0 },
};
