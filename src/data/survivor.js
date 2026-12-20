// 割草進化模式的數值（平衡只改這個檔案）
// 單位：距離＝公尺、時間＝秒

export const MAP = {
  radius: 48,          // 地圖半徑
  spawnMin: 16,        // 小怪在玩家多遠外出生（畫面外）
  spawnMax: 22,
  maxEnemies: 170,     // 同時最多幾隻（手機效能）
  rocks: [             // 地圖上的岩石（擋玩家和小怪）
    { x: -14, z: -10, r: 2.6 }, { x: 16, z: 12, r: 3.0 }, { x: 6, z: -22, r: 2.2 }, { x: -24, z: 16, r: 2.8 },
    { x: 28, z: -16, r: 2.4 }, { x: -6, z: 28, r: 2.0 }, { x: -34, z: -24, r: 3.2 }, { x: 34, z: 26, r: 2.6 },
    { x: 0, z: 40, r: 2.4 }, { x: -40, z: 4, r: 2.2 }, { x: 40, z: -2, r: 2.8 }, { x: 10, z: 30, r: 1.8 },
  ],
};

export const PLAYER = {
  hp: 150,
  speed: 6.4,
  radius: 0.9,
  magnet: 4.5,           // 基因吸取範圍
  hurtIframes: 0.45,     // 被打後短暫無敵
  xpBase: 4,             // 升到 2 級要幾個基因
  xpGrowth: 1.26,        // 每級需求倍率
  tempWeaponMult: 0.5,   // 升級卡給的「這局限定」大王攻擊只有一半傷害（打大王吸收的才是完整版）
};

// 自動攻擊（武器）。基本撕咬人人都有；其他由永久特徵（或這局升級卡片暫時）取得
// cd＝冷卻秒數、dmg＝傷害、range＝距離、arc＝角度、area＝半徑
export const WEAPONS = {
  bite:      { name: '撕咬',   kind: 'nearest', cd: 0.7,  dmg: 12, range: 2.6, desc: '自動咬最近的敵人' },
  bigBite:   { name: '巨口咬', kind: 'cone',    cd: 1.0,  dmg: 48, range: 4.6, arc: 130, knockback: 7, desc: '巨口咬前方一大片', trait: 'trexJaw' },
  tailSweep: { name: '大甩尾', kind: 'ring',    cd: 2.4,  dmg: 34, area: 6,   knockback: 11, desc: '360° 大甩尾擊退周圍', trait: 'thickTail' },
  roar:      { name: '咆哮',   kind: 'ring',    cd: 5.5,  dmg: 14, area: 10,  stun: 2.2, desc: '大範圍震波暈住周圍的怪', trait: 'roarThroat' },
  hornCharge:{ name: '角衝撞', kind: 'dash',    cd: 3.4,  dmg: 44, dist: 8, time: 0.35, width: 2.4, stun: 1.0, desc: '衝撞穿過一排怪，撞到的會暈', trait: 'hornTrio' },
  stampede:  { name: '狂奔',   kind: 'dash',    cd: 4.2,  dmg: 22, dist: 6, time: 0.3, width: 1.9, desc: '短衝撞，衝撞時無敵', trait: 'chargeInstinct' },
  tailClub:  { name: '尾錘',   kind: 'slam',    cd: 2.8,  dmg: 46, range: 6, area: 3.6, crack: { life: 5, r: 2.2, tick: 0.5, dmg: 12 }, desc: '錘地重擊並留下裂縫', trait: 'clubTail' },
  spikes:    { name: '背甲尖刺', kind: 'nova',  cd: 2.0,  dmg: 18, count: 10, speed: 16, life: 0.8, pierce: 2, desc: '向四周射出 10 根尖刺', trait: 'dorsalSpikes' },
  pack:      { name: '群獵',   kind: 'summon',  cd: 0.55, dmg: 14, count: 3, speed: 8.5, desc: '3 隻小迅猛龍跟著你一起打', trait: 'packHunt' },
  clawStorm: { name: '鐮刀爪旋風', kind: 'aura', cd: 0.3, dmg: 10, area: 3.4, desc: '身邊一圈持續傷害', trait: 'sickleClaw' },
  stomp:     { name: '踩地',   kind: 'ring',    cd: 1.1,  dmg: 22, area: 3.6, knockback: 6, whenMoving: true, desc: '走路時每幾步踩出震波', trait: 'pillarLegs' },
  rake:      { name: '羽爪抓', kind: 'multi',   cd: 0.45, dmg: 16, range: 3.2, count: 2, desc: '自動抓身邊兩隻怪', trait: 'featherClaws' },
};

