import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ENEMIES, ANIMALS } from '../data/survivor.js';

// 小怪群：每種小怪一個 InstancedMesh，上百隻也只要幾次繪製（手機效能關鍵）
// 外觀是積木小獸：身體、頭、尾巴、四隻腳合成一個幾何，用頂點顏色上色

function part(geo, color, x, y, z, rx = 0, rz = 0) {
  geo.rotateX(rx); geo.rotateZ(rz); geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color), arr = [];
  for (let i = 0; i < g.attributes.position.count; i++) arr.push(c.r, c.g, c.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(n)) g.deleteAttribute(n);
  return g;
}

function buildGeometry(kind, color) {
  const c = new THREE.Color(color), dark = c.clone().multiplyScalar(0.55).getHex(), light = c.clone().lerp(new THREE.Color(0xffffff), 0.45).getHex();
  const parts = [];
  if (kind === 'raptorling') { // 細長、兩腳、往前傾
    parts.push(part(new THREE.BoxGeometry(0.7, 0.35, 0.32), color, 0, 0.55, 0));
    parts.push(part(new THREE.BoxGeometry(0.34, 0.26, 0.26), color, 0.45, 0.72, 0));
    parts.push(part(new THREE.BoxGeometry(0.08, 0.08, 0.06), 0xffd36b, 0.55, 0.78, 0.13));
    parts.push(part(new THREE.BoxGeometry(0.6, 0.14, 0.14), dark, -0.55, 0.6, 0, 0, 0.15));
    for (const s of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.1, 0.42, 0.1), dark, 0, 0.22, s * 0.12));
  } else if (kind === 'shellbeast') { // 圓滾滾的甲殼
    parts.push(part(new THREE.DodecahedronGeometry(0.62, 0), color, 0, 0.6, 0));
    parts.push(part(new THREE.BoxGeometry(0.4, 0.3, 0.42), dark, 0.62, 0.42, 0));
    for (let i = 0; i < 3; i++) parts.push(part(new THREE.ConeGeometry(0.12, 0.3, 4), light, -0.2 + i * 0.2, 1.15, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.16, 0.3, 0.16), dark, sx * 0.3, 0.15, sz * 0.32));
  } else { // hornlet 小角龍
    parts.push(part(new THREE.BoxGeometry(0.85, 0.5, 0.55), color, 0, 0.55, 0));
    parts.push(part(new THREE.BoxGeometry(0.4, 0.38, 0.42), color, 0.55, 0.55, 0));
    parts.push(part(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 6), light, 0.38, 0.82, 0, 0, Math.PI / 2 - 0.6));
    parts.push(part(new THREE.ConeGeometry(0.06, 0.4, 4), 0xefe3c4, 0.82, 0.7, 0, 0, -1.2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.14, 0.3, 0.14), dark, sx * 0.28, 0.15, sz * 0.2));
  }
  return mergeGeometries(parts);
}

