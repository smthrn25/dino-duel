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
  // 甲龍：約 6～8 公尺長、比三角龍矮，渾身骨甲，尾巴末端是骨錘
  ankylosaurus: {
    id: 'ankylosaurus', name: '甲龍', latin: 'Ankylosaurus', model: 'ankylosaurus', scale: 0.95, radius: 1.4,
    colors: { skin: 0x6c7a3c, belly: 0xc9c48f, stripe: 0x3d4622, plate: 0x8a8a6a },
  },
  // 迅猛龍：真實只有約 2 公尺長（照真實比例很小），以群體出現
  velociraptor: {
    id: 'velociraptor', name: '迅猛龍', latin: 'Velociraptor', model: 'velociraptor', scale: 0.55, radius: 0.7,
    colors: { skin: 0x4f6f8f, belly: 0xd9cfa8, stripe: 0x2b3d52, feather: 0xc7563a },
  },
};
