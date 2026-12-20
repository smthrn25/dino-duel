// 進化模式的特徵（打贏對手後從對方身上選 1 個吸收）
// 所有數值都在這裡，平衡只改這個檔案
//
// part：長在身體哪裡（決定模型外觀）
// power：同一類招式有好幾個時，用 power 最高的（重攻擊／抓投／必殺）
// combo：加入輕攻擊連段的招式（多個攻擊特徵會輪流組成 3 段連段）
// mods：被動數值加成（每升一級再加一次，見 LEVEL）
// 重複吸收同一個特徵 = 升級（招式變痛、部位變大），不會多長一個

// 玩家每勝一場的成長（體型變大一點：血量與傷害 +3%），讓「越打越強」更明顯
export const GROWTH = { perWin: 0.03 };

export const LEVEL = {
  damagePerLevel: 0.15,  // 每升一級，該特徵的招式傷害 +15%
  scalePerLevel: 0.12,   // 每升一級，部位外觀放大 12%
  modDecay: 0.7,         // 被動加成：第 2 級起每級效果 ×0.7（避免無限疊加爆表）
};

// 什麼特徵都沒有時的基本生物（原始爬行獸）
export const BASE = {
  name: '原始爬行獸',
  hp: 220,
  speed: 6.8,
  turnRate: 12,
  radius: 1.1,
  weight: 0.9,
  scale: 1.0,
  armor: [],
  combo: [
    { name: '撕咬', windup: 0.16, active: 0.1, recovery: 0.26, damage: 7, range: 2.4, arc: 70, knockback: 1.2, hitstun: 0.3, lunge: 0.7, class: 'light', sfx: 'bite' },
    { name: '撕咬', windup: 0.16, active: 0.1, recovery: 0.28, damage: 7, range: 2.4, arc: 70, knockback: 1.2, hitstun: 0.3, lunge: 0.7, class: 'light', sfx: 'bite' },
    { name: '頭槌', windup: 0.24, active: 0.14, recovery: 0.4, damage: 11, range: 2.6, arc: 70, knockback: 5, hitstun: 0.45, lunge: 1.2, class: 'light', knockdown: true, sfx: 'stab' },
  ],
  heavy: { name: '猛撲', windup: 0.4, active: 0.3, recovery: 0.45, damage: 15, range: 2.4, arc: 70, knockback: 8, hitstun: 0.55, lunge: 4, class: 'heavy', knockdown: true, sfx: 'charge' },
  grab: { name: '纏咬', windup: 0.15, range: 2.0, whiff: 0.45, hold: 0.45, damage: 14, throwDist: 5, launch: 0, sfx: 'bite' },
  block: { damageMult: 0.4, arc: 180, pushback: 1.0 },
  dodge: { duration: 0.32, distance: 4.6, cooldown: 0.85, iframes: 0.24 },
  special: null,
};

