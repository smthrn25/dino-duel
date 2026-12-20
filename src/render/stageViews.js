import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL, CELL_TRAITS, SEA_CREATURES } from '../data/stages.js';
import { taper } from '../models/kit.js';

// 細胞／水生階段的畫面：只讀 run 的資料來畫（邏輯在 game/cell.js、game/aqua.js）
const noOutline = (m) => { m.userData.outlineParameters = { visible: false }; return m; };
const std = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.6, ...extra });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

function part(geo, color, x, y, z, rx = 0, rz = 0, ry = 0) {
  geo.rotateX(rx); geo.rotateZ(rz); geo.rotateY(ry); geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color), arr = [];
  for (let i = 0; i < g.attributes.position.count; i++) arr.push(c.r, c.g, c.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(n)) g.deleteAttribute(n);
  return g;
}
function instanced(scene, geo, mat, cap) {
  const m = new THREE.InstancedMesh(geo, mat, cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false; m.count = 0;
  m.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(m);
  return m;
}

// ---- 細胞模型（半徑 1，外面再縮放）：半透明細胞膜＋細胞核＋特徵部位 ----
export function buildCell(traits = {}, color = 0x6affc8) {
  const g = new THREE.Group();
  const membrane = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), std(color, { transparent: true, opacity: 0.62, roughness: 0.3 }));
  membrane.scale.set(1, 0.6, 1);
  g.add(membrane);
  const nucleus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), std(0x2a6a7a));
  nucleus.position.set(-0.1, 0.12, 0.05);
  g.add(nucleus);
  for (let i = 0; i < 5; i++) { // 胞器小點
    const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), std(0xfff4b0));
    o.position.set(Math.cos(i * 1.3) * 0.6, 0.15, Math.sin(i * 1.3) * 0.55); g.add(o);
  }
  const parts = {};
  if (traits.flagellum) { // 鞭毛：後面一條會擺動的長尾巴
    parts.flag = [];
    let parent = g, px = -0.95;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group(); seg.position.set(px, 0, 0); parent.add(seg);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07 - i * 0.008, 0.08 - i * 0.008, 0.38, 5), std(0xffd36b));
      m.rotation.z = Math.PI / 2; m.position.x = -0.19; seg.add(m);
      parts.flag.push(seg); parent = seg; px = -0.38;
    }
  }
  if (traits.spikeShell) for (let i = 0; i < 12; i++) { // 刺殼：一圈尖刺
    const a = (i / 12) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 4), std(0xff6a8a));
    s.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05); s.rotation.set(0, -a, -Math.PI / 2); g.add(s);
  }
  if (traits.chloroplast) for (let i = 0; i < 6; i++) { // 葉綠素：綠色小橢圓
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), std(0x3ad04a));
    c.scale.set(1.6, 0.6, 1); c.position.set(Math.cos(i * 1.05 + 0.4) * 0.55, 0.22, Math.sin(i * 1.05 + 0.4) * 0.5); g.add(c);
  }
  if (traits.sucker) { // 吸盤口：前面一圈紫色口
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 6, 12), std(0xb08cff));
    m.position.set(0.95, 0.05, 0); m.rotation.y = Math.PI / 2; g.add(m);
  }
  g.userData.parts = parts;
  g.userData.membrane = membrane;
  return g;
}