// 地上獸群的動物（真實大小直接做在幾何裡，不再縮放）。x＝前方
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const legs4 = (parts, color, x, z, h, w = 0.16) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(part(B(w, h, w), color, sx * x, h / 2, sz * z));
};
function buildAnimal(kind, color) {
  const c = new THREE.Color(color), dark = c.clone().multiplyScalar(0.55).getHex(), light = c.clone().lerp(new THREE.Color(0xffffff), 0.45).getHex();
  const ivory = 0xf2e8cf, eye = 0x111111, parts = [];
  if (kind === 'mammoth') { // 長毛象：高大、長毛、彎象牙、長鼻
    parts.push(part(B(2.0, 1.4, 1.35), color, 0, 1.6, 0));
    parts.push(part(B(1.9, 0.45, 1.45), dark, 0, 0.95, 0)); // 垂下的長毛
    parts.push(part(B(0.6, 0.5, 1.0), dark, 0.2, 2.35, 0)); // 背上的肩峰
    parts.push(part(B(0.75, 0.85, 0.85), color, 1.25, 1.85, 0));
    parts.push(part(B(0.22, 0.9, 0.22), dark, 1.6, 1.25, 0, 0, 0.2)); // 鼻子
    for (const s of [-1, 1]) {
      parts.push(part(new THREE.ConeGeometry(0.09, 1.1, 5), ivory, 1.75, 1.35, s * 0.3, s * 0.3, -2.1)); // 象牙往前上彎
      parts.push(part(B(0.08, 0.08, 0.04), eye, 1.55, 2.0, s * 0.43));
      parts.push(part(B(0.12, 0.5, 0.4), dark, 1.05, 2.0, s * 0.48)); // 耳朵
    }
    legs4(parts, dark, 0.7, 0.45, 1.0, 0.36);
  } else if (kind === 'smilodon') { // 劍齒虎：壯、長劍齒、短尾
    parts.push(part(B(1.2, 0.55, 0.5), color, 0, 0.75, 0));
    parts.push(part(B(0.5, 0.42, 0.45), color, 0.75, 0.9, 0));
    parts.push(part(B(0.24, 0.2, 0.36), light, 1.02, 0.82, 0));
    for (const s of [-1, 1]) {
      parts.push(part(new THREE.ConeGeometry(0.045, 0.38, 4), ivory, 1.02, 0.6, s * 0.1, Math.PI));
      parts.push(part(new THREE.ConeGeometry(0.08, 0.16, 4), color, 0.62, 1.15, s * 0.16));
      parts.push(part(B(0.06, 0.06, 0.04), 0xffd23f, 0.98, 0.98, s * 0.2));
    }
    parts.push(part(B(0.3, 0.1, 0.1), color, -0.7, 0.85, 0, 0, 0.4));
    for (let i = 0; i < 3; i++) parts.push(part(B(0.08, 0.3, 0.52), dark, -0.3 + i * 0.25, 0.85, 0)); // 條紋
    legs4(parts, color, 0.42, 0.17, 0.5, 0.16);
  } else if (kind === 'direwolf') { // 恐狼：灰、尖耳、鬃毛、翹尾
    parts.push(part(B(1.0, 0.42, 0.38), color, 0, 0.68, 0));
    parts.push(part(B(0.42, 0.55, 0.5), dark, 0.42, 0.78, 0)); // 鬃毛
    parts.push(part(B(0.36, 0.32, 0.32), color, 0.72, 0.9, 0));
    parts.push(part(B(0.3, 0.16, 0.2), light, 0.95, 0.84, 0));
    for (const s of [-1, 1]) {
      parts.push(part(new THREE.ConeGeometry(0.07, 0.2, 4), dark, 0.66, 1.12, s * 0.1));
      parts.push(part(B(0.05, 0.05, 0.04), 0xffd23f, 0.86, 0.96, s * 0.15));
    }
    parts.push(part(B(0.55, 0.13, 0.13), dark, -0.68, 0.85, 0, 0, -0.6));
    legs4(parts, dark, 0.36, 0.13, 0.48, 0.12);
  } else if (kind === 'glyptodon') { // 雕齒獸：巨大圓殼、尾錘
    const dome = new THREE.SphereGeometry(1.0, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1.1, 0.95, 0.95);
    parts.push(part(dome, color, 0, 0.35, 0));
    parts.push(part(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 8), dark, 0, 0.38, 0));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push(part(B(0.22, 0.22, 0.22), light, Math.cos(a) * 0.55, 1.05, Math.sin(a) * 0.5)); }
    parts.push(part(B(0.4, 0.32, 0.36), dark, 1.15, 0.45, 0));
    parts.push(part(B(0.7, 0.18, 0.18), dark, -1.3, 0.4, 0));
    parts.push(part(new THREE.DodecahedronGeometry(0.22, 0), light, -1.7, 0.42, 0));
    legs4(parts, dark, 0.6, 0.5, 0.38, 0.24);
  } else if (kind === 'crocodile') { // 鱷魚：長、低、背上一排鱗、長嘴
    parts.push(part(B(1.6, 0.32, 0.62), color, 0, 0.3, 0));
    parts.push(part(B(0.9, 0.2, 0.36), color, 1.15, 0.28, 0));
    parts.push(part(B(0.85, 0.1, 0.34), light, 1.15, 0.16, 0));
    for (const s of [-1, 1]) parts.push(part(B(0.1, 0.12, 0.08), 0xffd23f, 0.85, 0.46, s * 0.14));
    for (let i = 0; i < 4; i++) parts.push(part(B(0.5 - i * 0.07, 0.22 - i * 0.03, 0.42 - i * 0.08), color, -1.05 - i * 0.42, 0.26, 0));
    for (let i = 0; i < 8; i++) parts.push(part(new THREE.ConeGeometry(0.07, 0.16, 4), dark, 0.6 - i * 0.32, 0.52 - Math.max(0, i - 4) * 0.04, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(part(B(0.16, 0.22, 0.16), dark, sx * 0.55, 0.11, sz * 0.4));
  } else if (kind === 'porcupine') { // 豪豬：圓身、滿背長刺
    parts.push(part(new THREE.DodecahedronGeometry(0.42, 0), color, 0, 0.42, 0));
    parts.push(part(B(0.26, 0.22, 0.24), dark, 0.42, 0.3, 0));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, tilt = 0.5 + (i % 3) * 0.25;
      parts.push(part(new THREE.ConeGeometry(0.04, 0.6, 3), i % 2 ? ivory : 0x2a2018, -0.1 + Math.cos(a) * 0.15, 0.7, Math.sin(a) * 0.25, Math.sin(a) * tilt, 0.6 + Math.cos(a) * 0.4));
    }
    legs4(parts, dark, 0.2, 0.18, 0.18, 0.1);
  } else { // 獵豹：細長、長腿、長尾、斑點
    parts.push(part(B(1.15, 0.36, 0.32), color, 0, 0.82, 0));
    parts.push(part(B(0.3, 0.26, 0.26), color, 0.7, 0.95, 0));
    parts.push(part(B(0.14, 0.12, 0.2), light, 0.88, 0.9, 0));
    for (const s of [-1, 1]) parts.push(part(B(0.04, 0.16, 0.03), 0x1a1208, 0.83, 0.9, s * 0.1)); // 淚痕
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) parts.push(part(B(0.08, 0.08, 0.02), 0x2a1d12, -0.45 + i * 0.18, 0.8 + (i % 2) * 0.1, s * 0.17));
    parts.push(part(B(0.75, 0.08, 0.08), color, -0.85, 0.75, 0, 0, 0.35));
    legs4(parts, color, 0.42, 0.11, 0.64, 0.09);
  }
  return mergeGeometries(parts);
}

