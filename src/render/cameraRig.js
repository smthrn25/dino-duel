import * as THREE from 'three';

// 鏡頭①：斜上方、同時拍到雙方
// - 鏡頭方向垂直於兩隻的連線，玩家固定在畫面左側
// - 看向兩者中點，距離越遠鏡頭拉越遠
// - 全部做平滑，避免鏡頭抖動或瞬間翻轉
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = -Math.PI / 2;      // 鏡頭在中點的哪個方向（XZ 平面角度）
    this.target = new THREE.Vector3();
    this.dist = 14;
    this.ready = false;
  }

  update(p, e, dt) {
    const mx = (p.x + e.x) / 2, mz = (p.z + e.z) / 2;
    const dx = e.x - p.x, dz = e.z - p.z;
    const sep = Math.hypot(dx, dz);
    // 讓玩家在左：鏡頭放在「連線方向右轉 90°」的反方向
    if (sep > 1.5) {
      const want = Math.atan2(dz, dx) + Math.PI / 2;
      const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += diff * (this.ready ? Math.min(1, dt * 2.5) : 1);
    }
    const wantDist = 9 + sep * 0.85;
    const lerp = this.ready ? Math.min(1, dt * 3) : 1;
    this.dist += (wantDist - this.dist) * lerp;
    this.target.x += (mx - this.target.x) * lerp;
    this.target.z += (mz - this.target.z) * lerp;
    this.target.y = 1.8;
    this.ready = true;

    const c = this.camera;
    c.position.set(
      this.target.x + Math.cos(this.yaw) * this.dist,
      this.target.y + this.dist * 0.55,
      this.target.z + Math.sin(this.yaw) * this.dist,
    );
    c.lookAt(this.target);
  }

  // 搖桿以畫面為準：往上推 = 往畫面裡走
  stickToWorld(sx, sy) {
    const fx = -Math.cos(this.yaw), fz = -Math.sin(this.yaw); // 畫面「裡面」
    const rx = -fz, rz = fx;                                   // 畫面「右邊」
    return { mx: rx * sx + fx * sy, mz: rz * sx + fz * sy };
  }

  shake(cam, amount) { // 重擊時鏡頭震動
    cam.position.x += (Math.random() - 0.5) * amount;
    cam.position.y += (Math.random() - 0.5) * amount;
  }
}
