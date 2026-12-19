// 物種與招式資料：平衡數值都在這裡，不要寫死在其他檔案
// 單位：距離 = 公尺（場地半徑 12），時間 = 秒，角度 = 度
// 招式時間軸：windup（蓄力，可被打斷）→ active（判定中）→ recovery（收招破綻）
// 數值是遊戲平衡用的起點，不是古生物學事實

export const ARENA_RADIUS = 12;

export const SPECIES = {
  trex: {
    id: 'trex',
    name: '暴龍',
    latin: 'Tyrannosaurus rex',
    blurb: '猛獸型｜咬合力強，甩尾可掃一圈',
    hp: 240,
    speed: 4.6,        // 移動速度 m/s
    turnRate: 9,       // 轉身速度 rad/s
    radius: 1.2,       // 身體碰撞半徑
    colors: { skin: 0x9c3b2b, belly: 0xd9a36a, stripe: 0x5e2318 },
    model: 'trex',
    light: { name: '咬擊', windup: 0.24, active: 0.16, recovery: 0.28, damage: 15, range: 2.6, arc: 80, knockback: 3, hitstun: 0.35, lunge: 1.0, sfx: 'bite' },
    heavy: { name: '甩尾', windup: 0.36, active: 0.42, recovery: 0.45, damage: 22, range: 3.6, arc: 360, knockback: 8, hitstun: 0.6, lunge: 0, sfx: 'swing' },
    dodge: { duration: 0.38, distance: 4.2, cooldown: 1.1, iframes: 0.28 },
  },
  triceratops: {
    id: 'triceratops',
    name: '三角龍',
    latin: 'Triceratops',
    blurb: '裝甲型｜血厚耐打，衝撞距離長',
    hp: 300,
    speed: 4.0,
    turnRate: 7,
    radius: 1.35,
    colors: { skin: 0x8e6e3e, belly: 0xd8c18f, stripe: 0x5a4224, frillColor: 0xb5532f },
    model: 'triceratops',
    light: { name: '角刺', windup: 0.18, active: 0.15, recovery: 0.27, damage: 12, range: 2.9, arc: 60, knockback: 2.5, hitstun: 0.3, lunge: 0.8, sfx: 'stab' },
    heavy: { name: '衝撞', windup: 0.5, active: 0.4, recovery: 0.45, damage: 28, range: 2.4, arc: 70, knockback: 10, hitstun: 0.65, lunge: 6.5, sfx: 'charge' },
    dodge: { duration: 0.42, distance: 3.8, cooldown: 1.3, iframes: 0.3 },
  },
};

export const SPECIES_LIST = Object.values(SPECIES);
