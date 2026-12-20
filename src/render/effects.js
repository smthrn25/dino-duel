import * as THREE from 'three';

// 特效：命中火花、重擊衝擊波、落地煙塵、模型閃白、腳下光圈
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.flashes = [];
    this.sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.dustGeo = new THREE.IcosahedronGeometry(0.35, 0);
    this.sparkMats = [0xffffff, 0xffd36b, 0xff3d6e].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dustMat = new THREE.MeshBasicMaterial({ color: 0x8a7f74, transparent: true, opacity: 0.6, depthWrite: false });
    this.blockMats = [0xbfe6ff, 0xffffff].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.armorMats = [0xff8a3d, 0xffd36b].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    for (const m of [...this.sparkMats, this.dustMat, ...this.blockMats, ...this.armorMats]) m.userData.outlineParameters = { visible: false };
  }

  spawn(mesh, v, life, extra = {}) {
    mesh.userData = { ...mesh.userData, v, life, max: life, ...extra };
    this.scene.add(mesh);
    this.items.push(mesh);
  }

  burst(x, y, z, heavy, mats = this.sparkMats, scale = 1) {
    const n = Math.round((heavy ? 26 : 14) * scale), power = (heavy ? 11 : 7) * Math.sqrt(scale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const m = new THREE.Mesh(this.sparkGeo, mats[i % mats.length]);
      m.position.set(x, y, z);
      this.spawn(m, new THREE.Vector3(Math.cos(a) * power * Math.random(), (0.3 + Math.random()) * power * 0.8, Math.sin(a) * power * Math.random()), 0.45 + Math.random() * 0.3, { gravity: 20, spin: 10 });
    }
    if (heavy) this.shockwave(x, z, 0xff3d6e);
  }

  blockSpark(x, y, z) { this.burst(x, y, z, false, this.blockMats, 0.8); this.shockwave(x, z, 0x9fd8ff, 4); }
  armorSpark(x, y, z) { this.burst(x, y, z, false, this.armorMats, 0.6); }
  parry(x, z) { this.shockwave(x, z, 0xffd36b, 14); this.shockwave(x, z, 0xffffff, 8); this.burst(x, 2.2, z, true, this.blockMats, 1.2); }
  roar(x, z) { for (let i = 0; i < 3; i++) setTimeout(() => this.shockwave(x, z, 0xff3d6e, 16), i * 120); }

  shockwave(x, z, color = 0xffd36b, grow = 9) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.userData.outlineParameters = { visible: false };
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.2, 40), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.1, z);
    this.spawn(ring, new THREE.Vector3(), 0.4, { grow, fade: true, ownGeo: true });
  }

  dust(x, z, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const m = new THREE.Mesh(this.dustGeo, this.dustMat.clone());
      m.position.set(x + Math.cos(a) * 1.2, 0.3, z + Math.sin(a) * 1.2);
      this.spawn(m, new THREE.Vector3(Math.cos(a) * 3, 1, Math.sin(a) * 3), 0.5, { gravity: 2, fade: true, grow: 1.5 });
    }
  }

  // 扇形閃光（巨顎咬）
  cone(x, z, dir, range, color = 0xffd36b) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.userData.outlineParameters = { visible: false };
    const fan = new THREE.Mesh(new THREE.CircleGeometry(range, 20, -0.95, 1.9), mat);
    fan.rotation.x = -Math.PI / 2;
    fan.rotation.z = dir;
    fan.position.set(x, 0.12, z);
    this.spawn(fan, new THREE.Vector3(), 0.22, { fade: true, ownGeo: true, grow: 0.2 });
  }

  // 大王大招預告：地上的紅色區域（ring＝圓、rect＝直線），duration 秒後消失
  telegraph(kind, x, z, dir, size, duration) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff3d6e, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    mat.userData.outlineParameters = { visible: false };
    let mesh;
    if (kind === 'ring') {
      mesh = new THREE.Mesh(new THREE.CircleGeometry(size, 40), mat);
      mesh.rotation.x = -Math.PI / 2;
    } else {
      const g = new THREE.PlaneGeometry(size, 2.6);
      g.translate(size / 2, 0, 0);
      mesh = new THREE.Mesh(g, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = dir;
    }
    mesh.position.set(x, 0.08, z);
    this.spawn(mesh, new THREE.Vector3(), duration, { pulse: true, ownGeo: true, fadeMat: true });
  }

  // 升級／進化光柱
  pillar(x, z, color = 0x5cffb0, h = 9) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    mat.userData.outlineParameters = { visible: false };
    const g = new THREE.CylinderGeometry(1.1, 1.4, h, 16, 1, true); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, 0, z);
    this.spawn(m, new THREE.Vector3(), 0.7, { fade: true, ownGeo: true, grow: 0.6 });
  }

  // 大王震地波：跟著邏輯層的 hazard 一起擴散的圓圈
  hazardRing(h) {
    if (!h.mesh) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff3d6e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      mat.userData.outlineParameters = { visible: false };
      h.mesh = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), mat);
      h.mesh.rotation.x = -Math.PI / 2;
      this.scene.add(h.mesh);
    }
    h.mesh.visible = h.delay <= 0;
    h.mesh.position.set(h.x, 0.1, h.z);
    h.mesh.scale.setScalar(Math.max(0.01, h.r));
  }
  dropHazard(h) { if (h.mesh) { this.scene.remove(h.mesh); h.mesh.geometry.dispose(); h.mesh.material.dispose(); h.mesh = null; } }

  flash(model, duration = 0.14) { this.flashes.push({ model, t: duration, d: duration }); }

  // 腳下光圈：玩家金色、對手桃紅
  makeHalo(color, radius) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
    mat.userData.outlineParameters = { visible: false };
    const halo = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.35, 40), mat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    this.scene.add(halo);
    return halo;
  }

  clearAll() { for (const m of this.items) this.scene.remove(m); this.items = []; }

  update(dt) {
    this.items = this.items.filter((m) => {
      const u = m.userData;
      u.life -= dt;
      if (u.gravity) u.v.y -= u.gravity * dt;
      m.position.addScaledVector(u.v, dt);
      if (u.spin) { m.rotation.x += dt * u.spin; m.rotation.y += dt * u.spin * 0.7; }
      const k = Math.max(0, u.life / u.max);
      if (u.grow) m.scale.setScalar(1 + (1 - k) * u.grow);
      else if (!u.pulse) m.scale.setScalar(Math.max(0.01, k * 1.4));
      if (u.fade) m.material.opacity = k * 0.9;
      if (u.pulse) m.material.opacity = 0.25 + 0.25 * Math.abs(Math.sin(u.life * 14));
      if (u.life <= 0) { this.scene.remove(m); if (u.fade || u.fadeMat) m.material.dispose(); if (u.ownGeo) m.geometry.dispose(); return false; }
      return true;
    });
    this.flashes = this.flashes.filter((f) => {
      f.t -= dt;
      const v = Math.max(0, f.t / f.d);
      for (const mat of f.model.userData.materials) mat.emissive?.setScalar(v * 0.9);
      return f.t > 0;
    });
  }
}
