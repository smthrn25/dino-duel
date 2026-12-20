// 固定外觀的物種（目前當作大王出現）。數值在 src/data/survivor.js，這裡只放模型需要的資料
// 體型照真實比例：暴龍約比三角龍長 35%、高 30%（scale = 模型放大倍率）

export const SPECIES = {
  trex: {
    id: 'trex', name: '暴龍', latin: 'Tyrannosaurus rex', model: 'trex', scale: 1.3, radius: 1.6,
    colors: { skin: 0x9c3b2b, belly: 0xd9a36a, stripe: 0x5e2318 },
  },
  triceratops: {
    id: 'triceratops', name: '三角龍', latin: 'Triceratops', model: 'triceratops', scale: 1.0, radius: 1.35,
    colors: { skin: 0x8e6e3e, belly: 0xd8c18f, stripe: 0x5a4224, frillColor: 0xb5532f },
  },
};