// 組合進化後的攻擊（取代 replaces 裡的攻擊；等級＝兩個來源攻擊的最高等級）
export const FUSION_WEAPONS = {
  fearMaw:    { name: '恐懼巨口', kind: 'cone',  cd: 1.15, dmg: 42, range: 5.2, arc: 160, stun: 1.2, replaces: ['bigBite'], desc: '超大範圍巨口，被咬的怪會嚇呆' },
  meteorClub: { name: '隕石尾錘', kind: 'ring',  cd: 2.8,  dmg: 34, area: 7, knockback: 10, cracks: 5, crack: { life: 4, r: 1.8, tick: 0.5, dmg: 9 }, replaces: ['tailSweep', 'tailClub'], desc: '整片震地，四周裂開' },
  doomCharge: { name: '毀滅衝鋒', kind: 'dash',  cd: 3.6,  dmg: 36, dist: 7, time: 0.3, width: 2.2, chain: 3, replaces: ['hornCharge', 'stampede'], desc: '連續 3 段無敵衝撞' },
  huntCall:   { name: '狩獵號令', kind: 'summon', cd: 0.5, dmg: 15, count: 4, speed: 9, big: true, replaces: ['pack'], desc: '召喚更多、更強的小迅猛龍' },
  hedgehog:   { name: '刺蝟要塞', kind: 'nova',  cd: 1.5,  dmg: 16, count: 10, speed: 16, life: 0.8, pierce: 2, onHurt: true, replaces: ['spikes'], desc: '尖刺更多更快；被打時自動炸出尖刺' },
  galeClaw:   { name: '疾風爪',   kind: 'aura',  cd: 0.22, dmg: 8,  area: 4, replaces: ['clawStorm'], desc: '利爪旋風範圍更大、轉得更快' },
};

// 被動特徵（每級效果 ×0.7 遞減）
export const PASSIVES = {
  strongLegs: { speed: 0.25, magnet: 0.5 },   // 移速 +25%、吸取範圍 +50%
  frill: { armor: 0.25 },                      // 受到傷害 -25%
  thickHide: { hp: 100 },                      // 血量 +100
  chargeInstinct: { dashDmg: 0.8 },           // 衝撞類傷害 +80%，而且衝撞時無敵
  boneArmor: { armor: 0.2, thorns: 25 },       // 受到傷害 -20%；被碰到時反彈 25 點傷害
  swift: { speed: 0.2, haste: 0.2 },           // 移速 +20%；所有攻擊冷卻 -20%
};

export const WEAPON_LEVEL = { dmg: 0.25, cd: 0.08, area: 0.1 }; // 每升一級：傷害 +25%、冷卻 -8%、範圍 +10%

// 小怪
export const ENEMIES = {
  raptorling: { name: '迅獵蜥', hp: 12, speed: 5.0, dmg: 5,  radius: 0.45, xp: 1, color: 0x6fa36a },
  shellbeast: { name: '甲殼獸', hp: 46, speed: 2.1, dmg: 11, radius: 0.85, xp: 3, color: 0x8a6d9e },
  hornlet:    { name: '小角龍', hp: 24, speed: 2.7, dmg: 12, radius: 0.6,  xp: 2, color: 0xb0743c, dash: { range: 7, speed: 10, time: 0.45, cd: 3.2 } },
};

// 波次：每秒出生幾隻、各種類比例，隨時間增加；小怪血量隨時間提高
export const WAVES = {
  spawnPerSec: (t) => Math.min(16, 1.4 + t * 0.026 + (t / 260) ** 2),
  mix: (t) => (t < 30 ? { raptorling: 1 } : t < 90 ? { raptorling: 0.7, hornlet: 0.3 } : { raptorling: 0.5, hornlet: 0.3, shellbeast: 0.2 }),
  hpScale: (t) => 1 + (t / 55) ** 1.9, // 部位變強後，後期的怪也要更硬
  dmgScale: (t) => 1 + t / 150,
  bossDuringSpawnMult: 0.35, // 大王在場時小怪出生變少
};