export class Swarm {
  constructor(scene, capacity) {
    this.meshes = {};
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.white = new THREE.Color(0xffffff);
    this.base = new THREE.Color(1, 1, 1);
    this.stunTint = new THREE.Color(0.6, 0.7, 1.4);
    for (const [kind, def] of Object.entries(ENEMIES)) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
      mat.userData.outlineParameters = { visible: false };
      const mesh = new THREE.InstancedMesh(buildGeometry(kind, def.color), mat, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.setColorAt(0, this.base);
      scene.add(mesh);
      this.meshes[kind] = mesh;
    }
    for (const [kind, def] of Object.entries(ANIMALS)) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
      mat.userData.outlineParameters = { visible: false };
      const mesh = new THREE.InstancedMesh(buildAnimal(kind, def.color), mat, 24);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.setColorAt(0, this.base);
      scene.add(mesh);
      this.meshes[kind] = mesh;
    }
    this.angryTint = new THREE.Color(1.35, 0.85, 0.85);
  }

  update(enemies, t) {
    const counts = {};
    for (const kind of Object.keys(this.meshes)) counts[kind] = 0;
    for (const e of enemies) {
      const mesh = this.meshes[e.kind];
      if (!mesh || counts[e.kind] >= mesh.instanceMatrix.count) continue;
      const i = counts[e.kind]++;
      const calm = e.herd && !e.herd.angry;
      const hop = e.stun > 0 || (calm && e.grazing) ? 0 : Math.abs(Math.sin(t * (calm ? 6 : 12) + e.id)) * (calm ? 0.05 : 0.12);
      const sc = (e.animal ? 1 : ENEMIES[e.kind].radius / 0.6) * (1 + (e.flash > 0 ? 0.15 : 0));
      this.v.set(e.x, hop, e.z);
      this.q.setFromAxisAngle(this.up, -e.facing);
      this.s.set(sc, sc, sc);
      this.m.compose(this.v, this.q, this.s);
      mesh.setMatrixAt(i, this.m);
      mesh.setColorAt(i, e.flash > 0 ? this.white : e.stun > 0 ? this.stunTint : e.herd?.angry ? this.angryTint : this.base);
    }
    for (const [kind, mesh] of Object.entries(this.meshes)) {
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  clear() { for (const mesh of Object.values(this.meshes)) mesh.count = 0; }
}

// 基因：發光的小晶體
export class Gems {
  constructor(scene, capacity = 300) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x5cffb0 });
    mat.userData.outlineParameters = { visible: false };
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.22, 0), mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    this.e = new THREE.Euler();
  }

  update(gems, t) {
    const n = Math.min(gems.length, this.mesh.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      const g = gems[i];
      this.v.set(g.x, 0.45 + Math.sin(t * 4 + i) * 0.1, g.z);
      this.q.setFromEuler(this.e.set(0, t * 3 + i, 0));
      const sc = g.xp >= 3 ? 1.5 : 1;
      this.s.set(sc, sc, sc);
      this.m.compose(this.v, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() { this.mesh.count = 0; }
}

// ---- 第二批：友軍小迅猛龍、尖刺、地裂、碎塊（全部 InstancedMesh，繪製次數低）----
function instanced(scene, geo, mat, cap, shadow = false) {
  mat.userData.outlineParameters = { visible: false };
  const m = new THREE.InstancedMesh(geo, mat, cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.castShadow = shadow;
  m.count = 0;
  scene.add(m);
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0);

export class Allies {
  constructor(scene) {
    this.mesh = instanced(scene, buildGeometry('raptorling', 0xffc04a), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: 0x332200 }), 12, true);
  }
  update(minions, t) {
    minions.forEach((m, i) => {
      const hop = m.moving ? Math.abs(Math.sin(t * 16 + i)) * 0.18 : 0;
      const sc = (m.big ? 1.25 : 0.95) * (m.biteT > 0 ? 1.15 : 1);
      _v.set(m.x, hop, m.z); _q.setFromAxisAngle(_up, -m.facing); _s.set(sc, sc, sc);
      this.mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
    });
    this.mesh.count = minions.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.mesh.count = 0; }
}

export class Spikes {
  constructor(scene) {
    const g = new THREE.ConeGeometry(0.12, 0.7, 4); g.rotateZ(-Math.PI / 2);
    this.mesh = instanced(scene, g, new THREE.MeshBasicMaterial({ color: 0xfff1c4 }), 160);
  }
  update(projectiles) {
    const n = Math.min(projectiles.length, 160);
    for (let i = 0; i < n; i++) {
      const p = projectiles[i];
      _v.set(p.x, 0.8, p.z); _q.setFromEuler(_e.set(0, -p.dir, 0)); _s.set(1, 1, 1);
      this.mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.mesh.count = 0; }
}

// 地裂：鋸齒狀發光裂縫
export class Cracks {
  constructor(scene) {
    const pts = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.45 : 1; pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts)); g.rotateX(-Math.PI / 2);
    this.mesh = instanced(scene, g, new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), 48);
  }
  update(traps, t) {
    traps.forEach((tr, i) => {
      const k = Math.min(1, tr.life / 0.5, (tr.max - tr.life) / 0.15);
      _v.set(tr.x, 0.07, tr.z); _q.setFromEuler(_e.set(0, i * 1.3 + Math.sin(t * 3 + i) * 0.1, 0));
      const sc = tr.r * k * (1 + Math.sin(t * 8 + i) * 0.05);
      _s.set(sc, 1, sc);
      this.mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
    });
    this.mesh.count = traps.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.mesh.count = 0; }
}

