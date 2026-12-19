// 物種與招式資料：平衡數值都在這裡，不要寫死在其他檔案
// 單位：距離 = 公尺，時間 = 秒，角度 = 度
// 招式時間軸：windup（蓄力，可被打斷）→ active（判定中）→ recovery（收招破綻）
// ground: true = 貼地招式，跳在空中可以躲過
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

export const SPAWNS = [{ x: -9, z: 3, facing: 0 }, { x: 9, z: -3, facing: Math.PI }];

export const SPECIES = {
  trex: {
    id: 'trex',
    name: '暴龍',
    latin: 'Tyrannosaurus rex',
    blurb: '猛獸型｜體型最大，咬合致命，甩尾掃地',
    scale: 1.3,
    hp: 260,
    speed: 7.2,        // 移動速度 m/s
    turnRate: 14,      // 轉身速度 rad/s
    radius: 1.6,       // 身體碰撞半徑
    colors: { skin: 0x9c3b2b, belly: 0xd9a36a, stripe: 0x5e2318 },
    model: 'trex',
    light: { name: '咬擊', windup: 0.24, active: 0.16, recovery: 0.28, damage: 16, range: 3.3, arc: 70, knockback: 4, hitstun: 0.35, lunge: 1.3, sfx: 'bite' },
    heavy: { name: '甩尾', windup: 0.36, active: 0.42, recovery: 0.45, damage: 22, range: 4.6, arc: 360, knockback: 10, hitstun: 0.6, lunge: 0, ground: true, sfx: 'swing' },
    dodge: { duration: 0.36, distance: 5, cooldown: 1.0, iframes: 0.26 },
    jump: { duration: 0.62, height: 2.2, cooldown: 0.7 },
  },
  triceratops: {
    id: 'triceratops',
    name: '三角龍',
    latin: 'Triceratops',
    blurb: '裝甲型｜血厚耐打，衝撞突進距離長',
    scale: 1.0,
    hp: 300,
    speed: 6.6,
    turnRate: 12,
    radius: 1.35,
    colors: { skin: 0x8e6e3e, belly: 0xd8c18f, stripe: 0x5a4224, frillColor: 0xb5532f },
    model: 'triceratops',
    light: { name: '角刺', windup: 0.18, active: 0.15, recovery: 0.27, damage: 13, range: 3.05, arc: 60, knockback: 3.5, hitstun: 0.3, lunge: 0.9, sfx: 'stab' },
    heavy: { name: '衝撞', windup: 0.5, active: 0.4, recovery: 0.45, damage: 28, range: 2.4, arc: 70, knockback: 12, hitstun: 0.65, lunge: 7.5, ground: true, sfx: 'charge' },
    dodge: { duration: 0.4, distance: 4.6, cooldown: 1.1, iframes: 0.28 },
    jump: { duration: 0.6, height: 1.9, cooldown: 0.7 },
  },
};

export const SPECIES_LIST = Object.values(SPECIES);

// 同種對打時，對手換成這組配色
export const ALT_COLORS = {
  trex: { skin: 0x3f6f8f, belly: 0xc9d3a0, stripe: 0x1f3a4f },
  triceratops: { skin: 0x5f6f45, belly: 0xd2d0a0, stripe: 0x37402a, frillColor: 0x7a4aa0 },
};
