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

// 動畫介面同暴龍；ex.step = 連段第幾段、ex.time = 目前動作經過秒數
export function animateTriceratops(m, state, t, k = 0, speed = 1, ex = {}) {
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
  const brace = (a) => { // 壓低重心、前腳撐開
    P.hips.position.y -= a * 0.25;
    P.legs.forEach((L) => { L.top.rotation.z = (L.front ? -0.25 : 0.2) * a; L.knee.rotation.z = (L.front ? 0.35 : -0.3) * a; });
  };
  const thrust = (a) => { P.head.position.x = 1.65 + a * 0.35; P.hips.position.x = a * 0.15; P.chest.rotation.z -= a * 0.08; };

  switch (state) {
    case 'walk': {
      const f = 5.5 * Math.max(speed, 0.4);
      P.legs.forEach((L) => { // 對角步態
        const ph = t * f + ((L.side > 0) !== L.front ? Math.PI : 0);
        L.top.rotation.z = Math.sin(ph) * 0.38;
        L.knee.rotation.z = Math.max(0, Math.cos(ph)) * (L.front ? 0.3 : -0.3);
      });
      P.hips.position.y = by - Math.abs(Math.sin(t * f)) * 0.05;
      P.head.rotation.z += Math.sin(t * f) * 0.04;
      break;
    }
    case 'light': { // 左右角刺 → 上挑
      const step = ex.step ?? 0;
      if (step < 2) {
        const { wind, strike } = phases(k, 0.29, 0.5);
        const side = step === 0 ? -1 : 1;
        P.head.rotation.z += wind * 0.25 - strike * 0.4;
        P.head.rotation.y = side * (wind * 0.3 - strike * 0.25);
        thrust(strike);
        brace(wind * 0.6);
      } else {
        const { wind, strike } = phases(k, 0.31, 0.49);
        P.head.rotation.z += -wind * 0.55 + strike * 0.9; // 低頭後往上挑
        thrust(strike * 0.8);
        P.hips.rotation.z = strike * 0.12;
        brace(wind);
      }
      break;
    }
    case 'heavy': { // 衝撞：後腿蹬地蓄力 → 往前衝
      const { wind, strike } = phases(k, 0.36, 0.66);
      P.head.rotation.z += -wind * 0.4 - strike * 0.3;
      P.hips.rotation.z = wind * 0.08 - strike * 0.06;
      P.hips.position.x = -wind * 0.3 + strike * 0.4;
      P.hips.position.y = by - wind * 0.15;
      P.legs.forEach((L) => { if (!L.front) L.top.rotation.z = wind * 0.3 * Math.sin(t * 22) - strike * 0.45; else L.top.rotation.z = -strike * 0.35; });
      break;
    }
    case 'block': { // 頸盾格擋：低頭把頸盾對準前方
      const a = Math.min(1, k * 1.5);
      P.head.rotation.z += -a * 0.5;
      P.head.position.x = 1.65 - a * 0.15;
      brace(a);
      break;
    }
    case 'dodge': {
      const s = Math.sin(Math.PI * k);
      P.hips.position.y = by + s * 0.3;
      P.hips.rotation.x = s * 0.18;
      P.legs.forEach((L) => { L.top.rotation.z = (L.front ? -1 : 1) * s * 0.35; });
      break;
    }
    case 'hit': {
      const s = Math.sin(Math.PI * Math.min(1, k * 1.3));
      P.head.rotation.z += s * 0.35;
      P.hips.position.x = -s * 0.35;
      P.hips.rotation.z = s * 0.08;
      P.jaw.rotation.z = -s * 0.3;
      break;
    }
    case 'stun': {
      const w = Math.sin(t * 9);
      P.head.rotation.y = w * 0.3;
      P.head.rotation.x = w * 0.2;
      P.hips.position.y -= 0.15;
      P.hips.rotation.x = w * 0.05;
      break;
    }
    case 'down': case 'ko': {
      const s = state === 'ko' ? Math.min(k, 1) : Math.min(1, k * 4);
      P.hips.rotation.x = s * 1.5;
      P.hips.position.y = by - s * (by - 0.95);
      P.legs.forEach((L, i) => { L.top.rotation.z = s * (0.2 + (i % 2) * 0.3); });
      break;
    }
    case 'getup': {
      const s = 1 - k;
      P.hips.rotation.x = s * 1.5;
      P.hips.position.y = by - s * (by - 0.95);
      break;
    }
    case 'grab': { // 低頭把角插到對方身下
      P.head.rotation.z += -k * 0.6;
      thrust(k * 0.7);
      brace(k * 0.5);
      break;
    }
    case 'grabWhiff': {
      const s = 1 - k;
      P.head.rotation.z += -s * 0.5;
      thrust(s * 0.8);
      break;
    }
    case 'throw': { // 角挑：猛然抬頭把對手挑飛
      const up = Math.sin(Math.PI * Math.min(1, k * 1.2));
      P.head.rotation.z += -0.5 + up * 1.3;
      P.chest.rotation.z += up * 0.2;
      brace(1 - up * 0.5);
      break;
    }
    case 'grabbed': {
      P.hips.rotation.x = 0.5 + Math.sin(t * 14) * 0.15;
      P.legs.forEach((L, i) => { L.top.rotation.z = Math.sin(t * 16 + i * 2) * 0.5; });
      break;
    }
    case 'special': { // 狂暴衝鋒：三次衝撞（每次：蹬地 → 低頭衝）
      const cyc = 0.16 + 0.32 + 0.1;
      const local = ((ex.time ?? 0) % cyc);
      const wind = clamp01(local / 0.16), dash = local >= 0.16 && local < 0.48 ? 1 : 0;
      P.head.rotation.z += -0.5 * Math.max(wind, dash);
      P.hips.position.y = by - wind * (1 - dash) * 0.15;
      P.legs.forEach((L) => { L.top.rotation.z = Math.sin(t * 28 + (L.front ? 0 : Math.PI)) * 0.5 * dash + (1 - dash) * wind * 0.2; });
      P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 20 - i) * 0.15 * dash; });
      break;
    }
  }
}
