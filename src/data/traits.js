// 永久特徵（打倒大王後從牠身上選 1 個吸收，永久保留）
// part：長在身體哪裡（決定模型外觀）；desc：割草模式裡的效果（數值在 survivor.js 的 WEAPONS／PASSIVES）
// 重複吸收同一個特徵 = 升級（攻擊更強、部位變大）

export const LEVEL = { scalePerLevel: 0.12 }; // 每升一級，部位外觀放大 12%

export const TRAITS = {
  trexJaw:        { name: '暴龍顎',   part: 'jaw',    source: 'trex',        desc: '自動用巨顎咬前方一片，傷害高' },
  thickTail:      { name: '粗尾',     part: 'tail',   source: 'trex',        desc: '每隔幾秒 360° 甩尾，掃開周圍' },
  roarThroat:     { name: '咆哮喉',   part: 'throat', source: 'trex',        desc: '定期咆哮，震波讓周圍的怪暈住' },
  strongLegs:     { name: '強壯後腿', part: 'legs',   source: 'trex',        desc: '移動更快、基因吸取範圍更大' },
  hornTrio:       { name: '三角角',   part: 'horns',  source: 'triceratops', desc: '定期往前衝撞，撞穿一排怪' },
  frill:          { name: '頸盾',     part: 'frill',  source: 'triceratops', desc: '受到的傷害減少' },
  thickHide:      { name: '厚皮',     part: 'hide',   source: 'triceratops', desc: '血量提高' },
  chargeInstinct: { name: '衝鋒本能', part: 'hump',   source: 'triceratops', desc: '獲得狂奔衝撞；衝撞時無敵、傷害更高' },
};

// 固定大王身上的特徵（打倒後從這裡選）
export const SPECIES_TRAITS = {
  trex: ['trexJaw', 'thickTail', 'roarThroat', 'strongLegs'],
  triceratops: ['hornTrio', 'frill', 'thickHide', 'chargeInstinct'],
};

export const HYBRID_NAMES = {
  prefix: ['暗影', '赤鱗', '岩甲', '風爪', '雷角', '血牙', '霧尾', '鐵脊', '狂嘯', '冰鱗'],
  suffix: ['獸', '龍', '蜥', '暴龍', '角龍', '巨獸'],
};
