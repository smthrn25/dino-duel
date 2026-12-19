import { buildTrex, animateTrex } from './trex.js';
import { buildTriceratops, animateTriceratops } from './triceratops.js';

// 物種 → 模型。新增物種時：在 models/ 加一個檔案，並在這裡註冊
export const MODELS = {
  trex: { build: buildTrex, animate: animateTrex },
  triceratops: { build: buildTriceratops, animate: animateTriceratops },
};

export function createModel(species) {
  const def = MODELS[species.model];
  const obj = def.build(species.colors);
  obj.userData.animate = (state, t, k, speed) => def.animate(obj, state, t, k, speed);
  // 收集材質，被打中時閃白用
  obj.userData.materials = [];
  obj.traverse((o) => { if (o.material && !obj.userData.materials.includes(o.material)) obj.userData.materials.push(o.material); });
  return obj;
}
