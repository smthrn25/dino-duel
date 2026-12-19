import * as THREE from 'three';
import { taper, materials, mesh, pivot, settleOnGround, phases, clamp01 } from './kit.js';

// 三角龍：裝甲型。四足、大頸盾、三支角、喙
export function buildTriceratops({ skin = 0x8e6e3e, belly = 0xd8c18f, stripe = 0x5a4224, frillColor = 0xb5532f, horn = 0xefe3c4 } = {}) {
  const M = materials({ skin, belly, stripe, frill: frillColor, horn });
  const root = new THREE.Group();
  const parts = {};

  // 後半身（重心）
  const hips = parts.hips = pivot(0, 1.7, 0); root.add(hips);
  hips.add(mesh(taper(1.8, 1.7, 1.75, 0.95, 0.98), M.skin, 0, 0.05, 0));
  hips.add(mesh(taper(1.6, 0.4, 1.5, 0.9, 0.95), M.belly, 0.05, -0.75, 0));

  // 前半身，微微向前下
  const chest = parts.chest = pivot(0.85, 0, 0); hips.add(chest);
  chest.rotation.z = -0.1;
  chest.add(mesh(taper(1.7, 1.65, 1.7, 0.85, 0.85), M.skin, 0.8, 0, 0));
  chest.add(mesh(taper(1.5, 0.38, 1.4, 0.8, 0.8), M.belly, 0.8, -0.72, 0));
  for (let i = 0; i < 4; i++) chest.add(mesh(new THREE.BoxGeometry(0.2, 0.08, 1.4 - i * 0.1), M.stripe, 0.1 + i * 0.42, 0.82 - i * 0.05, 0));

  // 頭：頸盾＋角＋喙。pivot 在脖子根部，方便做低頭衝撞
  const head = parts.head = pivot(1.65, -0.05, 0); chest.add(head);
  head.rotation.z = -0.12;
  head.scale.setScalar(1.2);
  head.add(mesh(taper(1.2, 0.95, 0.95, 0.75, 0.7), M.skin, 0.55, -0.1, 0));        // 頭骨
  head.add(mesh(taper(0.55, 0.6, 0.6, 0.35, 0.4), M.horn, 1.4, -0.28, 0));         // 喙
  const jaw = parts.jaw = pivot(0.4, -0.5, 0); head.add(jaw);
  jaw.add(mesh(taper(1.0, 0.25, 0.7, 0.6, 0.5), M.belly, 0.5, 0, 0));
  // 頸盾：六角形薄板，向後上方立起
  const frill = parts.frill = pivot(0.15, 0.25, 0); head.add(frill);
  frill.rotation.z = 0.85;
  const plate = mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.14, 6), M.frill, -0.1, 0.7, 0);
  plate.rotation.z = Math.PI / 2; plate.scale.set(1, 1, 1);
  frill.add(plate);
  frill.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.16, 6), M.stripe, -0.12, 0.7, 0).rotateZ(Math.PI / 2));
  for (let i = 0; i < 9; i++) { // 頸盾邊緣小刺
    const a = -Math.PI * 0.45 + (i / 8) * Math.PI * 0.9;
    const sp = mesh(new THREE.ConeGeometry(0.12, 0.35, 4), M.horn, -0.1, 0.7 + Math.cos(a) * 1.5, Math.sin(a) * 1.5);
    sp.rotation.x = -a;
    frill.add(sp);
  }
  // 兩支長眉角＋一支鼻角（朝前上方）
  for (const s of [-1, 1]) {
    const brow = mesh(new THREE.ConeGeometry(0.13, 1.5, 5), M.horn, 0.75, 0.75, s * 0.3);
    brow.rotation.set(s * -0.12, 0, -1.05);
    head.add(brow);
    head.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.06), M.eye, 0.55, 0.2, s * 0.43));
    head.add(mesh(new THREE.BoxGeometry(0.08, 0.15, 0.07), M.pupil, 0.59, 0.2, s * 0.44));
  }
  const nose = mesh(new THREE.ConeGeometry(0.11, 0.55, 5), M.horn, 1.2, 0.2, 0);
  nose.rotation.z = -0.5;
  head.add(nose);
  parts.horns = head;

  // 尾巴：短而粗
  let parent = hips; let px = -0.85; let size = 1.1;
  parts.tail = [];
  for (let i = 0; i < 4; i++) {
    const seg = pivot(px, i === 0 ? 0.05 : 0, 0); parent.add(seg);
    seg.rotation.z = i === 0 ? 0.25 : 0.05;
    const len = 0.75 - i * 0.07;
    seg.add(mesh(taper(len, size, size * 0.95, 0.7, 0.7), M.skin, -len / 2, 0, 0).rotateY(Math.PI));
    parts.tail.push(seg);
    parent = seg; px = -len; size *= 0.68;
  }

  // 四條腿：後腿較長；每條 上段 → 下段 → 腳
  parts.legs = [];
  const addLeg = (host, x, z, upper, lower, front) => {
    const top = pivot(x, -0.45, z); host.add(top);
    top.add(mesh(taper(upper, 0.62, 0.55, 0.8, 0.85).rotateZ(-Math.PI / 2), M.skin, 0, -upper / 2, 0));
    const knee = pivot(0, -upper, 0); top.add(knee);
    knee.add(mesh(new THREE.BoxGeometry(0.42, lower, 0.44), M.skin, 0, -lower / 2, 0));
    const foot = pivot(0, -lower, 0); knee.add(foot);
    foot.add(mesh(new THREE.BoxGeometry(0.58, 0.16, 0.56), M.skin, 0.06, -0.08, 0));
    for (const t of [-1, 0, 1]) foot.add(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), M.claw, 0.36, -0.1, t * 0.17));
    parts.legs.push({ top, knee, foot, side: Math.sign(z), front });
  };
  for (const s of [-1, 1]) {
    addLeg(hips, -0.05, s * 0.72, 0.85, 0.75, false);
    addLeg(chest, 1.25, s * 0.74, 0.75, 0.62, true);
  }

  root.userData.parts = parts;
  settleOnGround(root, hips);
  return root;
}

