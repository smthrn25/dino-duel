import { Group as THREE_Group } from 'three';
import { buildTrex, animateTrex } from './trex.js';
import { buildTriceratops, animateTriceratops } from './triceratops.js';
import { buildCreature, animateCreature } from './creature.js';
import { buildAnkylosaurus, animateAnkylosaurus } from './ankylosaurus.js';
import { buildVelociraptor, animateVelociraptor } from './velociraptor.js';
import { mergeChildren } from '../render/merge.js';

// 物種 → 模型。新增物種時：在 models/ 加一個檔案，並在這裡註冊
export const MODELS = {
  trex: { build: buildTrex, animate: animateTrex },
  triceratops: { build: buildTriceratops, animate: animateTriceratops },
  creature: { build: buildCreature, animate: animateCreature }, // 進化模式：依特徵長出部位
  ankylosaurus: { build: buildAnkylosaurus, animate: animateAnkylosaurus },
  velociraptor: { build: buildVelociraptor, animate: animateVelociraptor },
};

// colors 可覆蓋預設配色（同種對打時對手換色）
export function createModel(species, colors = species.colors) {
  const def = MODELS[species.model];
  const inner = mergeChildren(def.build(colors, species.genome)); // 合併零件，減少繪製次數
  inner.scale.setScalar(species.scale ?? 1); // 真實體型比例
  const obj = new THREE_Group();
  obj.add(inner);
  obj.userData.animate = (state, t, k, speed, ex) => def.animate(inner, state, t, k, speed, ex);
  obj.userData.materials = [];
  obj.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
    if (o.material && !obj.userData.materials.includes(o.material)) obj.userData.materials.push(o.material);
  });
  return obj;
}
