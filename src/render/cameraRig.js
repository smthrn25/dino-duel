import * as THREE from 'three';

// 鏡頭：高角度、方向固定、跟著自己的恐龍（開發者選定）
// - 鏡頭永遠在玩家「南方上空」，不會旋轉，所以搖桿往上永遠是同一個方向
// - 平滑跟隨；對手跑出畫面時由 HUD 顯示箭頭（見 offscreenArrow）
// 第三版：拉近拉低，讓打鬥更有氣勢；對手靠近時鏡頭焦點往兩者中間偏，兩隻都在畫面裡
const HEIGHT = 12.5;
const BACK = 13;
const LOOK_AHEAD = 1.2;
const PAIR_RANGE = 16;  // 對手在這個距離內，焦點往中間偏
const PAIR_BLEND = 0.4;

export class CameraRig {
  constructor(camera, { height = HEIGHT, back = BACK, lookAhead = LOOK_AHEAD } = {}) {
    this.camera = camera;
    this.height = height; this.back = back; this.lookAhead = lookAhead;
    this.focus = new THREE.Vector3();
    this.ready = false;
    this.v = new THREE.Vector3();
  }

  update(p, foe, dt) {
    const lerp = this.ready ? 1 - Math.exp(-6 * dt) : 1;
    const d = foe ? Math.hypot(foe.x - p.x, foe.z - p.z) : Infinity;
    const b = d < PAIR_RANGE ? PAIR_BLEND * (1 - Math.max(0, d - 8) / (PAIR_RANGE - 8)) : 0;
    const tx = p.x + (foe ? (foe.x - p.x) * b : 0), tz = p.z + (foe ? (foe.z - p.z) * b : 0);
    this.focus.x += (tx - this.focus.x) * lerp;
    this.focus.z += (tz - this.focus.z) * lerp;
    this.ready = true;
    const c = this.camera;
    c.position.set(this.focus.x, this.height, this.focus.z + this.back);
    c.lookAt(this.focus.x, 1, this.focus.z - this.lookAhead);
  }

  // 搖桿以畫面為準：鏡頭不轉，所以畫面上 = 世界 -z、畫面右 = 世界 +x
  stickToWorld(sx, sy) {
    return { mx: sx, mz: -sy };
  }

  shake(amount) {
    this.camera.position.x += (Math.random() - 0.5) * amount;
    this.camera.position.y += (Math.random() - 0.5) * amount;
  }

  // 對手在畫面外時，回傳箭頭應該放的位置與角度（像素）；在畫面內回傳 null
  offscreenArrow(target, width, height, margin = 46) {
    this.v.set(target.x, 1.5, target.z).project(this.camera);
    const behind = this.v.z > 1;
    let x = this.v.x, y = this.v.y;
    if (!behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.88) return null;
    if (behind) { x = -x; y = -y; }
    const ang = Math.atan2(-y, x); // 螢幕座標（y 向下）
    const hw = width / 2 - margin, hh = height / 2 - margin;
    const k = Math.min(hw / Math.abs(Math.cos(ang) || 1e-6), hh / Math.abs(Math.sin(ang) || 1e-6));
    return { x: width / 2 + Math.cos(ang) * k, y: height / 2 + Math.sin(ang) * k, angle: ang };
  }
}
