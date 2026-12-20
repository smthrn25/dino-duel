import * as THREE from 'three';
import { taper, materials, mesh, pivot, settleOnGround, phases, clamp01 } from './kit.js';

// 甲龍：矮、寬、背上滿是骨板與尖刺，尾巴末端一顆大骨錘
export function buildAnkylosaurus({ skin = 0x6c7a3c, belly = 0xc9c48f, stripe = 0x3d4622, plate = 0x8a8a6a } = {}) {
  const M = materials({ skin, belly, stripe, plate, horn: 0xe8dfc0 });
  const root = new THREE.Group();
  const parts = {};
  const hips = parts.hips = pivot(0, 1.0, 0); root.add(hips);
  // 寬扁的身體
  hips.add(mesh(taper(2.6, 0.95, 2.0, 0.9, 0.95), M.skin, 0.6, 0, 0));
  hips.add(mesh(taper(2.4, 0.25, 1.7, 0.9, 0.9), M.belly, 0.6, -0.45, 0));
  // 背甲：一排排骨板＋側邊尖刺
  for (let i = 0; i < 6; i++) {
    const x = -0.4 + i * 0.45;
    for (const zz of [-0.55, 0, 0.55]) hips.add(mesh(new THREE.BoxGeometry(0.34, 0.16, 0.34), M.plate, x, 0.52, zz).rotateY(0.785));
    for (const s of [-1, 1]) {
      const sp = mesh(new THREE.ConeGeometry(0.12, 0.45, 4), M.horn, x, 0.12, s * 1.05);
      sp.rotation.x = s * -1.3;
      hips.add(sp);
    }
  }
  // 頭：低而寬，兩側有角
  const head = parts.head = pivot(1.95, -0.05, 0); hips.add(head);
  head.add(mesh(taper(0.8, 0.55, 0.85, 0.75, 0.7), M.skin, 0.35, 0, 0));
  head.add(mesh(new THREE.BoxGeometry(0.4, 0.12, 0.9), M.plate, 0.2, 0.3, 0));
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.ConeGeometry(0.08, 0.3, 4), M.horn, 0.1, 0.15, s * 0.5).rotateX(s * -1.2));
    head.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), M.eye, 0.45, 0.12, s * 0.38));
  }
  const jaw = parts.jaw = pivot(0.15, -0.22, 0); head.add(jaw);
  jaw.add(mesh(taper(0.6, 0.14, 0.6, 0.7, 0.6), M.belly, 0.3, 0, 0));
  // 尾巴＋骨錘
  let parent = hips, px = -0.7, size = 0.6;
  parts.tail = [];
  for (let i = 0; i < 5; i++) {
    const seg = pivot(px, i === 0 ? 0.05 : 0, 0); parent.add(seg);
    seg.rotation.z = i === 0 ? 0.1 : 0;
    const len = 0.55;
    seg.add(mesh(taper(len, size, size, 0.8, 0.8), M.skin, -len / 2, 0, 0).rotateY(Math.PI));
    if (i < 4) for (const s of [-1, 1]) seg.add(mesh(new THREE.ConeGeometry(0.06, 0.25, 4), M.horn, -len / 2, 0.05, s * size * 0.55).rotateX(s * -1.3));
    parts.tail.push(seg);
    parent = seg; px = -len; size *= 0.82;
  }
  const club = parts.club = pivot(-0.55, 0, 0); parent.add(club);
  club.add(mesh(new THREE.DodecahedronGeometry(0.45, 0), M.plate, -0.1, 0, 0));
  for (const s of [-1, 1]) club.add(mesh(new THREE.DodecahedronGeometry(0.28, 0), M.plate, -0.1, 0, s * 0.32));
  // 短粗四腳
  parts.legs = [];
  for (const [x, front] of [[0.1, false], [1.6, true]]) for (const s of [-1, 1]) {
    const top = pivot(x, -0.35, s * 0.8); hips.add(top);
    top.add(mesh(new THREE.BoxGeometry(0.4, 0.55, 0.42), M.skin, 0, -0.25, 0));
    const knee = pivot(0, -0.5, 0); top.add(knee);
    knee.add(mesh(new THREE.BoxGeometry(0.36, 0.3, 0.4), M.skin, 0.03, -0.12, 0));
    parts.legs.push({ top, knee, side: s, front });
  }
  root.userData.parts = parts;
  settleOnGround(root, hips);
  return root;
}

// 動畫：walk／heavy（尾錘轉身猛砸）／light（頭撞）／hit／ko 等
export function animateAnkylosaurus(m, state, t, k = 0, speed = 1) {
  const P = m.userData.parts, by = m.userData.baseY;
  const br = Math.sin(t * 1.6);
  P.hips.position.set(0, by + br * 0.015, 0);
  P.hips.rotation.set(0, 0, 0);
  P.head.rotation.set(0, 0, Math.sin(t * 0.8) * 0.04);
  P.jaw.rotation.z = -0.03;
  P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 1.4 - i * 0.6) * (0.08 + i * 0.03); s.rotation.z = i === 0 ? 0.1 : 0; });
  P.legs.forEach((L) => { L.top.rotation.z = 0; });
  if (state === 'walk') {
    const f = 4.5 * Math.max(speed, 0.4);
    P.legs.forEach((L) => { L.top.rotation.z = Math.sin(t * f + ((L.side > 0) !== L.front ? Math.PI : 0)) * 0.3; });
    P.hips.rotation.y = Math.sin(t * f) * 0.04;
  } else if (state === 'heavy' || state === 'special') { // 甩尾錘：尾巴大幅往旁邊掄過去再砸
    const { wind, strike } = phases(k, 0.45, 0.7);
    P.tail.forEach((s, i) => { s.rotation.y = wind * 0.25 * (i + 1) * 0.5 - strike * 0.35 * (i + 1) * 0.5; s.rotation.z = (i === 0 ? 0.1 : 0) + wind * 0.08 - strike * 0.1; });
    P.hips.rotation.y = -wind * 0.4 + strike * 0.6;
    P.hips.position.y = by - strike * 0.1;
  } else if (state === 'light') {
    const { wind, strike } = phases(k, 0.35, 0.6);
    P.head.rotation.z += -wind * 0.3 + strike * 0.2;
    P.hips.position.x = strike * 0.4 - wind * 0.15;
  } else if (state === 'hit') {
    const s = Math.sin(Math.PI * clamp01(k * 1.3));
    P.hips.position.x = -s * 0.3; P.head.rotation.z += s * 0.25;
  } else if (state === 'ko' || state === 'down') { // 翻肚
    const s = Math.min(1, k);
    P.hips.rotation.x = s * Math.PI * 0.9;
    P.hips.position.y = by + s * 0.4;
    P.legs.forEach((L, i) => { L.top.rotation.z = Math.sin(t * 6 + i) * 0.3 * s; });
  }
}