export const TRAITS = {
  trexJaw: {
    name: '暴龍顎', part: 'jaw', source: 'trex', power: 3,
    desc: '咬擊加入連段，出咬擊時有霸體',
    combo: { name: '巨顎咬', windup: 0.2, active: 0.12, recovery: 0.3, damage: 10, range: 3.0, arc: 80, knockback: 1.6, hitstun: 0.33, lunge: 0.8, class: 'light', sfx: 'bite' },
    finisher: { name: '撕裂', windup: 0.3, active: 0.16, recovery: 0.45, damage: 16, range: 3.3, arc: 70, knockback: 6, hitstun: 0.5, lunge: 1.6, class: 'light', knockdown: true, sfx: 'bite' },
    grab: { name: '咬甩', windup: 0.16, range: 2.4, whiff: 0.5, hold: 0.55, damage: 22, throwDist: 9, launch: 0, sfx: 'bite' },
    armor: ['light'],
    mods: { radius: 0.15 },
  },
  thickTail: {
    name: '粗尾', part: 'tail', source: 'trex', power: 3,
    desc: '重攻擊變成 360° 甩尾，掃倒周圍',
    heavy: { name: '甩尾', windup: 0.5, active: 0.4, recovery: 0.5, damage: 20, range: 4.2, arc: 360, knockback: 9, hitstun: 0.6, lunge: 0, class: 'heavy', knockdown: true, sfx: 'swing' },
    mods: { weight: -0.05 },
  },
  roarThroat: {
    name: '咆哮喉', part: 'throat', source: 'trex', power: 3,
    desc: '必殺技「暴君咆哮」：嚇住前方對手再重咬',
    special: { name: '暴君咆哮', type: 'roar', roarAt: 0.35, roarRange: 10, roarArc: 110, stun: 1.2, biteAt: 1.0, biteActive: 0.2, total: 1.6, lunge: 4.5, damage: 30, range: 3.6, arc: 90, knockback: 10, sfx: 'roar' },
  },
  strongLegs: {
    name: '強壯後腿', part: 'legs', source: 'trex', power: 1,
    desc: '移動更快、閃避更遠',
    mods: { speed: 0.9, dodgeDistance: 0.6, scale: 0.08 },
  },
  hornTrio: {
    name: '三角角', part: 'horns', source: 'triceratops', power: 3,
    desc: '角刺加入連段；重攻擊變成長距離衝撞',
    combo: { name: '角刺', windup: 0.14, active: 0.1, recovery: 0.25, damage: 8, range: 2.9, arc: 60, knockback: 1.3, hitstun: 0.3, lunge: 0.7, class: 'light', sfx: 'stab' },
    finisher: { name: '上挑', windup: 0.24, active: 0.14, recovery: 0.4, damage: 14, range: 3.1, arc: 70, knockback: 5, hitstun: 0.5, lunge: 1.2, class: 'light', knockdown: true, sfx: 'stab' },
    heavy: { name: '衝撞', windup: 0.45, active: 0.38, recovery: 0.42, damage: 22, range: 2.4, arc: 70, knockback: 11, hitstun: 0.6, lunge: 7, class: 'heavy', knockdown: true, sfx: 'charge' },
    grab: { name: '角挑', windup: 0.14, range: 2.3, whiff: 0.45, hold: 0.45, damage: 18, throwDist: 6, launch: 4, sfx: 'stab' },
  },
  frill: {
    name: '頸盾', part: 'frill', source: 'triceratops', power: 2,
    desc: '正面格擋幾乎不扣血，被打退得少',
    mods: { blockMult: -0.3, weight: -0.12 },
  },
  thickHide: {
    name: '厚皮', part: 'hide', source: 'triceratops', power: 1,
    desc: '血量大幅提高',
    mods: { hp: 70, scale: 0.06 },
  },
  chargeInstinct: {
    name: '衝鋒本能', part: 'hump', source: 'triceratops', power: 3,
    desc: '必殺技「狂暴衝鋒」：連續衝撞 3 次',
    special: { name: '狂暴衝鋒', type: 'charge3', dashes: 3, dashWindup: 0.16, dashActive: 0.32, dashGap: 0.1, lunge: 6, damage: 13, range: 2.6, arc: 80, knockback: 6, hitstun: 0.45, sfx: 'charge' },
    mods: { speed: 0.3 },
  },
};

// 對手身上的特徵（打贏後從這裡選）
export const SPECIES_TRAITS = {
  trex: ['trexJaw', 'thickTail', 'roarThroat', 'strongLegs'],
  triceratops: ['hornTrio', 'frill', 'thickHide', 'chargeInstinct'],
};

// 無盡模式的敵人強度曲線
export const ENEMY = {
  fixed: ['triceratops', 'trex'],  // 前兩場固定對手
  powerPerWin: 0.02,               // 每勝一場，敵人血量與傷害 +2%（玩家自己每勝 +3%，見 GROWTH）
  hybridTraitsBase: 2,             // 混種生物的特徵數：基本 2 個
  hybridTraitsPerWins: 4,          // 每 4 勝多 1 個
  hybridMaxLevelPerWins: 8,        // 每 8 勝，混種特徵等級上限 +1
  aiByWins: [[0, 'easy'], [5, 'normal'], [18, 'hard']], // 幾勝之後換更強的 AI
  checkpointEvery: 5,
};

export const HYBRID_NAMES = {
  prefix: ['暗影', '赤鱗', '岩甲', '風爪', '雷角', '血牙', '霧尾', '鐵脊', '狂嘯', '冰鱗'],
  suffix: ['獸', '龍', '蜥', '暴龍', '角龍', '巨獸'],
};
