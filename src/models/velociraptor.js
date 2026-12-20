import * as THREE from 'three';
import { taper, materials, mesh, pivot, settleOnGround, phases, clamp01 } from './kit.js';

// 迅猛龍：細長、兩腳、羽毛尾、腳上一根大鐮刀爪
export function buildVelociraptor({ skin = 0x4f6f8f, belly = 0xd9cfa8, stripe = 0x2b3d52, feather = 0xc7563a } = {}) {
  const M = materials({ skin, belly, stripe, feather });
  const root = new THREE.Group();
  const parts = {};
  const hips = parts.hips = pivot(0, 2.0, 0); root.add(hips);
  hips.add(mesh(taper(1.2, 0.8, 0.75, 1, 1), M.skin, 0, 0, 0));
  const torso = parts.torso = pivot(0.55, 0.05, 0); hips.add(torso);
  torso.rotation.z = 0.12;
  torso.add(mesh(taper(1.3, 0.8, 0.7, 0.75, 0.8), M.skin, 0.6, 0, 0));
  torso.add(mesh(taper(1.1, 0.3, 0.55, 0.8, 0.8), M.belly, 0.55, -0.32, 0));
  for (let i = 0; i < 4; i++) torso.add(mesh(new THREE.BoxGeometry(0.12, 0.06, 0.74), M.stripe, 0.1 + i * 0.3, 0.38, 0));
  const neck = parts.neck = pivot(1.2, 0.2, 0); torso.add(neck);
  neck.rotation.z = 0.5;
  neck.add(mesh(taper(0.7, 0.42, 0.38, 0.85, 0.85), M.skin, 0.3, 0, 0));
  const head = parts.head = pivot(0.65, 0.02, 0); neck.add(head);
  head.rotation.z = -0.55;
  head.add(mesh(taper(1.0, 0.42, 0.38, 0.5, 0.5), M.skin, 0.45, 0.05, 0));
  head.add(mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), M.feather, 0.05, 0.3, 0)); // 頭頂羽冠
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), M.eye, 0.25, 0.14, s * 0.19));
    for (let i = 0; i < 4; i++) head.add(mesh(new THREE.ConeGeometry(0.025, 0.08, 4), M.tooth, 0.4 + i * 0.12, -0.15, s * 0.12).rotateX(Math.PI));
  }
  const jaw = parts.jaw = pivot(0.05, -0.12, 0); head.add(jaw);
  jaw.add(mesh(taper(0.85, 0.12, 0.3, 0.5, 0.5), M.belly, 0.4, -0.04, 0));
  // 帶羽毛的前肢
  for (const s of [-1, 1]) {
    const arm = pivot(1.0, -0.15, s * 0.38); torso.add(arm);
    arm.rotation.z = -0.8;
    arm.add(mesh(new THREE.BoxGeometry(0.55, 0.12, 0.1), M.skin, 0.25, 0, 0));
    arm.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 0.22), M.feather, 0.25, -0.08, s * 0.08));
    parts[s < 0 ? 'armR' : 'armL'] = arm;
  }
  // 硬挺的羽毛尾
  let parent = hips, px = -0.55, size = 0.55;
  parts.tail = [];
  for (let i = 0; i < 5; i++) {
    const seg = pivot(px, 0, 0); parent.add(seg);
    const len = 0.6;
    seg.add(mesh(taper(len, size, size * 0.9, 0.8, 0.8), M.skin, -len / 2, 0, 0).rotateY(Math.PI));
    if (i >= 2) seg.add(mesh(new THREE.BoxGeometry(len, 0.04, size * 2.4), M.feather, -len / 2, 0, 0));
    parts.tail.push(seg);
    parent = seg; px = -len; size *= 0.78;
  }
  // 腿＋鐮刀爪
  parts.legs = [];
  for (const s of [-1, 1]) {
    const thigh = pivot(0.05, -0.1, s * 0.4); hips.add(thigh);
    thigh.rotation.z = 0.35;
    thigh.add(mesh(taper(0.85, 0.55, 0.42, 0.6, 0.75).rotateZ(-Math.PI / 2), M.skin, 0, -0.4, 0));
    const shin = pivot(0, -0.8, 0); thigh.add(shin);
    shin.rotation.z = -0.9;
    shin.add(mesh(taper(0.7, 0.26, 0.24, 0.75, 0.8).rotateZ(-Math.PI / 2), M.skin, 0, -0.33, 0));
    const meta = pivot(0, -0.68, 0); shin.add(meta);
    meta.rotation.z = 0.55;
    meta.add(mesh(new THREE.BoxGeometry(0.16, 0.45, 0.18), M.skin, 0, -0.2, 0));
    const foot = pivot(0, -0.45, 0); meta.add(foot);
    foot.add(mesh(new THREE.BoxGeometry(0.4, 0.1, 0.22), M.skin, 0.15, -0.02, 0));
    const sickle = mesh(new THREE.ConeGeometry(0.06, 0.32, 4), M.claw, 0.12, 0.12, 0);
    sickle.rotation.z = -0.4;
    foot.add(sickle);
    parts.legs.push({ thigh, shin, side: s });
  }
  root.userData.parts = parts;
  settleOnGround(root, hips);
  return root;
}

