import * as THREE from 'three';

// 吃東西：被吃的東西不是瞬間消失，而是被拉向嘴巴、轉著縮小、吞進去（開發者要求）
// 邏輯層早就把牠刪掉了；這裡只是畫一個「替身」飛進嘴裡
export class Swallow {
  constructor(scene, cap = 40) { this.scene = scene; this.cap = cap; this.items = []; }

  // mesh：替身（呼叫端建好）；from：起點；size：起始縮放；target()：每幀回傳嘴巴位置
  add(mesh, from, size, target, dur = 0.28) {
    if (this.items.length >= this.cap) this.finish(this.items.shift());
    mesh.position.set(from.x, from.y, from.z);
    mesh.scale.setScalar(size);
    mesh.userData.outlineParameters = { visible: false };
    this.scene.add(mesh);
    this.items.push({ mesh, from: { ...from }, size, target, t: 0, dur, spin: (Math.random() - 0.5) * 16 });
  }

  update(dt) {
    this.items = this.items.filter((it) => {
      it.t += dt;
      const k = Math.min(1, it.t / it.dur), e = k * k; // 越來越快被吸進去
      const tg = it.target();
      it.mesh.position.set(it.from.x + (tg.x - it.from.x) * e, it.from.y + (tg.y - it.from.y) * e, it.from.z + (tg.z - it.from.z) * e);
      it.mesh.scale.setScalar(it.size * Math.max(0.05, 1 - k * 0.9));
      it.mesh.rotation.y += it.spin * dt;
      if (k >= 1) { this.finish(it); return false; }
      return true;
    });
  }

  finish(it) { this.scene.remove(it.mesh); if (it.mesh.userData.ownMaterial) it.mesh.material.dispose(); }
  clear() { for (const it of this.items) this.finish(it); this.items = []; }
}

// 共用替身材質
export const swallowMaterials = {
  vertex: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 }),
  color: (c, extra = {}) => Object.assign(new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.6, ...extra }), { userData: {} }),
};