export class CellView {
  constructor(scene) {
    this.scene = scene;
    this.player = null; this.playerKey = '';
    this.foodMesh = instanced(scene, new THREE.OctahedronGeometry(1, 0), noOutline(new THREE.MeshBasicMaterial({ color: 0xfff27a })), 200);
    const blob = new THREE.IcosahedronGeometry(1, 1); blob.scale(1, 0.6, 1);
    this.cellMesh = instanced(scene, blob, new THREE.MeshStandardMaterial({ flatShading: true, transparent: true, opacity: 0.7, roughness: 0.4 }), 80);
    this.coreMesh = instanced(scene, new THREE.DodecahedronGeometry(0.4, 0), new THREE.MeshStandardMaterial({ flatShading: true }), 80);
    this.traitCells = new Map(); // id → model
    this.edible = new THREE.Color(0x7affa0); this.danger = new THREE.Color(0xff5a6a); this.even = new THREE.Color(0xffd36b);
  }
  syncPlayer(run) {
    const traits = {}; for (const id of [...Object.keys(run.owned), ...run.gained]) traits[id] = true;
    const key = Object.keys(traits).sort().join(',');
    if (this.player && key === this.playerKey) return;
    if (this.player) this.scene.remove(this.player);
    this.player = buildCell(traits); this.playerKey = key;
    this.scene.add(this.player);
  }
  update(run, t) {
    this.syncPlayer(run);
    const p = run.player, pm = this.player;
    pm.position.set(p.x, p.r * 0.6, p.z);
    pm.rotation.y = -p.facing;
    const wob = 1 + Math.sin(t * 6) * 0.04;
    pm.scale.set(p.r * wob, p.r, p.r / wob);
    if (pm.userData.parts.flag) pm.userData.parts.flag.forEach((s, i) => { s.rotation.y = Math.sin(t * 14 - i * 0.8) * 0.45; });
    pm.userData.membrane.material.emissive?.setScalar(p.immune > 0 ? 0.5 : 0);
    // 養分
    run.food.forEach((f, i) => {
      _v.set(f.x, 0.25 + Math.sin(t * 3 + f.seed) * 0.08, f.z); _q.setFromAxisAngle(_up, t + f.seed); _s.setScalar(f.r);
      this.foodMesh.setMatrixAt(i, _m.compose(_v, _q, _s));
    });
    this.foodMesh.count = Math.min(run.food.length, 200); this.foodMesh.instanceMatrix.needsUpdate = true;
    // 一般細胞：綠＝吃得掉、紅＝會吃你、黃＝差不多大
    let n = 0;
    const seen = new Set();
    for (const c of run.cells) {
      if (c.trait) { seen.add(c.id); this.traitCell(c, t); continue; }
      if (n >= 80) continue;
      const wob2 = 1 + Math.sin(t * 4 + c.id) * 0.05;
      _v.set(c.x, c.r * 0.6, c.z); _q.setFromAxisAngle(_up, c.id); _s.set(c.r * wob2, c.r, c.r / wob2);
      this.cellMesh.setMatrixAt(n, _m.compose(_v, _q, _s));
      const col = p.r > c.r * CELL.edge ? this.edible : c.r > p.r * CELL.edge ? this.danger : this.even;
      this.cellMesh.setColorAt(n, _c.copy(col).multiplyScalar(c.stun > 0 ? 0.5 : 1));
      _v.y = c.r * 0.7; _s.setScalar(c.r);
      this.coreMesh.setMatrixAt(n, _m.compose(_v, _q, _s));
      this.coreMesh.setColorAt(n, _c.copy(col).multiplyScalar(0.45));
      n++;
    }
    for (const m of [this.cellMesh, this.coreMesh]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const [id, m] of this.traitCells) if (!seen.has(id)) { this.scene.remove(m); this.traitCells.delete(id); }
  }
  // 特殊細胞：長著那個特徵的部位，外面一圈會閃的光環
  traitCell(c, t) {
    let m = this.traitCells.get(c.id);
    if (!m) {
      m = buildCell({ [c.trait]: true }, CELL_TRAITS[c.trait].color);
      const halo = noOutline(new THREE.Mesh(new THREE.RingGeometry(1.25, 1.45, 32), new THREE.MeshBasicMaterial({ color: CELL_TRAITS[c.trait].color, transparent: true, opacity: 0.7 })));
      halo.rotation.x = -Math.PI / 2; m.add(halo); m.userData.halo = halo;
      this.scene.add(m); this.traitCells.set(c.id, m);
    }
    m.position.set(c.x, c.r * 0.6, c.z); m.scale.setScalar(c.r);
    m.rotation.y = t * 0.8;
    m.userData.halo.material.opacity = 0.4 + Math.sin(t * 6) * 0.3;
    if (m.userData.parts.flag) m.userData.parts.flag.forEach((s, i) => { s.rotation.y = Math.sin(t * 14 - i * 0.8) * 0.45; });
  }
  clear() {
    if (this.player) this.scene.remove(this.player);
    this.player = null; this.playerKey = '';
    for (const m of this.traitCells.values()) this.scene.remove(m);
    this.traitCells.clear();
    this.foodMesh.count = this.cellMesh.count = this.coreMesh.count = 0;
  }
}

