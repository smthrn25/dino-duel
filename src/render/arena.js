import * as THREE from 'three';
import { mergeChildren } from './merge.js';

// 美術方向 C：夜戰競技場
// 夜空漸層＋星星＋月亮、石牆圍場、火把（點光源＋火焰閃爍）、場內岩石與倒木
export const PALETTE = {
  skyTop: 0x0b0f2a, skyBottom: 0x3a2a5c, fog: 0x1a1838,
  ground: 0x22302a, floor: 0x7a6d60, floorRing: 0x3a332c, floorInner: 0x6e6256,
  wall: 0x3d3a48, wallTop: 0x52506a, rock: 0x4d4a5a, log: 0x4a3426,
  torchFlame: 0xffb347, torchLight: 0xff9a3c, moon: 0xdfe6ff,
  outline: 0x05060f,
};

const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85, ...extra });
const noOutline = (m) => { m.userData.outlineParameters = { visible: false }; return m; };

// radius：地圖半徑；rocks：[{x,z,r}]（碰撞也用同一份資料）
export function buildArena(scene, { radius, rocks }) {
  const P = PALETTE;
  const fog = new THREE.Fog(P.fog, 40, 110);
  scene.fog = fog;
  const world = scene; // 下面的 scene.add 都改加到 root（切換到細胞／水生階段時整組隱藏）
  scene = new THREE.Group();
  world.add(scene);

  // 夜空：頂點顏色漸層的大球
  const skyGeo = new THREE.SphereGeometry(180, 24, 12);
  const top = new THREE.Color(P.skyTop), bot = new THREE.Color(P.skyBottom), cols = [];
  for (let i = 0; i < skyGeo.attributes.position.count; i++) {
    const y = skyGeo.attributes.position.getY(i) / 180;
    cols.push(...bot.clone().lerp(top, Math.max(0, y) ** 0.6).toArray());
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  scene.add(new THREE.Mesh(skyGeo, noOutline(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }))));

  // 星星
  const starPos = [];
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.3;
    starPos.push(Math.cos(a) * Math.cos(e) * 170, Math.sin(e) * 170, Math.sin(a) * Math.cos(e) * 170);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, fog: false, sizeAttenuation: true })));
  const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), noOutline(new THREE.MeshBasicMaterial({ color: P.moon, fog: false })));
  moon.position.set(-70, 95, -120);
  scene.add(moon);

  // 光：冷色月光（主光＋陰影）＋天光
  scene.add(new THREE.HemisphereLight(0x9aa6ff, 0x2a1a30, 1.0));
  const sun = new THREE.DirectionalLight(0xb8c8ff, 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
  scene.add(sun, sun.target);

  const R = radius;
  // 不會動的物件都放進 statics，最後依材質合併（大幅減少繪製次數）
  const statics = new THREE.Group();
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; statics.add(m); return m; };
  const mats = new Map(); // 同色共用材質，合併才有效
  const flatShared = (c) => { if (!mats.has(c)) mats.set(c, flat(c)); return mats.get(c); };
  const ground = add(new THREE.Mesh(new THREE.CircleGeometry(170, 24), noOutline(flat(P.ground))), 0, 0, 0);
  ground.rotation.x = -Math.PI / 2;
  const floor = add(new THREE.Mesh(new THREE.CircleGeometry(R, 40), noOutline(flat(P.floor))), 0, 0.02, 0);
  floor.rotation.x = -Math.PI / 2;
  const ring = add(new THREE.Mesh(new THREE.RingGeometry(R - 0.8, R + 0.3, 64), noOutline(flat(P.floorRing))), 0, 0.03, 0);
  ring.rotation.x = -Math.PI / 2;
  for (const rr of [R * 0.33, R * 0.66]) { // 地上淡淡的同心圓，增加深度感
    const c = add(new THREE.Mesh(new THREE.RingGeometry(rr - 0.15, rr + 0.15, 64), noOutline(flat(P.floorInner))), 0, 0.03, 0);
    c.rotation.x = -Math.PI / 2;
  }

  // 石牆（留兩個入口缺口）
  const segs = Math.round(R * 1.4);
  for (let i = 0; i < segs; i++) {
    if (i === 0 || i === segs / 2) continue;
    const a = (i / segs) * Math.PI * 2;
    const h = 3.2 + (i % 3) * 0.5;
    const w = add(new THREE.Mesh(new THREE.BoxGeometry((2 * Math.PI * (R + 2)) / segs + 0.05, h, 1.6), flatShared(P.wall)), Math.cos(a) * (R + 2), h / 2, Math.sin(a) * (R + 2));
    w.rotation.y = -a + Math.PI / 2;
    const cap = add(new THREE.Mesh(new THREE.BoxGeometry((2 * Math.PI * (R + 2)) / segs + 0.3, 0.35, 1.9), flatShared(P.wallTop)), w.position.x, h + 0.17, w.position.z);
    cap.rotation.y = w.rotation.y;
  }

  // 火把：4 盞真的點光源（手機效能考量），其他只有火焰
  const flames = [];
  const flameMat = noOutline(new THREE.MeshBasicMaterial({ color: P.torchFlame }));
  const torches = 12;
  for (let i = 0; i < torches; i++) {
    const a = (i / torches) * Math.PI * 2 + Math.PI / torches;
    const x = Math.cos(a) * (R + 0.9), z = Math.sin(a) * (R + 0.9);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 3.4, 5), flatShared(0x2a2018)), x, 1.7, z);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.25, 0.4, 6), flatShared(0x3a2a20)), x, 3.5, z);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), flameMat);
    flame.position.set(x, 3.95, z);
    scene.add(flame);
    const light = i % 3 === 0 ? new THREE.PointLight(P.torchLight, 90, 30, 1.5) : null;
    if (light) { light.position.set(x, 4.3, z); scene.add(light); }
    flames.push({ flame, light, seed: i * 1.7 });
  }

  // 地圖上的岩石
  rocks.forEach((o, i) => {
    const r = add(new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), flatShared(P.rock)), o.x, o.r * 0.5, o.z);
    r.scale.y = 0.8; r.rotation.set(i, i * 2, 0);
  });
  // 地上零星的草叢（純裝飾，增加移動時的速度感）
  for (let i = 0; i < 70; i++) {
    const a = (i * 2.399) % (Math.PI * 2), d = 4 + ((i * 7.31) % 1) * (R - 6);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 4), flatShared(i % 2 ? 0x3d5a3a : 0x4a6a3e));
    tuft.position.set(Math.cos(a) * d, 0.3, Math.sin(a) * d);
    tuft.userData.outlineParameters = { visible: false };
    statics.add(tuft);
  }

  // 牆外的樹影（離戰場遠，不投影子）
  const trees = Math.round(R * 1.1);
  for (let i = 0; i < trees; i++) {
    const a = (i / trees) * Math.PI * 2 + 0.11, d = R + 9 + (i % 4) * 5;
    const h = 4 + (i % 3);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, h, 6), flatShared(0x2a2018));
    trunk.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d);
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5, 6), flatShared([0x1f3d33, 0x264a3c, 0x2d5544][i % 3]));
    top.position.set(Math.cos(a) * d, h + 2, Math.sin(a) * d);
    statics.add(trunk, top);
  }
  scene.add(mergeChildren(statics));

  // 每幀：火焰閃爍、陰影跟著鏡頭焦點
  const update = (t, focus) => {
    for (const f of flames) {
      const n = Math.sin(t * 11 + f.seed) * 0.5 + Math.sin(t * 17.3 + f.seed * 2) * 0.5;
      f.flame.scale.set(1 + n * 0.12, 1.1 + n * 0.25, 1 + n * 0.12);
      f.flame.rotation.y = t * 2 + f.seed;
      if (f.light) f.light.intensity = 70 + n * 14;
    }
    if (focus) {
      sun.target.position.set(focus.x, 0, focus.z);
      sun.position.set(focus.x + 20, 40, focus.z + 14);
    }
  };
  return { root: scene, fog, sun, update };
}
