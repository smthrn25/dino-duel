import * as THREE from 'three';
import { mergeChildren } from './merge.js';

// 細胞階段：顯微鏡下的水滴（開發者選定）；水生階段：淺海珊瑚礁（開發者選定）
// 每個世界自成一組（root），切換階段時整組顯示／隱藏；有自己的光、霧、背景色

const noOutline = (m) => { m.userData.outlineParameters = { visible: false }; return m; };
const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.8, ...extra });

// 半徑方向漸層的圓盤（頂點顏色）
function gradientDisc(r, inner, outer, segs = 48) {
  const g = new THREE.CircleGeometry(r, segs, 0, Math.PI * 2);
  const a = new THREE.Color(inner), b = new THREE.Color(outer), cols = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)) / r);
    cols.push(...a.clone().lerp(b, t ** 1.6).toArray());
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.rotateX(-Math.PI / 2);
  return g;
}

function drifting(count, spread, height, color, size, opacity) {
  const pos = new Float32Array(count * 3), seeds = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * spread;
    pos[i * 3] = Math.cos(a) * d; pos[i * 3 + 1] = 0.3 + Math.random() * height; pos[i * 3 + 2] = Math.sin(a) * d;
    seeds.push(Math.random() * 10);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false, sizeAttenuation: true }));
  pts.userData.seeds = seeds;
  return pts;
}

export function buildCellWorld(scene, { radius }) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const bg = new THREE.Color(0x0f3a3a);
  const fog = new THREE.Fog(0x0f3a3a, 30, 80);
  root.add(new THREE.HemisphereLight(0xe8fff8, 0x2a6a60, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(10, 30, 12);
  root.add(key);
  // 發光的水滴（中間亮、邊緣暗，像顯微鏡視野）
  root.add(noOutline(new THREE.Mesh(gradientDisc(radius + 14, 0x7fd6c4, 0x0c2e30, 64), new THREE.MeshBasicMaterial({ vertexColors: true }))));
  const ring = noOutline(new THREE.Mesh(new THREE.RingGeometry(radius - 0.3, radius + 0.4, 96), new THREE.MeshBasicMaterial({ color: 0x7af0d8, transparent: true, opacity: 0.6 })));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
  root.add(ring);
  // 水裡漂浮的小顆粒、淡淡的泡泡
  const motes = drifting(260, radius, 3, 0xffffff, 0.12, 0.55);
  root.add(motes);
  const bubbles = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const b = noOutline(new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 24), new THREE.MeshBasicMaterial({ color: 0xbffff0, transparent: true, opacity: 0.25 })));
    const a = Math.random() * Math.PI * 2, d = Math.random() * radius;
    b.position.set(Math.cos(a) * d, 0.04, Math.sin(a) * d); b.rotation.x = -Math.PI / 2;
    b.scale.setScalar(0.6 + Math.random() * 2.2);
    bubbles.add(b);
  }
  root.add(bubbles);
  const update = (t) => {
    const p = motes.geometry.attributes.position, s = motes.userData.seeds;
    for (let i = 0; i < s.length; i++) p.setY(i, 0.3 + ((Math.sin(t * 0.4 + s[i]) + 1) * 1.5));
    p.needsUpdate = true;
    motes.rotation.y = t * 0.01;
  };
  return { root, fog, bg, update };
}

