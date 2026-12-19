import * as THREE from 'three';

// 鏡頭：高角度、方向固定、跟著自己的恐龍（開發者選定）
// - 鏡頭永遠在玩家「南方上空」，不會旋轉，所以搖桿往上永遠是同一個方向
// - 平滑跟隨；對手跑出畫面時由 HUD 顯示箭頭（見 offscreenArrow）
const HEIGHT = 24;
const BACK = 18;
const LOOK_AHEAD = 2.5; // 鏡頭看玩家前方一點，畫面上方留比較多空間

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.focus = new THREE.Vector3();
    this.ready = false;
    this.v = new THREE.Vector3();
  }

  update(p, dt) {
    const lerp = this.ready ? 1 - Math.exp(-6 * dt) : 1;
    this.focus.x += (p.x - this.focus.x) * lerp;
    this.focus.z += (p.z - this.focus.z) * lerp;
    this.ready = true;
    const c = this.camera;
    c.position.set(this.focus.x, HEIGHT, this.focus.z + BACK);
    c.lookAt(this.focus.x, 1, this.focus.z - LOOK_AHEAD);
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
