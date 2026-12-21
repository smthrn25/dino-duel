import * as THREE from 'three';
import { mergeChildren } from './merge.js';

// 上岸的地圖：白天的海邊（開發者選定 2026-12-20，取代夜戰競技場）
// 南邊（畫面下方）是沙灘和海（從水生游上來的地方），其他方向是叢林；藍天、太陽、蕨類、棕櫚、岩石
export const PALETTE = {
  skyTop: 0x4fa8f0, skyBottom: 0xd8f0ff, fog: 0xcfe9ff,
  grass: 0x8dbb5c, grassDark: 0x6f9e48, sand: 0xe8d6a0, wetSand: 0xcdb983, sea: 0x2f9fd8, seaLight: 0x7fd4f0,
  rock: 0x8a8378, trunk: 0x7a5a3a, leaf: [0x3f8a3a, 0x4f9e44, 0x2f7a3a], fern: 0x5aa04a,
  outline: 0x1a1a22,
};

const flat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85, ...extra });
const noOutline = (m) => { m.userData.outlineParameters = { visible: false }; return m; };

// 半徑方向的漸層圓盤
function disc(r, inner, outer, segs = 64) {
  const g = new THREE.CircleGeometry(r, segs);
  const a = new THREE.Color(inner), b = new THREE.Color(outer), cols = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) cols.push(...a.clone().lerp(b, Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)) / r) ** 2).toArray());
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.rotateX(-Math.PI / 2);
  return g;
}

