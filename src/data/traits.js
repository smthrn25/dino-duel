// 永久特徵（打倒大王後從牠身上選 1 個吸收，永久保留）
// part：長在身體哪裡（決定模型外觀）；desc：割草模式裡的效果（數值在 survivor.js 的 WEAPONS／PASSIVES）
// 重複吸收同一個特徵 = 升級（攻擊更強、部位變大）

export const LEVEL = { scalePerLevel: 0.15 }; // 每升一級，部位外觀放大 15%

// 部位格子（開發者選定 2026-12-20）：每格只能放一種恐龍的部位；吸收新的就換掉那格，吸收同一個就升級
export const SLOTS = ['head', 'neck', 'back', 'body', 'front', 'hind', 'tail'];
export const SLOT_NAMES = { head: '頭', neck: '脖子', back: '背', body: '身體', front: '前肢', hind: '後腿', tail: '尾巴' };
export const SOURCE_NAMES = { trex: '暴龍', triceratops: '三角龍', ankylosaurus: '甲龍', velociraptor: '迅猛龍' };

export const TRAITS = {
  trexJaw:        { name: '暴龍頭',   slot: 'head',  part: 'jaw',     source: 'trex',         desc: '巨口咬前方一大片，咬死的怪會噴飛' },
  hornTrio:       { name: '三角龍頭', slot: 'head',  part: 'horns',   source: 'triceratops',  desc: '往前衝撞穿過一排怪，撞到的會暈' },
  packHunt:       { name: '迅猛龍頭', slot: 'head',  part: 'crest',   source: 'velociraptor', desc: '召喚 3 隻小迅猛龍跟著你打' },
  roarThroat:     { name: '咆哮喉',   slot: 'neck',  part: 'throat',  source: 'trex',         desc: '大範圍咆哮震波，暈住周圍的怪' },
  frill:          { name: '頸盾',     slot: 'neck',  part: 'frill',   source: 'triceratops',  desc: '受到的傷害 -25%' },
  chargeInstinct: { name: '肩峰',     slot: 'back',  part: 'hump',    source: 'triceratops',  desc: '狂奔衝撞；衝撞時無敵、衝撞傷害 +80%' },
  dorsalSpikes:   { name: '背甲尖刺', slot: 'back',  part: 'spikes',  source: 'ankylosaurus', desc: '向四周射出 10 根尖刺' },
  thickHide:      { name: '厚皮',     slot: 'body',  part: 'hide',    source: 'triceratops',  desc: '血量 +100' },
  boneArmor:      { name: '骨甲',     slot: 'body',  part: 'armor',   source: 'ankylosaurus', desc: '受到的傷害 -20%，被碰到反彈 25 傷害' },
  swift:          { name: '迅捷紋',   slot: 'body',  part: 'stripes', source: 'velociraptor', desc: '移動 +20%，所有攻擊冷卻 -20%' },
  pillarLegs:     { name: '柱腳',     slot: 'front', part: 'pillars', source: 'triceratops',  desc: '走路時每幾步踩出震波' },
  featherClaws:   { name: '羽爪',     slot: 'front', part: 'arms',    source: 'velociraptor', desc: '自動抓身邊兩隻怪' },
  strongLegs:     { name: '強壯後腿', slot: 'hind',  part: 'legs',    source: 'trex',         desc: '移動 +25%，基因吸取範圍 +50%' },
  sickleClaw:     { name: '鐮刀爪',   slot: 'hind',  part: 'claws',   source: 'velociraptor', desc: '身邊一圈利爪旋風，持續傷害' },
  thickTail:      { name: '粗尾',     slot: 'tail',  part: 'tail',    source: 'trex',         desc: '360° 大甩尾，把周圍的怪擊退' },
  clubTail:       { name: '尾錘',     slot: 'tail',  part: 'club',    source: 'ankylosaurus', desc: '錘地重擊，留下會傷害怪物的裂縫' },
};

// 組合進化：跨格子的特定組合（開發者選定），兩個都有就合成超級攻擊，取代原本的攻擊
export const FUSIONS = {
  fearMaw:    { name: '恐懼巨口', needs: ['trexJaw', 'roarThroat'],      desc: '超大範圍巨口，被咬的怪會嚇呆' },
  doomCharge: { name: '毀滅衝鋒', needs: ['hornTrio', 'chargeInstinct'], desc: '連續 3 段無敵衝撞' },
  huntCall:   { name: '狩獵號令', needs: ['packHunt', 'roarThroat'],     desc: '召喚更多、更強的小迅猛龍' },
  hedgehog:   { name: '刺蝟要塞', needs: ['dorsalSpikes', 'frill'],      desc: '尖刺更多更快；被打時自動炸出尖刺' },
  meteorClub: { name: '隕石尾錘', needs: ['clubTail', 'strongLegs'],     desc: '整片震地，四周裂開' },
  galeClaw:   { name: '疾風爪',   needs: ['sickleClaw', 'swift'],        desc: '利爪旋風範圍更大、轉得更快' },
};

// 固定大王身上的部位（打倒後隨機 3 個讓你選 1）
export const SPECIES_TRAITS = {
  trex: ['trexJaw', 'roarThroat', 'strongLegs', 'thickTail'],
  triceratops: ['hornTrio', 'frill', 'chargeInstinct', 'thickHide', 'pillarLegs'],
  ankylosaurus: ['dorsalSpikes', 'boneArmor', 'clubTail'],
  velociraptor: ['packHunt', 'swift', 'featherClaws', 'sickleClaw'],
};
export const BOSS_CHOICES = 3;

export const HYBRID_NAMES = {
  prefix: ['暗影', '赤鱗', '岩甲', '風爪', '雷角', '血牙', '霧尾', '鐵脊', '狂嘯', '冰鱗'],
  suffix: ['獸', '龍', '蜥', '暴龍', '角龍', '巨獸'],
};
