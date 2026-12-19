import * as THREE from 'three';

// 命中特效：碎塊噴濺＋模型閃白
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.bits = [];
    this.geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.mats = [0xffffff, 0xffd23f, 0xff8a3d].map((c) => new THREE.MeshBasicMaterial({ color: c }));
    this.flashes = [];
  }

  burst(x, y, z, count = 12, power = 6) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, this.mats[i % 3]);
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2, up = 0.4 + Math.random();
      m.userData.v = new THREE.Vector3(Math.cos(a) * power * Math.random(), up * power, Math.sin(a) * power * Math.random());
      m.userData.life = 0.5 + Math.random() * 0.3;
      this.scene.add(m);
      this.bits.push(m);
    }
  }

  flash(model, duration = 0.12) {
    this.flashes.push({ model, t: duration, d: duration });
  }

  update(dt) {
    this.bits = this.bits.filter((m) => {
      m.userData.life -= dt;
      m.userData.v.y -= 18 * dt;
      m.position.addScaledVector(m.userData.v, dt);
      m.rotation.x += dt * 8; m.rotation.y += dt * 6;
      m.scale.setScalar(Math.max(0.01, m.userData.life * 1.6));
      if (m.userData.life <= 0) { this.scene.remove(m); return false; }
      return true;
    });
    this.flashes = this.flashes.filter((f) => {
      f.t -= dt;
      const v = Math.max(0, f.t / f.d);
      for (const mat of f.model.userData.materials) mat.emissive?.setScalar(v * 0.8);
      return f.t > 0;
    });
  }
}
