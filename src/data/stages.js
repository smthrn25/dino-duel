// 細胞 → 水生 → 上岸（開發者選定 2026-12-20）：永久進度，一條主線
// 細胞：吃小的、躲大的（沒有自動攻擊）；一局內長到夠大就進化到水生，這局吃到的特殊細胞特徵全部永久帶走
// 水生：吃小的、躲大的＋自動咬；長到夠大出現滄龍，打倒後 4 選 1 吸收水生特徵（一生一次）→ 上岸
// 數值（平衡都改這裡）

export const STAGES = ['cell', 'aqua', 'land'];
export const STAGE_NAMES = { cell: '細胞', aqua: '水生', land: '上岸' };

// 細胞特徵：吃到特殊細胞取得；過關才永久保留；上岸後變成小加成
export const CELL_TRAITS = {
  flagellum:   { name: '鞭毛',   cellDesc: '游得更快',                 landDesc: '移動速度 +6%',       color: 0xffd36b },
  spikeShell:  { name: '刺殼',   cellDesc: '比你大的碰到會被刺退（3 秒一次）', landDesc: '被碰到時反彈 5 傷害', color: 0xff6a8a },
  chloroplast: { name: '葉綠素', cellDesc: '不吃東西也會慢慢長大',       landDesc: '每秒回 0.6 血',      color: 0x6adf5a },
  sucker:      { name: '吸盤口', cellDesc: '吃東西的範圍變大、會吸過來',   landDesc: '基因吸取範圍 +20%',  color: 0xb08cff },
};

// 水生特徵：打倒滄龍 4 選 1（一生一次，不能回去）
export const AQUA_TRAITS = {
  fin:      { name: '鰭',       aquaDesc: '游得更快', landDesc: '移動速度 +8%' },
  gill:     { name: '鰓',       aquaDesc: '慢慢回血', landDesc: '血量 +25' },
  boneJaw:  { name: '骨板大嘴', aquaDesc: '咬得更痛', landDesc: '撕咬傷害 +30%' },
  electro:  { name: '電感應',   aquaDesc: '感覺得到遠處', landDesc: '獸群箭頭看得更遠（不限距離）' },
};

// 上岸後細胞／水生特徵的實際加成（survivor.js 的 recompute 套用）
export const LAND_BONUS = {
  flagellum: { speed: 0.06 }, spikeShell: { thorns: 5 }, chloroplast: { regen: 0.6 }, sucker: { magnet: 0.2 },
  fin: { speed: 0.08 }, gill: { hp: 25 }, boneJaw: { biteDmg: 0.3 }, electro: { sense: true },
};
export const HERD_ARROW_RANGE = 30; // 沒有電感應時，獸群箭頭只顯示這個距離內的群

// ---- 細胞階段 ----
export const CELL = {
  radius: 26,            // 水滴半徑
  startR: 0.5,           // 一開始的大小
  goalR: 3.0,            // 長到這麼大就進化
  speed: 5.4,            // 基本速度（越大越慢）
  slowExp: 0.28,         // 速度 = speed × (startR / r)^slowExp
  food: 90,              // 場上養分顆粒數量
  foodR: 0.13,
  foodGain: 2.0,         // 吃到一顆：面積 + foodR² × foodGain
  eatGain: 0.8,         // 吃掉細胞：面積 + 對方半徑² × eatGain
  npcs: 24,              // 場上其他細胞數量
  npcSize: [0.35, 2.1],  // 相對自己的大小範圍（出生時）
  bigShare: 0.4,         // 出生時比自己大的比例
  chaseRange: 6,         // 比你大的在這距離內會追你
  chaseTime: 4,          // 追這麼久會累
  restTime: 2.5,         // 累了休息幾秒
  fleeRange: 5,          // 比你小的在這距離內會逃
  npcSpeed: 3.3,         // 其他細胞速度（越大越慢）
  edge: 1.1,             // 要比對方大幾倍才吃得掉
  spawnMin: 11, spawnMax: 16,
  // 特徵效果
  flagellum: 0.35,       // 速度 +35%
  spikeCd: 3,            // 刺殼冷卻
  chloroplast: 0.02,     // 每秒面積 +
  suckerReach: 0.6,      // 吃東西的距離加大（× 對方半徑）
  suckerPull: 1.8,       // 養分在 自己半徑 × 這個 內會被吸過來
  traitCellR: 0.85,      // 特殊細胞大小（相對自己）
  traitCellSpeed: 3.6,
};

// ---- 水生階段 ----
export const AQUA = {
  radius: 34,
  shoreHalf: 9,          // 打倒滄龍後，南邊沙灘的開口半寬（游過去就上岸）
  startR: 0.6,
  bossAt: 3.0,           // 長到這麼大，滄龍出現
  hp: 100,
  speed: 6.0,
  slowExp: 0.2,
  eatEdge: 0.8,          // 對方半徑 ≤ 自己 × 這個 → 碰到直接吃掉
  eatGain: 0.26,         // 吃掉／咬死：面積 + 對方半徑² × eatGain
  bite: { cd: 0.6, dmg: 11, reach: 1.1 }, // 自動咬（傷害隨體型）
  maxCreatures: 45,
  spawnMin: 13, spawnMax: 19,
  hurtIframes: 0.5,
  eatHeal: 3,            // 每吃一隻回血
  // 細胞特徵在水裡的效果
  flagellum: 0.15, spikeThorns: 6, chloroRegen: 1.0, suckerEdge: 0.9,
  // 水生特徵（只有打倒滄龍後才拿到，水裡用不到；保留給之後回顧）
};

// 古生代生物（r 固定：玩家長大後原本危險的會變成食物）
export const SEA_CREATURES = {
  trilobite:   { name: '三葉蟲', r: 0.35, hp: 6,   speed: 1.5, dmg: 0,  color: 0x8a7a5a, weight: 4, behavior: 'wander' },
  fish:        { name: '古魚',   r: 0.32, hp: 5,   speed: 4.2, dmg: 0,  color: 0x9fd0e0, weight: 4, behavior: 'flee' },
  ammonite:    { name: '菊石',   r: 0.65, hp: 22,  speed: 1.9, dmg: 5,  color: 0xe8b070, weight: 3, behavior: 'wander' },
  anomalocaris:{ name: '奇蝦',   r: 1.0,  hp: 55,  speed: 3.1, dmg: 8,  color: 0xd0604a, weight: 2, behavior: 'hunt' },
  eurypterid:  { name: '海蠍',   r: 1.45, hp: 110, speed: 2.7, dmg: 12, color: 0x7a5a8a, weight: 1.4, behavior: 'hunt' },
};

export const MOSASAUR = {
  name: '滄龍', r: 2.6, hp: 1250, speed: 3.6, dmg: 7, hitCd: 1.0,
  lunge: { every: 4.2, windup: 1.0, time: 0.45, speed: 15, dmg: 20 },
};
