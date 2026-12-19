import * as THREE from 'three';
import { taper, materials, mesh, pivot, settleOnGround, phases, clamp01 } from './kit.js';

// 暴龍：猛獸型。頭大嘴大、短手、粗尾

export function buildTrex({ skin = 0x9c3b2b, belly = 0xd9a36a, stripe = 0x5e2318 } = {}) {
  const M = materials({ skin, belly, stripe });

  const root = new THREE.Group();
  const parts = {};

  // 骨盆（整隻的中心，高度 = 腿長）
  const hips = parts.hips = pivot(0, 2.3, 0); root.add(hips);
  hips.add(mesh(taper(1.6, 1.3, 1.2, 1.0, 1.0), M.skin, 0, 0, 0));

  // 軀幹：往前上方
  const torso = parts.torso = pivot(0.7, 0.05, 0); hips.add(torso);
  torso.rotation.z = 0.18;
  torso.add(mesh(taper(1.9, 1.35, 1.25, 0.8, 0.85), M.skin, 0.95, 0, 0));
  torso.add(mesh(taper(1.7, 0.5, 1.0, 0.8, 0.8), M.belly, 0.9, -0.5, 0));
  for (let i = 0; i < 3; i++) torso.add(mesh(new THREE.BoxGeometry(0.18, 0.08, 1.28), M.stripe, 0.4 + i * 0.5, 0.62 - i * 0.04, 0));

  // 脖子 + 頭
  const neck = parts.neck = pivot(1.85, 0.25, 0); torso.add(neck);
  neck.rotation.z = 0.35;
  neck.add(mesh(taper(0.8, 0.95, 0.8, 0.85, 0.85), M.skin, 0.35, 0, 0));
  const head = parts.head = pivot(0.75, 0.05, 0); neck.add(head);
  head.rotation.z = -0.5;
  head.add(mesh(taper(1.5, 0.85, 0.8, 0.6, 0.62), M.skin, 0.6, 0.12, 0));          // 上顎
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.BoxGeometry(0.34, 0.1, 0.14), M.stripe, 0.27, 0.53, s * 0.34).rotateZ(-0.2)); // 眉骨
    head.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.06), M.eye, 0.25, 0.38, s * 0.41));
    head.add(mesh(new THREE.BoxGeometry(0.08, 0.16, 0.07), M.pupil, 0.29, 0.38, s * 0.42));
    head.add(mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), M.pupil, 1.28, 0.3, s * 0.18)); // 鼻孔
    for (let i = 0; i < 5; i++) head.add(mesh(new THREE.ConeGeometry(0.05, 0.16, 4), M.tooth, 0.45 + i * 0.17, -0.34, s * (0.33 - i * 0.025)).rotateX(Math.PI));
  }
  const jaw = parts.jaw = pivot(0.05, -0.25, 0); head.add(jaw);
  jaw.add(mesh(taper(1.25, 0.3, 0.7, 0.7, 0.6), M.belly, 0.55, -0.08, 0));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++)
    jaw.add(mesh(new THREE.ConeGeometry(0.045, 0.13, 4), M.tooth, 0.45 + i * 0.17, 0.12, s * (0.26 - i * 0.025)));

  // 小短手（暴龍招牌）
  for (const s of [-1, 1]) {
    const arm = pivot(1.55, -0.35, s * 0.58); torso.add(arm);
    arm.rotation.z = -0.9;
    arm.add(mesh(new THREE.BoxGeometry(0.42, 0.13, 0.13), M.skin, 0.2, 0, 0));
    const fore = pivot(0.4, 0, 0); arm.add(fore); fore.rotation.z = -1.0;
    fore.add(mesh(new THREE.BoxGeometry(0.32, 0.11, 0.11), M.skin, 0.15, 0, 0));
    fore.add(mesh(new THREE.ConeGeometry(0.04, 0.12, 4), M.claw, 0.34, -0.03, 0).rotateZ(-Math.PI / 2));
    parts[s < 0 ? 'armR' : 'armL'] = arm;
  }

  // 尾巴：一節一節，方便做甩動
  let parent = hips; let px = -0.75; let size = 1.15;
  parts.tail = [];
  for (let i = 0; i < 6; i++) {
    const seg = pivot(px, i === 0 ? 0.1 : 0, 0); parent.add(seg);
    seg.rotation.z = i === 0 ? 0.12 : -0.03;
    const len = 0.85 - i * 0.05;
    seg.add(mesh(taper(len, size, size * 0.9, 0.75, 0.75), M.skin, -len / 2, 0, 0).rotateY(Math.PI));
    if (i % 2 === 0) seg.add(mesh(new THREE.BoxGeometry(0.14, 0.06, size * 0.92), M.stripe, -len * 0.4, size * 0.45, 0));
    parts.tail.push(seg);
    parent = seg; px = -len; size *= 0.75;
  }

  // 腿：大腿（雞腿形）→ 小腿 → 蹠骨 → 腳趾（反關節，膝蓋朝前）
  parts.legs = [];
  for (const s of [-1, 1]) {
    const thigh = pivot(0.1, -0.1, s * 0.62); hips.add(thigh);
    thigh.rotation.z = 0.35;
    thigh.add(mesh(taper(1.25, 0.85, 0.62, 0.55, 0.7).rotateZ(-Math.PI / 2), M.skin, 0, -0.5, 0));
    const shin = pivot(0, -1.1, 0); thigh.add(shin);
    shin.rotation.z = -0.85;
    shin.add(mesh(taper(0.95, 0.4, 0.36, 0.75, 0.8).rotateZ(-Math.PI / 2), M.skin, 0, -0.45, 0));
    const meta = pivot(0, -0.9, 0); shin.add(meta);
    meta.rotation.z = 0.5;
    meta.add(mesh(new THREE.BoxGeometry(0.24, 0.62, 0.28), M.skin, 0, -0.28, 0));
    const foot = pivot(0, -0.6, 0); meta.add(foot);
    foot.rotation.z = 0.0;
    foot.add(mesh(new THREE.BoxGeometry(0.34, 0.16, 0.42), M.skin, 0.02, -0.02, 0));
    for (const t of [-1, 0, 1]) {
      const toe = pivot(0.15, -0.04, t * 0.13); foot.add(toe); toe.rotation.y = -t * 0.3;
      toe.add(mesh(new THREE.BoxGeometry(0.55, 0.14, 0.13), M.skin, 0.27, 0, 0));
      toe.add(mesh(new THREE.ConeGeometry(0.06, 0.18, 4), M.claw, 0.6, -0.02, 0).rotateZ(-Math.PI / 2));
    }
    parts.legs.push({ thigh, shin, meta, foot, side: s });
  }

  root.userData.parts = parts;
  settleOnGround(root, hips);
  return root;
}