export function animateTriceratops(m, state, t, k = 0, speed = 1) {
  const P = m.userData.parts;
  const by = m.userData.baseY;
  const breathe = Math.sin(t * 1.8);
  P.hips.position.set(0, by + breathe * 0.02, 0);
  P.hips.rotation.set(0, 0, 0);
  P.chest.rotation.set(0, 0, -0.1 + breathe * 0.01);
  P.head.rotation.set(0, 0, -0.12 + Math.sin(t * 0.9) * 0.04);
  P.head.position.x = 1.65;
  P.jaw.rotation.z = -0.03;
  P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 1.5 - i * 0.7) * (0.06 + i * 0.03); s.rotation.z = i === 0 ? 0.25 : 0.05; });
  P.legs.forEach((L) => { L.top.rotation.z = 0; L.knee.rotation.z = 0; });

  if (state === 'walk') {
    const f = 5 * Math.max(speed, 0.4);
    P.legs.forEach((L) => { // 對角步態：左前＋右後一組
      const ph = t * f + ((L.side > 0) !== L.front ? Math.PI : 0);
      L.top.rotation.z = Math.sin(ph) * 0.35;
      L.knee.rotation.z = Math.max(0, Math.cos(ph)) * (L.front ? 0.3 : -0.3);
    });
    P.hips.position.y = by - Math.abs(Math.sin(t * f)) * 0.05;
    P.head.rotation.z += Math.sin(t * f) * 0.04;
  } else if (state === 'light') { // 角刺：低頭往前戳
    const { wind, strike } = phases(k, 0.3, 0.55);
    P.head.rotation.z += wind * 0.25 - strike * 0.45;
    P.head.position.x = 1.65 + strike * 0.35;
    P.chest.rotation.z += -strike * 0.12;
    P.hips.position.x = strike * 0.15;
  } else if (state === 'heavy') { // 衝撞：後腿蹬地蓄力 → 整隻往前衝
    const { wind, strike } = phases(k, 0.4, 0.7);
    P.head.rotation.z += -wind * 0.35 - strike * 0.35;
    P.hips.rotation.z = wind * 0.08 - strike * 0.06;
    P.hips.position.x = -wind * 0.3 + strike * 0.4; // 實際位移由戰鬥邏輯的 lunge 負責
    P.hips.position.y = by - wind * 0.15;
    P.legs.forEach((L) => { if (!L.front) L.top.rotation.z = wind * 0.3 * Math.sin(t * 20) - strike * 0.4; });
  } else if (state === 'dodge') {
    const s = Math.sin(Math.PI * k);
    P.hips.position.y = by + s * 0.35;
    P.hips.rotation.x = s * 0.15;
    P.legs.forEach((L) => { L.top.rotation.z = (L.front ? -1 : 1) * s * 0.35; });
  } else if (state === 'jump') { // 跳躍：四腳收起
    const s = Math.sin(Math.PI * k);
    P.legs.forEach((L) => { L.top.rotation.z = (L.front ? -1 : 1) * s * 0.6; L.knee.rotation.z = (L.front ? 1 : -1) * s * 0.7; });
    P.head.rotation.z += s * 0.15;
    P.tail.forEach((seg, i) => { seg.rotation.z = (i === 0 ? 0.25 : 0.05) + s * 0.1; });
  } else if (state === 'hit') {
    const s = Math.sin(Math.PI * k);
    P.head.rotation.z += s * 0.3;
    P.hips.position.x = -s * 0.3;
    P.hips.rotation.z = s * 0.06;
  } else if (state === 'ko') { // 側躺
    const s = Math.min(k, 1);
    P.hips.rotation.x = s * 1.5;
    P.hips.position.y = by - s * (by - 0.9);
    P.legs.forEach((L) => { L.top.rotation.z = s * 0.3; });
  }
}