// ---- 水生：古生代生物（半徑 1 的幾何，再乘 def.r）----
function creatureGeometry(kind, color) {
  const c = new THREE.Color(color), dark = c.clone().multiplyScalar(0.6).getHex(), light = c.clone().lerp(new THREE.Color(0xffffff), 0.4).getHex();
  const P = [];
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  if (kind === 'trilobite') { // 三葉蟲：扁扁的橢圓、一節一節
    P.push(part(B(0.5, 0.3, 1.3), light, 0.75, 0.2, 0));
    for (let i = 0; i < 6; i++) P.push(part(B(0.22, 0.28, 1.5 - i * 0.12), i % 2 ? color : dark, 0.35 - i * 0.24, 0.2, 0));
    P.push(part(B(0.12, 0.36, 0.3), dark, 0, 0.32, 0)); // 中軸
    for (const s of [-1, 1]) P.push(part(B(0.1, 0.1, 0.1), 0x111111, 0.85, 0.38, s * 0.3));
  } else if (kind === 'fish') { // 古魚：紡錘形、尾鰭
    P.push(part(taper(1.6, 0.6, 0.45, 0.5, 0.5).rotateY(Math.PI), color, 0, 0.5, 0));
    P.push(part(new THREE.ConeGeometry(0.4, 0.6, 3), light, -0.95, 0.5, 0, 0, Math.PI / 2));
    P.push(part(B(0.1, 0.1, 0.5), 0x111111, 0.55, 0.6, 0));
  } else if (kind === 'ammonite') { // 菊石：捲起來的殼＋觸手
    P.push(part(new THREE.TorusGeometry(0.6, 0.32, 6, 10), color, -0.1, 0.8, 0));
    P.push(part(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 8), light, -0.1, 0.8, 0, Math.PI / 2));
    for (let i = 0; i < 5; i++) P.push(part(new THREE.ConeGeometry(0.07, 0.6, 4), dark, 0.65, 0.45 + (i % 2) * 0.15, (i - 2) * 0.12, 0, -Math.PI / 2 - 0.3));
  } else if (kind === 'anomalocaris') { // 奇蝦：一節節身體、兩邊的鰭片、前面兩根大爪
    for (let i = 0; i < 7; i++) {
      P.push(part(B(0.3, 0.3, 0.6 - Math.abs(i - 2) * 0.05), i % 2 ? color : dark, 0.8 - i * 0.28, 0.5, 0));
      for (const s of [-1, 1]) P.push(part(B(0.26, 0.04, 0.5), light, 0.8 - i * 0.28, 0.45, s * 0.5, s * 0.2));
    }
    P.push(part(new THREE.ConeGeometry(0.25, 0.6, 3), light, -1.25, 0.5, 0, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
      P.push(part(B(0.6, 0.1, 0.1), 0xffb070, 1.25, 0.45, s * 0.18, 0, 0.3));
      P.push(part(B(0.1, 0.1, 0.1), 0x111111, 1.0, 0.72, s * 0.3));
    }
  } else { // 海蠍：分節身體、大划槳、尾刺
    P.push(part(B(0.7, 0.35, 0.8), dark, 0.9, 0.5, 0));
    for (let i = 0; i < 6; i++) P.push(part(B(0.3, 0.3, 0.75 - i * 0.09), i % 2 ? color : dark, 0.4 - i * 0.28, 0.48, 0));
    P.push(part(new THREE.ConeGeometry(0.1, 0.7, 4), 0x2a1a2a, -1.55, 0.5, 0, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
      P.push(part(B(0.5, 0.05, 0.3), light, 0.4, 0.42, s * 0.6, s * 0.3, 0, s * 0.5)); // 划槳
      for (let j = 0; j < 3; j++) P.push(part(B(0.06, 0.06, 0.5), dark, 0.9 - j * 0.2, 0.35, s * 0.55, s * 0.4));
      P.push(part(B(0.1, 0.1, 0.1), 0xffd36b, 1.2, 0.72, s * 0.22));
    }
  }
  return mergeGeometries(P);
}

// 玩家的魚（長約 2、半徑約 1）：鰭、尾、細胞特徵會延續成部位
export function buildFish(cell = {}) {
  const g = new THREE.Group();
  const skin = std(0x2f8f83), belly = std(0xd6e3b0), fin = std(0xffd36b), dark = std(0x1d4f48);
  const body = new THREE.Mesh(taper(1.9, 0.9, 0.8, 0.55, 0.6).rotateY(Math.PI), skin); body.position.y = 0.6; g.add(body); // 頭寬、往尾巴變窄
  const bel = new THREE.Mesh(taper(1.6, 0.2, 0.6, 0.6, 0.6).rotateY(Math.PI), belly); bel.position.set(0.05, 0.25, 0); g.add(bel);
  const tail = new THREE.Group(); tail.position.set(-0.95, 0.6, 0); g.add(tail);
  const tf = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.8, 3), cell.flagellum ? fin : dark);
  tf.rotation.z = -Math.PI / 2; tf.position.x = -0.4; tf.scale.set(0.3, 1, 1); tail.add(tf); // 尾鰭：往後變寬、平放（從上面看得到）
  if (cell.flagellum) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.04), fin); st.position.set(-0.9, 0, 0); tail.add(st); } // 鞭毛 → 長尾鰭
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 3), dark); dorsal.position.set(0, 1.15, 0); dorsal.scale.set(1.4, 1, 0.3); g.add(dorsal);
  for (const s of [-1, 1]) {
    const pf = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 3), dark); pf.position.set(0.3, 0.35, s * 0.45); pf.rotation.set(s * 1.2, 0, 0.5); g.add(pf);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.05), std(0xffd23f)); eye.position.set(0.72, 0.8, s * 0.42); g.add(eye);
    const pu = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06), std(0x111111)); pu.position.set(0.74, 0.8, s * 0.44); g.add(pu);
  }
  if (cell.spikeShell) for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 4), std(0xff6a8a)); sp.position.set(0.5 - i * 0.28, 1.05, 0); sp.rotation.z = 0.4; g.add(sp); }
  if (cell.chloroplast) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.03), std(0x3ad04a)); d.position.set(0.35 - i * 0.3, 0.65 + (i % 2) * 0.12, s * 0.38); g.add(d); }
  if (cell.sucker) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 5, 10), std(0xb08cff)); m.position.set(0.97, 0.55, 0); m.rotation.y = Math.PI / 2; g.add(m); }
  g.userData.tail = tail;
  return g;
}