// 動畫介面（所有物種一致）：state = idle | walk | light | heavy | dodge | hit | ko
// t = 經過秒數；k = 動作進度 0..1；speed = 走路速度比例
export function animateTrex(trex, state, t, k = 0, speed = 1) {
  const P = trex.userData.parts;
  const by = trex.userData.baseY;
  const breathe = Math.sin(t * 2.2);
  P.torso.rotation.set(0, 0, 0.18 + breathe * 0.02);
  P.neck.rotation.set(0, 0, 0.35 + breathe * 0.03);
  P.head.rotation.set(0, 0, -0.5);
  P.jaw.rotation.z = -0.05 - Math.max(0, breathe) * 0.04;
  P.hips.position.set(0, by + breathe * 0.02, 0);
  P.hips.rotation.set(0, 0, 0);
  P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 1.8 - i * 0.6) * (0.05 + i * 0.02); s.rotation.x = 0; s.rotation.z = i === 0 ? 0.12 : -0.03; });
  P.legs.forEach(({ thigh, shin }) => { thigh.rotation.z = 0.35; shin.rotation.z = -0.85; });

  if (state === 'walk') {
    const f = 6 * Math.max(speed, 0.4);
    P.legs.forEach(({ thigh, shin, side }) => {
      const ph = t * f + (side > 0 ? Math.PI : 0);
      thigh.rotation.z = 0.35 + Math.sin(ph) * 0.45;
      shin.rotation.z = -0.85 + Math.max(0, -Math.cos(ph)) * -0.5;
    });
    P.hips.position.y = by - Math.abs(Math.sin(t * f)) * 0.08;
    P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * f * 0.5 - i * 0.5) * (0.08 + i * 0.03); });
  } else if (state === 'light') { // 咬擊：張嘴後仰 → 前撲咬合
    const { wind, strike } = phases(k, 0.35, 0.6);
    P.torso.rotation.z += wind * 0.15 - strike * 0.25;
    P.neck.rotation.z += wind * 0.25 - strike * 0.45;
    P.head.rotation.z += wind * 0.3 - strike * 0.1;
    P.jaw.rotation.z = -wind * 0.85 - 0.05;
    P.hips.position.x = strike * 0.2; // 實際位移由戰鬥邏輯的 lunge 負責
  } else if (state === 'heavy') { // 甩尾：原地轉一圈用尾巴掃
    const a = clamp01(k / 0.3), b = clamp01((k - 0.3) / 0.35);
    const ease = 1 - (1 - b) ** 3;
    P.hips.rotation.y = k < 0.3 ? -0.4 * a : -0.4 + (Math.PI * 2 + 0.4) * ease;
    const sweep = Math.sin(Math.PI * b);
    P.tail.forEach((s, i) => { s.rotation.y = -sweep * 0.12 * (i + 1) + a * (1 - b) * 0.1; });
    P.jaw.rotation.z = -0.3 * sweep - 0.05;
  } else if (state === 'dodge') { // 側跳：壓低身體
    const s = Math.sin(Math.PI * k);
    P.hips.position.y = by - s * 0.5;
    P.hips.rotation.x = s * 0.25;
    P.legs.forEach(({ thigh, shin }) => { thigh.rotation.z = 0.35 + s * 0.4; shin.rotation.z = -0.85 - s * 0.6; });
  } else if (state === 'jump') { // 跳躍：收腿、尾巴上揚（高度由戰鬥邏輯的 y 控制）
    const s = Math.sin(Math.PI * k);
    P.legs.forEach(({ thigh, shin }) => { thigh.rotation.z = 0.35 + s * 0.7; shin.rotation.z = -0.85 - s * 0.9; });
    P.tail.forEach((seg, i) => { seg.rotation.z = (i === 0 ? 0.12 : -0.03) + s * 0.08; });
    P.torso.rotation.z += -s * 0.1;
    P.jaw.rotation.z = -0.25 * s;
  } else if (state === 'hit') { // 被打：後仰
    const s = Math.sin(Math.PI * k);
    P.torso.rotation.z += s * 0.25;
    P.neck.rotation.z += s * 0.3;
    P.jaw.rotation.z = -s * 0.5;
    P.hips.position.x = -s * 0.3;
  } else if (state === 'ko') { // 倒地
    const s = Math.min(k, 1);
    P.hips.rotation.x = s * 1.45;
    P.hips.position.y = by - s * (by - 0.75);
    P.jaw.rotation.z = -0.4 * s;
  }
}
