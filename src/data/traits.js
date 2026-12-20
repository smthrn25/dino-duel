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
  clubTail:       { name: '尾錘',     part: 'club',   source: 'ankylosaurus', desc: '錘地重擊，留下會傷害怪物的裂縫' },
  dorsalSpikes:   { name: '背甲尖刺', part: 'spikes', source: 'ankylosaurus', desc: '定期向四周射出尖刺（遠程）' },
  boneArmor:      { name: '骨甲',     part: 'armor',  source: 'ankylosaurus', desc: '受到的傷害減少，並反彈傷害給攻擊者' },
  packHunt:       { name: '群獵',     part: 'crest',  source: 'velociraptor', desc: '召喚小迅猛龍跟著你一起打' },
  sickleClaw:     { name: '鐮刀爪',   part: 'claws',  source: 'velociraptor', desc: '身邊一圈利爪旋風，持續傷害' },
  swift:          { name: '迅捷',     part: 'stripes', source: 'velociraptor', desc: '移動更快，所有攻擊冷卻縮短' },
};

// 組合進化：兩個特徵都有（永久或這局暫時拿到的都算）就合成超級攻擊，取代原本的攻擊
export const FUSIONS = {
  fearMaw:    { name: '恐懼巨口', needs: ['trexJaw', 'roarThroat'],      desc: '超大範圍巨口，被咬的怪會嚇呆' },
  meteorClub: { name: '隕石尾錘', needs: ['thickTail', 'clubTail'],      desc: '整片震地，四周裂開' },
  doomCharge: { name: '毀滅衝鋒', needs: ['hornTrio', 'chargeInstinct'], desc: '連續 3 段無敵衝撞' },
  huntCall:   { name: '狩獵號令', needs: ['packHunt', 'roarThroat'],     desc: '召喚更多、更強的小迅猛龍' },
  hedgehog:   { name: '刺蝟要塞', needs: ['dorsalSpikes', 'frill'],      desc: '尖刺更多更快；被打時自動炸出尖刺' },
  galeClaw:   { name: '疾風爪',   needs: ['sickleClaw', 'strongLegs'],   desc: '利爪旋風範圍更大、轉得更快' },
};

// 固定大王身上的特徵（打倒後從這裡選）
export const SPECIES_TRAITS = {
  trex: ['trexJaw', 'thickTail', 'roarThroat', 'strongLegs'],
  triceratops: ['hornTrio', 'frill', 'thickHide', 'chargeInstinct'],
  ankylosaurus: ['clubTail', 'dorsalSpikes', 'boneArmor'],
  velociraptor: ['packHunt', 'sickleClaw', 'swift'],
};

export const HYBRID_NAMES = {
  prefix: ['暗影', '赤鱗', '岩甲', '風爪', '雷角', '血牙', '霧尾', '鐵脊', '狂嘯', '冰鱗'],
  suffix: ['獸', '龍', '蜥', '暴龍', '角龍', '巨獸'],
};