// 滄龍：長身體、大嘴、四片鰭、新月形尾鰭（長約 6，半徑約 1 → 外面乘 r/1.0）
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
export function buildMosasaur() {
  const g = new THREE.Group();
  const skin = std(0x3a5f86), belly = std(0xc8d8e0), dark = std(0x22384f);
  const parts = {};
  const body = new THREE.Mesh(taper(2.6, 1.0, 1.0, 0.7, 0.75), skin); body.position.set(0.2, 0.7, 0); g.add(body);
  const bel = new THREE.Mesh(taper(2.4, 0.25, 0.8, 0.7, 0.7), belly); bel.position.set(0.25, 0.25, 0); g.add(bel);
  const head = parts.head = new THREE.Group(); head.position.set(1.5, 0.75, 0); g.add(head);
  head.add(at(new THREE.Mesh(taper(1.4, 0.55, 0.6, 0.55, 0.6), skin), 0.7, 0.08, 0));
  const jaw = parts.jaw = new THREE.Group(); jaw.position.set(0.1, -0.15, 0); head.add(jaw);
  jaw.add(at(new THREE.Mesh(taper(1.3, 0.2, 0.5, 0.6, 0.6), belly), 0.65, -0.05, 0));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), std(0xf3ead2)); t.position.set(0.35 + i * 0.2, -0.16, s * 0.22); t.rotation.x = Math.PI; head.add(t);
  }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), std(0xffd23f)); e.position.set(0.55, 0.25, s * 0.3); head.add(e); }
  parts.tail = [];
  let parent = g, px = -1.1, size = 0.85;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group(); seg.position.set(px, i === 0 ? 0.7 : 0, 0); parent.add(seg);
    seg.add(at(new THREE.Mesh(taper(0.7, size, size, 0.8, 0.8).rotateY(Math.PI), skin), -0.35, 0, 0));
    parts.tail.push(seg); parent = seg; px = -0.7; size *= 0.78;
  }
  const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.0, 3), dark); fluke.position.set(-0.6, 0.1, 0); fluke.rotation.z = Math.PI / 2 + 0.3; fluke.scale.set(1, 1, 0.25); parent.add(fluke);
  for (const [x, s] of [[0.9, -1], [0.9, 1], [-0.6, -1], [-0.6, 1]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.3), dark); f.position.set(x, 0.3, s * 0.6); f.rotation.y = s * 0.5; f.rotation.x = s * 0.3; g.add(f);
  }
  g.userData.parts = parts;
  return g;
}

