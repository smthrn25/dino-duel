// 物種資料：之後加新物種只要在這裡加一筆
// 數值都是暫定的平衡起點，不是古生物學事實
// type 用於屬性相剋（見 src/game/battle.js 的 TYPE_CHART）

export const SPECIES = [
  {
    id: 'trex',
    name: '暴龍',
    latin: 'Tyrannosaurus rex',
    type: 'predator',
    color: 0xc0392b,
    stats: { hp: 120, atk: 34, def: 14, spd: 10 },
    moves: ['bite', 'roar', 'stomp'],
  },
  {
    id: 'triceratops',
    name: '三角龍',
    latin: 'Triceratops',
    type: 'armored',
    color: 0x8e6e3e,
    stats: { hp: 140, atk: 24, def: 26, spd: 7 },
    moves: ['hornCharge', 'brace', 'stomp'],
  },
  {
    id: 'velociraptor',
    name: '迅猛龍',
    latin: 'Velociraptor',
    type: 'swift',
    color: 0x2e86c1,
    stats: { hp: 95, atk: 30, def: 12, spd: 22 },
    moves: ['slash', 'pounce', 'dodge'],
  },
  {
    id: 'ankylosaurus',
    name: '甲龍',
    latin: 'Ankylosaurus',
    type: 'armored',
    color: 0x6c7a3c,
    stats: { hp: 150, atk: 20, def: 32, spd: 5 },
    moves: ['tailClub', 'brace', 'stomp'],
  },
  {
    id: 'spinosaurus',
    name: '棘龍',
    latin: 'Spinosaurus',
    type: 'predator',
    color: 0x16a085,
    stats: { hp: 115, atk: 30, def: 16, spd: 12 },
    moves: ['bite', 'tailSwipe', 'roar'],
  },
  {
    id: 'pteranodon',
    name: '無齒翼龍',
    latin: 'Pteranodon',
    type: 'swift',
    color: 0x9b59b6,
    stats: { hp: 95, atk: 30, def: 12, spd: 24 },
    moves: ['dive', 'dodge', 'slash'],
  },
];

// 招式：power = 威力；effect = 特殊效果（在 battle.js 處理）
export const MOVES = {
  bite:       { name: '咬擊',   power: 1.3, accuracy: 0.9 },
  stomp:      { name: '踐踏',   power: 1.0, accuracy: 1.0 },
  roar:       { name: '咆哮',   power: 0,   accuracy: 1.0, effect: 'lowerAtk' },
  hornCharge: { name: '角衝',   power: 1.25, accuracy: 0.9 },
  brace:      { name: '堅守',   power: 0,   accuracy: 1.0, effect: 'raiseDef' },
  slash:      { name: '利爪',   power: 1.0, accuracy: 0.95 },
  pounce:     { name: '飛撲',   power: 1.4, accuracy: 0.75 },
  dodge:      { name: '閃避',   power: 0,   accuracy: 1.0, effect: 'evade' },
  tailClub:   { name: '尾錘',   power: 1.35, accuracy: 0.85 },
  tailSwipe:  { name: '甩尾',   power: 1.1, accuracy: 0.95 },
  dive:       { name: '俯衝',   power: 1.3, accuracy: 0.85 },
};

export const getSpecies = (id) => SPECIES.find((s) => s.id === id);