export function animateVelociraptor(m, state, t, k = 0, speed = 1) {
  const P = m.userData.parts, by = m.userData.baseY;
  const br = Math.sin(t * 3);
  P.hips.position.set(0, by + br * 0.02, 0);
  P.hips.rotation.set(0, 0, 0);
  P.torso.rotation.set(0, 0, 0.12);
  P.neck.rotation.set(0, Math.sin(t * 2.3) * 0.1, 0.5);
  P.head.rotation.set(0, 0, -0.55);
  P.jaw.rotation.z = -0.05;
  P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 2.5 - i * 0.6) * 0.06; s.rotation.z = 0.03; });
  P.legs.forEach(({ thigh, shin }) => { thigh.rotation.z = 0.35; shin.rotation.z = -0.9; });
  if (state === 'walk') {
    const f = 10 * Math.max(speed, 0.4);
    P.legs.forEach(({ thigh, shin, side }) => {
      const ph = t * f + (side > 0 ? Math.PI : 0);
      thigh.rotation.z = 0.35 + Math.sin(ph) * 0.6;
      shin.rotation.z = -0.9 + Math.max(0, -Math.cos(ph)) * -0.6;
    });
    P.hips.position.y = by - Math.abs(Math.sin(t * f)) * 0.1;
    P.torso.rotation.z = 0.0;
  } else if (state === 'light' || state === 'heavy' || state === 'special') { // 撲擊：蹲低 → 跳撲、爪子往前
    const { wind, strike } = phases(k, 0.4, 0.7);
    P.hips.position.y = by - wind * 0.5 + strike * 0.6;
    P.torso.rotation.z = 0.12 - strike * 0.3;
    P.neck.rotation.z = 0.5 - strike * 0.4;
    P.jaw.rotation.z = -wind * 0.6 - 0.05;
    P.legs.forEach(({ thigh, shin }) => { thigh.rotation.z = 0.35 + wind * 0.5 - strike * 0.9; shin.rotation.z = -0.9 - wind * 0.6 + strike * 0.4; });
    if (state === 'special') { P.neck.rotation.z += wind * 0.6; P.jaw.rotation.z = -wind * 1.0; } // 先仰頭叫同伴
  } else if (state === 'hit') {
    const s = Math.sin(Math.PI * clamp01(k * 1.3));
    P.torso.rotation.z += s * 0.3; P.hips.position.x = -s * 0.3;
  } else if (state === 'ko' || state === 'down') {
    const s = Math.min(1, k);
    P.hips.rotation.x = s * 1.5;
    P.hips.position.y = by - s * (by - 0.5);
  }
}