// 大王：每隔 interval 秒出現一隻；前兩隻固定，之後是混種
export const BOSSES = {
  first: 90,           // 大王更少、更難打（開發者選定）
  interval: 180,
  fixed: ['triceratops', 'trex', 'ankylosaurus', 'velociraptor'],
  hpBase: 520,
  hpPerBoss: 0.6,      // 每多一隻王，血量 +60%
  dmg: 14,
  speed: 5.6,
  radiusMult: 1.25,
  attackCd: 4.5,       // 大招間隔
};

// 升級卡片（只限這一局）
export const STAT_CARDS = [
  { id: 'heal',   name: '回復',     desc: '立刻回復 35% 血量' },
  { id: 'maxhp',  name: '強韌',     desc: '最大血量 +15%' },
  { id: 'speed',  name: '迅捷',     desc: '移動速度 +8%' },
  { id: 'magnet', name: '嗅覺',     desc: '基因吸取範圍 +35%' },
  { id: 'might',  name: '兇猛',     desc: '所有攻擊傷害 +10%' },
];

// ---- 地上獸群（開發者選定 2026-12-20）----
// 平常在原地吃草，被打到才整群衝過來；清光後過一陣子在別處出現新的一群
// 同種打夠數量就拿到這種動物的小特徵（只限這一局），再打夠就升級，最多 3 級
// bonus：hp 血量%、might 傷害%、leech 每殺一隻回血、armor 減傷、bossDmg 對大王傷害%、thorns 反傷、speed 移速%
export const ANIMALS = {
  mammoth:   { name: '長毛象', trait: '長毛', bonus: 'hp',      per: 0.10, desc: '血量 +10%',          hp: 70, speed: 3.0, dmg: 13, radius: 1.15, xp: 4, color: 0x7a4e2e, size: [3, 4] },
  smilodon:  { name: '劍齒虎', trait: '劍齒', bonus: 'might',   per: 0.08, desc: '傷害 +8%',           hp: 30, speed: 5.6, dmg: 9,  radius: 0.65, xp: 2, color: 0xc98a3e, size: [4, 6] },
  direwolf:  { name: '恐狼',   trait: '狼鬃', bonus: 'leech',   per: 0.3,  desc: '每殺一隻怪回 0.3 血', hp: 20, speed: 6.2, dmg: 6,  radius: 0.55, xp: 2, color: 0x6d6f78, size: [6, 8] },
  glyptodon: { name: '雕齒獸', trait: '背殼', bonus: 'armor',   per: 0.05, desc: '受到傷害 -5%',       hp: 80, speed: 2.0, dmg: 10, radius: 0.95, xp: 4, color: 0x9c8a62, size: [3, 4] },
  crocodile: { name: '鱷魚',   trait: '鱗甲', bonus: 'bossDmg', per: 0.12, desc: '對大王傷害 +12%',    hp: 40, speed: 3.4, dmg: 12, radius: 0.75, xp: 3, color: 0x4f6b3a, size: [4, 6] },
  porcupine: { name: '豪豬',   trait: '棘刺', bonus: 'thorns',  per: 6,    desc: '被碰到時反彈 6 傷害', hp: 16, speed: 3.6, dmg: 5,  radius: 0.45, xp: 1, color: 0x5a4636, size: [6, 8] },
  cheetah:   { name: '獵豹',   trait: '斑點', bonus: 'speed',   per: 0.06, desc: '移動速度 +6%',       hp: 18, speed: 7.5, dmg: 6,  radius: 0.55, xp: 2, color: 0xe0b050, size: [3, 5] },
};

export const HERDS = {
  count: 3,          // 地圖上同時幾群
  respawn: 20,       // 一群清光後幾秒再出新的一群
  minDist: 14,       // 新的一群離玩家至少多遠（畫面外）
  spread: 3.2,       // 一群吃草時散開的範圍
  grazeSpeed: 0.9,   // 吃草時走動速度
  kills: [6, 16, 30], // 同種累積打倒幾隻 → Lv1／Lv2／Lv3
};