// 碎塊：怪被打死時噴飛（重擊噴更遠）
export class Gibs {
  constructor(scene, cap = 360) {
    this.cap = cap;
    this.mesh = instanced(scene, new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshStandardMaterial({ flatShading: true }), cap, false);
    this.list = [];
    this.c = new THREE.Color();
  }
  spawn(x, z, color, dir, heavy) {
    const n = heavy ? 9 : 5, power = heavy ? 11 : 5;
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.cap) this.list.shift();
      const a = dir + (Math.random() - 0.5) * (heavy ? 1.2 : 3);
      const sp = power * (0.5 + Math.random());
      this.list.push({ x, y: 0.6, z, vx: Math.cos(a) * sp, vy: 3 + Math.random() * (heavy ? 9 : 5), vz: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.4, rx: Math.random() * 6, ry: Math.random() * 6, color, s: 0.6 + Math.random() * 0.8 });
    }
  }
  update(dt) {
    this.list = this.list.filter((g) => {
      g.life -= dt; g.vy -= 26 * dt;
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      if (g.y < 0.1) { g.y = 0.1; g.vy *= -0.3; g.vx *= 0.6; g.vz *= 0.6; }
      g.rx += dt * 9; g.ry += dt * 7;
      return g.life > 0;
    });
    this.list.forEach((g, i) => {
      _v.set(g.x, g.y, g.z); _q.setFromEuler(_e.set(g.rx, g.ry, 0));
      const sc = g.s * Math.min(1, g.life * 3); _s.set(sc, sc, sc);
      this.mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
      this.mesh.setColorAt(i, this.c.setHex(g.color));
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list = []; this.mesh.count = 0; }
}

// 利爪旋風：繞著玩家轉的一圈爪刃
export class ClawRing {
  constructor(scene) {
    const parts = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.ConeGeometry(0.1, 0.7, 4); g.rotateX(Math.PI / 2); g.rotateY((i / 8) * Math.PI * 2);
      const a = (i / 8) * Math.PI * 2; g.translate(Math.cos(a), 0, Math.sin(a));
      parts.push(g.toNonIndexed());
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.userData.outlineParameters = { visible: false };
    this.mesh = new THREE.Mesh(mergeGeometries(parts), mat);
    const ringMat = mat.clone(); ringMat.opacity = 0.25; ringMat.userData.outlineParameters = { visible: false };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), ringMat);
    this.mesh.visible = this.ring.visible = false;
    scene.add(this.mesh, this.ring);
  }
  update(aura, p, t) {
    const on = !!aura;
    this.mesh.visible = this.ring.visible = on;
    if (!on) return;
    this.mesh.position.set(p.x, 0.7, p.z);
    this.mesh.rotation.y = -t * (aura.id === 'galeClaw' ? 9 : 6);
    this.mesh.scale.setScalar(aura.area);
    this.ring.position.set(p.x, 0.06, p.z);
    this.ring.scale.setScalar(aura.area);
  }
  hide() { this.mesh.visible = this.ring.visible = false; }
}