export class AquaView {
  constructor(scene) {
    this.scene = scene;
    this.meshes = {};
    for (const [k, def] of Object.entries(SEA_CREATURES)) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 });
      mat.userData.outlineParameters = { visible: false };
      this.meshes[k] = instanced(scene, creatureGeometry(k, def.color), mat, 40);
    }
    this.player = null; this.boss = null; this.cellKey = null;
    this.white = new THREE.Color(1.6, 1.6, 1.6); this.base = new THREE.Color(1, 1, 1); this.edibleTint = new THREE.Color(0.85, 1.25, 0.85); this.dangerTint = new THREE.Color(1.3, 0.75, 0.75);
  }
  update(run, t, anim) {
    const p = run.player;
    if (!this.player) { this.player = buildFish(run.cell); this.scene.add(this.player); }
    const pm = this.player;
    pm.position.set(p.x, 0.3 + Math.sin(t * 2) * 0.1, p.z);
    pm.rotation.y = -p.facing;
    pm.scale.setScalar(p.r);
    pm.userData.tail.rotation.y = Math.sin(t * (p.moving ? 12 : 4)) * 0.45;
    pm.rotation.z = anim > 0 ? Math.sin(anim * Math.PI) * -0.25 : 0; // 咬的時候往前探
    pm.visible = !(p.iframes > 0 && Math.floor(t * 20) % 2 === 0);
    const counts = {};
    for (const k of Object.keys(this.meshes)) counts[k] = 0;
    for (const c of run.creatures) {
      const mesh = this.meshes[c.kind], i = counts[c.kind];
      if (i >= 40) continue;
      counts[c.kind]++;
      const swim = Math.sin(t * 5 + c.id) * 0.08;
      _v.set(c.x, 0.15 + swim, c.z); _q.setFromAxisAngle(_up, -c.facing + Math.sin(t * 6 + c.id) * 0.12); _s.setScalar(c.r * (c.flash > 0 ? 1.12 : 1));
      mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
      const tint = c.flash > 0 ? this.white : c.r <= p.r * p.eatEdge ? this.edibleTint : c.r > p.r ? this.dangerTint : this.base;
      mesh.setColorAt(i, tint);
    }
    for (const [k, mesh] of Object.entries(this.meshes)) { mesh.count = counts[k]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    // 滄龍
    const b = run.boss;
    if (b && !this.boss) { this.boss = buildMosasaur(); this.scene.add(this.boss); }
    if (!b && this.boss) { this.scene.remove(this.boss); this.boss = null; }
    if (b) {
      const bm = this.boss, P = bm.userData.parts;
      bm.position.set(b.x, 0.2, b.z); bm.rotation.y = -(b.state === 'swim' ? b.facing : b.dir); bm.scale.setScalar(b.r / 1.1);
      P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * (b.state === 'lunge' ? 14 : 5) - i * 0.7) * (0.12 + i * 0.05); });
      P.jaw.rotation.z = b.state === 'windup' ? -0.7 : b.state === 'lunge' ? -0.5 : -0.05 - Math.max(0, Math.sin(t * 2)) * 0.1;
      bm.traverse((o) => { if (o.material?.emissive) o.material.emissive.setScalar(b.flash > 0 ? 0.5 : b.state === 'windup' ? 0.15 + Math.sin(t * 30) * 0.15 : 0); });
    }
  }
  clear() {
    if (this.player) this.scene.remove(this.player);
    if (this.boss) this.scene.remove(this.boss);
    this.player = this.boss = null;
    for (const m of Object.values(this.meshes)) m.count = 0;
  }
}