export function buildReefWorld(scene, { radius }) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const bg = new THREE.Color(0x1f8fc4);
  const fog = new THREE.Fog(0x2a9fd0, 26, 75);
  root.add(new THREE.HemisphereLight(0xcff4ff, 0x2a6f8a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff2c8, 1.6);
  sun.position.set(-8, 30, 10);
  root.add(sun);
  // 沙地
  root.add(noOutline(new THREE.Mesh(gradientDisc(radius + 30, 0x7ec8c4, 0x1a6fa8, 64), new THREE.MeshBasicMaterial({ vertexColors: true }))));
  const statics = new THREE.Group();
  const mats = new Map();
  const shared = (c) => { if (!mats.has(c)) mats.set(c, flat(c)); return mats.get(c); };
  const add = (geo, c, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, shared(c)); m.position.set(x, y, z); m.rotation.y = ry; statics.add(m); return m; };
  const corals = [0xff7a9a, 0xff9f4a, 0xb57aff, 0xffd34a, 0x4ae0c0, 0xff5a5a];
  // 珊瑚叢：圍著邊緣一圈，場內零星幾叢
  for (let i = 0; i < 70; i++) {
    const edge = i < 48;
    const a = edge ? (i / 48) * Math.PI * 2 + Math.random() * 0.1 : Math.random() * Math.PI * 2;
    const d = edge ? radius + 1 + Math.random() * 6 : 6 + Math.random() * (radius - 10);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, c = corals[i % corals.length], k = edge ? 1 + Math.random() : 0.5 + Math.random() * 0.4;
    const type = i % 4;
    if (type === 0) for (let j = 0; j < 4; j++) add(new THREE.CylinderGeometry(0.12 * k, 0.2 * k, (1.2 + j * 0.3) * k, 5), c, x + (j - 1.5) * 0.3 * k, (0.6 + j * 0.15) * k, z + ((j * 7) % 3 - 1) * 0.25 * k).rotation.z = (j - 1.5) * 0.3;
    else if (type === 1) add(new THREE.DodecahedronGeometry(0.8 * k, 0), c, x, 0.4 * k, z).scale.set(1.2, 0.7, 1);
    else if (type === 2) for (let j = 0; j < 3; j++) add(new THREE.ConeGeometry(0.35 * k, (1.4 + j * 0.4) * k, 5), c, x + (j - 1) * 0.5 * k, (0.7 + j * 0.2) * k, z);
    else add(new THREE.CylinderGeometry(1.0 * k, 0.6 * k, 0.25 * k, 7), c, x, 0.8 * k, z).rotation.x = 0.2;
  }
  // 海草
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * (radius - 4);
    add(new THREE.BoxGeometry(0.12, 1.2 + Math.random(), 0.04), i % 2 ? 0x3a9a5a : 0x5ab86a, Math.cos(a) * d, 0.6, Math.sin(a) * d, Math.random() * 3);
  }
  // 岩石
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * (radius - 10);
    add(new THREE.DodecahedronGeometry(0.6 + Math.random() * 0.8, 0), 0x7f8a96, Math.cos(a) * d, 0.3, Math.sin(a) * d).scale.y = 0.6;
  }
  root.add(mergeChildren(statics));
  // 陽光光斑（會飄動）
  const caustics = [];
  const cMat = noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false }));
  for (let i = 0; i < 40; i++) {
    const m = noOutline(new THREE.Mesh(new THREE.CircleGeometry(1, 6), cMat));
    m.rotation.x = -Math.PI / 2;
    const a = Math.random() * Math.PI * 2, d = Math.random() * radius;
    m.userData.base = [Math.cos(a) * d, Math.sin(a) * d, Math.random() * 10, 0.5 + Math.random() * 1.2];
    root.add(m); caustics.push(m);
  }
  const bubbles = drifting(120, radius, 10, 0xe8fbff, 0.18, 0.6);
  root.add(bubbles);
  // 沙灘：打倒滄龍後才出現在南邊（游過去就上岸）
  const beach = new THREE.Group();
  beach.visible = false;
  const sand = noOutline(new THREE.Mesh(new THREE.PlaneGeometry(26, 26), flat(0xf0dca0)));
  sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.06, radius + 13);
  const wet = noOutline(new THREE.Mesh(new THREE.PlaneGeometry(26, 3), flat(0xd8c088)));
  wet.rotation.x = -Math.PI / 2; wet.position.set(0, 0.07, radius + 1.5);
  const foam = noOutline(new THREE.Mesh(new THREE.PlaneGeometry(26, 0.8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.08, radius);
  beach.add(sand, wet, foam);
  for (let i = 0; i < 4; i++) { // 沙灘上幾棵棕櫚
    const x = (i % 2 ? 1 : -1) * (6 + (i > 1 ? 3 : 0)), z = radius + 6 + i * 2;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 4.5, 6), flat(0x9a7a50)); tr.position.set(x, 2.25, z); beach.add(tr);
    for (let k = 0; k < 5; k++) { const fr = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.5), flat(0x4f9e44)); fr.position.set(x + Math.cos(k * 1.26) * 0.9, 4.5, z + Math.sin(k * 1.26) * 0.9); fr.rotation.set(0, -k * 1.26, -0.35); beach.add(fr); }
  }
  root.add(beach);
  const showBeach = (on) => { beach.visible = on; };
  const update = (t) => {
    for (const m of caustics) {
      const [x, z, s, k] = m.userData.base;
      m.position.set(x + Math.sin(t * 0.5 + s) * 1.5, 0.05, z + Math.cos(t * 0.4 + s) * 1.5);
      m.scale.setScalar(k * (0.8 + Math.sin(t * 1.3 + s) * 0.2));
    }
    const p = bubbles.geometry.attributes.position, sd = bubbles.userData.seeds;
    for (let i = 0; i < sd.length; i++) p.setY(i, 0.3 + ((t * 0.8 + sd[i]) % 10));
    p.needsUpdate = true;
  };
  return { root, fog, bg, update, showBeach };
}