// radius：地圖半徑；rocks：[{x,z,r}]（碰撞也用同一份資料）
export function buildArena(scene, { radius, rocks }) {
  const P = PALETTE, R = radius;
  const fog = new THREE.Fog(P.fog, 70, 170);
  scene.fog = fog;
  const root = new THREE.Group();
  scene.add(root);

  // 藍天：頂點顏色漸層的大球＋太陽
  const skyGeo = new THREE.SphereGeometry(180, 24, 12);
  const top = new THREE.Color(P.skyTop), bot = new THREE.Color(P.skyBottom), cols = [];
  for (let i = 0; i < skyGeo.attributes.position.count; i++) cols.push(...bot.clone().lerp(top, Math.max(0, skyGeo.attributes.position.getY(i) / 180) ** 0.6).toArray());
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  root.add(noOutline(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }))));
  const sunDisc = noOutline(new THREE.Mesh(new THREE.CircleGeometry(10, 24), new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false })));
  sunDisc.position.set(-60, 110, -110); sunDisc.lookAt(0, 0, 0);
  root.add(sunDisc);

  // 光：白天陽光（主光＋陰影）＋天光
  root.add(new THREE.HemisphereLight(0xe4f4ff, 0x6a8a4a, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d0, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
  root.add(sun, sun.target);

  // 海：南邊一大片（會輕輕晃動的淺色浪花帶）
  const shore = R + 2; // 海岸線（z）
  const sea = noOutline(new THREE.Mesh(new THREE.PlaneGeometry(400, 220), flat(P.sea, { roughness: 0.3, metalness: 0.1 })));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.05, shore + 110);
  root.add(sea);
  const foam = noOutline(new THREE.Mesh(new THREE.PlaneGeometry(400, 1.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.0, shore + 0.6);
  root.add(foam);

  const statics = new THREE.Group();
  const mats = new Map();
  const shared = (c) => { if (!mats.has(c)) mats.set(c, flat(c)); return mats.get(c); };
  const add = (m, x, y, z, shadow = true) => { m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; statics.add(m); return m; };

  // 地面：外面一大片草地；場內中間草地、往南變沙灘
  const north = R * 0.3; // 這條線以北是草地、以南是沙灘
  const outer = add(new THREE.Mesh(new THREE.PlaneGeometry(400, 300), noOutline(flat(P.grassDark))), 0, -0.02, north - 150, false);
  outer.rotation.x = -Math.PI / 2;
  const outerSand = add(new THREE.Mesh(new THREE.PlaneGeometry(400, shore - north), noOutline(flat(P.sand))), 0, -0.02, (north + shore) / 2, false);
  outerSand.rotation.x = -Math.PI / 2;
  const floor = add(new THREE.Mesh(disc(R + 1, P.grass, P.grassDark), noOutline(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }))), 0, 0.01, 0, false);
  floor.castShadow = false;
  // 沙灘：南邊一片（越靠海越濕）
  const beachShape = new THREE.Shape();
  beachShape.absarc(0, 0, R + 1.2, Math.PI * 0.12, Math.PI * 0.88, false);
  beachShape.lineTo(-R * 0.75, R * 0.35);
  beachShape.quadraticCurveTo(0, R * 0.2, R * 0.75, R * 0.35);
  const beach = add(new THREE.Mesh(new THREE.ShapeGeometry(beachShape, 24).rotateX(Math.PI / 2), noOutline(flat(P.sand, { side: THREE.DoubleSide }))), 0, 0.02, 0, false);
  beach.castShadow = false;
  const wet = add(new THREE.Mesh(new THREE.RingGeometry(R - 1.5, R + 1.5, 64, 1, Math.PI * 0.14, Math.PI * 0.72).rotateX(Math.PI / 2), noOutline(flat(P.wetSand, { side: THREE.DoubleSide }))), 0, 0.03, 0, false);
  wet.castShadow = false;

  // 叢林邊界：北、東、西一圈樹（南邊是海）
  const trees = Math.round(R * 1.5);
  for (let i = 0; i < trees; i++) {
    const a = (i / trees) * Math.PI * 2 + 0.07;
    const southness = Math.sin(a); // +1＝南邊（+z）
    if (southness > 0.35) continue;
    for (let row = 0; row < 2; row++) {
      const d = R + 3 + row * 5 + (i % 3) * 1.5, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = 4 + ((i + row) % 3) * 1.2;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, h, 6), shared(P.trunk)), x, h / 2, z, row === 0);
      const leaf = add(new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 + (i % 2) * 0.6, 0), shared(P.leaf[(i + row) % 3])), x, h + 1.2, z, row === 0);
      leaf.scale.y = 0.75;
    }
  }
  // 棕櫚：沙灘兩側
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (0.16 + (i / 9) * 0.68), d = R + 1.5 + (i % 2) * 2, x = Math.cos(a) * d * (i % 2 ? 1 : 0.98), z = Math.sin(a) * d;
    if (Math.abs(x) < R * 0.45) continue;
    const h = 5.5;
    const trunk = add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, h, 6), shared(0x9a7a50)), x, h / 2, z);
    trunk.rotation.z = (x > 0 ? -1 : 1) * 0.2;
    for (let k = 0; k < 6; k++) {
      const fr = add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.6), shared(P.leaf[k % 3])), x + (x > 0 ? -1 : 1) * 0.9 + Math.cos(k) * 1.1, h + 0.1, z + Math.sin(k) * 1.1);
      fr.rotation.set(0, -k, -0.35);
    }
  }
  // 場內的岩石（碰撞用同一份資料）
  rocks.forEach((o, i) => {
    const r = add(new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), shared(P.rock)), o.x, o.r * 0.5, o.z);
    r.scale.y = 0.8; r.rotation.set(i, i * 2, 0);
  });
  // 蕨類與小花（純裝飾，增加移動時的速度感）
  for (let i = 0; i < 90; i++) {
    const a = (i * 2.399) % (Math.PI * 2), d = 4 + ((i * 7.31) % 1) * (R - 6);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (z > R * 0.3) continue; // 沙灘上不長
    const fern = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4), shared(i % 3 ? P.fern : 0x6ab04a));
    fern.position.set(x, 0.35, z); fern.userData.outlineParameters = { visible: false };
    statics.add(fern);
    if (i % 7 === 0) { const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), shared([0xffd34a, 0xff7a9a, 0xffffff][i % 3])); fl.position.set(x + 0.4, 0.3, z); fl.userData.outlineParameters = { visible: false }; statics.add(fl); }
  }
  // 沙灘上的貝殼、小石頭
  for (let i = 0; i < 24; i++) {
    const a = Math.PI * (0.2 + ((i * 0.37) % 1) * 0.6), d = R * (0.55 + ((i * 0.61) % 1) * 0.4);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 5), shared(i % 2 ? 0xfff0e0 : 0xf0b0a0));
    sh.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); sh.userData.outlineParameters = { visible: false };
    statics.add(sh);
  }
  root.add(mergeChildren(statics));

  // 每幀：海浪晃動、陰影跟著鏡頭焦點
  const update = (t, focus) => {
    foam.material.opacity = 0.4 + Math.sin(t * 1.5) * 0.2;
    foam.position.z = shore + 0.6 + Math.sin(t * 1.5) * 0.4; // 浪一進一退
    if (focus) {
      sun.target.position.set(focus.x, 0, focus.z);
      sun.position.set(focus.x - 18, 40, focus.z + 10);
    }
  };
  return { root, fog, sun, update };
}
