import * as THREE from 'three';
import { taper, materials, mesh, pivot, settleOnGround, phases, clamp01 } from './kit.js';
import { LEVEL } from '../data/traits.js';

// 進化模式的生物：一隻原始爬行獸，吸收的特徵會長出對應部位（等級越高部位越大）
// genome.traits = { 特徵 id: 等級 }
export function buildCreature(colors = {}, genome = { traits: {} }) {
  const T = genome.traits || {};
  const lv = (id) => T[id] || 0;
  const sz = (id) => 1 + LEVEL.scalePerLevel * (lv(id) - 1); // 部位放大倍率
  const M = materials({ skin: colors.skin ?? 0x2f8f83, belly: colors.belly ?? 0xd6e3b0, stripe: colors.stripe ?? 0x1d4f48,
    accent: colors.accent ?? 0xffd36b, horn: 0xefe3c4, plate: colors.stripe ?? 0x1d4f48,
    fur: 0x7a4e2e, mane: 0x6d6f78, shell: 0x9c8a62, scale: 0x3f5a2e, quill: 0xf0eadc, quillDark: 0x2a2018, spot: 0x2a1d12 });
  const A = genome.animals || {}; // 這局打獸群拿到的動物小特徵 { 動物 id: 等級 }
  const al = (id) => A[id] || 0;
  const asz = (id) => 0.8 + 0.2 * al(id); // 動物部位：Lv1 0.8 → Lv3 1.2
  const root = new THREE.Group();
  const parts = {};

  // 強壯後腿：後腿變長，身體前傾像要撲出去
  const legBoost = lv('strongLegs') ? 1.35 * sz('strongLegs') : 1;

  const hips = parts.hips = pivot(0, 1.1, 0); root.add(hips);
  hips.add(mesh(taper(1.3, 0.95, 1.05, 0.95, 0.95), M.skin, 0, 0, 0));
  hips.add(mesh(taper(1.1, 0.25, 0.85, 0.9, 0.9), M.belly, 0.05, -0.42, 0));
  const chest = parts.chest = pivot(0.65, 0, 0); hips.add(chest);
  chest.rotation.z = lv('strongLegs') ? -0.18 : -0.04;
  chest.add(mesh(taper(1.3, 0.95, 1.0, 0.85, 0.85), M.skin, 0.6, 0, 0));
  chest.add(mesh(taper(1.1, 0.25, 0.8, 0.85, 0.85), M.belly, 0.6, -0.42, 0));
  for (let i = 0; i < 3; i++) chest.add(mesh(new THREE.BoxGeometry(0.14, 0.06, 0.9 - i * 0.06), M.stripe, 0.15 + i * 0.35, 0.49, 0));

  // 頭
  const head = parts.head = pivot(1.3, 0.12, 0); chest.add(head);
  head.rotation.z = -0.05;
  const jawSize = lv('trexJaw') ? 1.45 * sz('trexJaw') : 1;
  const skull = pivot(0, 0, 0); head.add(skull);
  skull.scale.setScalar(jawSize);
  skull.add(mesh(taper(0.95, 0.6, 0.62, 0.7, 0.65), M.skin, 0.42, 0.04, 0));
  for (const s of [-1, 1]) {
    skull.add(mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), M.accent, 0.28, 0.2, s * 0.3));
    skull.add(mesh(new THREE.BoxGeometry(0.06, 0.11, 0.06), M.pupil, 0.31, 0.2, s * 0.31));
  }
  const jaw = parts.jaw = pivot(0.08, -0.2, 0); skull.add(jaw);
  jaw.add(mesh(taper(0.8, 0.18, 0.5, 0.6, 0.6), M.belly, 0.38, -0.04, 0));
  if (lv('trexJaw')) { // 暴龍顎：一排利牙
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      skull.add(mesh(new THREE.ConeGeometry(0.04, 0.12, 4), M.tooth, 0.35 + i * 0.13, -0.24, s * (0.24 - i * 0.02)).rotateX(Math.PI));
      jaw.add(mesh(new THREE.ConeGeometry(0.035, 0.1, 4), M.tooth, 0.32 + i * 0.12, 0.08, s * (0.2 - i * 0.02)));
    }
    skull.add(mesh(new THREE.BoxGeometry(0.26, 0.07, 0.1), M.stripe, 0.27, 0.32, 0.22).rotateZ(-0.2));
    skull.add(mesh(new THREE.BoxGeometry(0.26, 0.07, 0.1), M.stripe, 0.27, 0.32, -0.22).rotateZ(-0.2));
  }
  if (lv('hornTrio')) { // 三角角
    const h = sz('hornTrio');
    for (const s of [-1, 1]) {
      const brow = mesh(new THREE.ConeGeometry(0.09 * h, 0.95 * h, 5), M.horn, 0.38, 0.5, s * 0.2);
      brow.rotation.set(s * -0.12, 0, -1.05);
      skull.add(brow);
    }
    const nose = mesh(new THREE.ConeGeometry(0.08 * h, 0.4 * h, 5), M.horn, 0.8, 0.24, 0);
    nose.rotation.z = -0.5;
    skull.add(nose);
  }
  if (lv('frill')) { // 頸盾
    const f = sz('frill');
    const frill = parts.frill = pivot(0.05 * jawSize, 0.2 * jawSize, 0); head.add(frill);
    frill.rotation.z = 0.85;
    frill.add(mesh(new THREE.CylinderGeometry(0.85 * f, 0.85 * f, 0.1, 6), M.accent, -0.05, 0.45 * f, 0).rotateZ(Math.PI / 2));
    frill.add(mesh(new THREE.CylinderGeometry(0.55 * f, 0.55 * f, 0.12, 6), M.stripe, -0.06, 0.45 * f, 0).rotateZ(Math.PI / 2));
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.45 + (i / 6) * Math.PI * 0.9;
      const sp = mesh(new THREE.ConeGeometry(0.08, 0.25, 4), M.horn, -0.05, 0.45 * f + Math.cos(a) * 0.9 * f, Math.sin(a) * 0.9 * f);
      sp.rotation.x = -a;
      frill.add(sp);
    }
  }
  if (lv('roarThroat')) { // 咆哮喉：紅色喉囊＋頸背刺
    const r = sz('roarThroat');
    const sac = mesh(new THREE.IcosahedronGeometry(0.3 * r, 0), M.accent, 0.2, -0.38, 0);
    sac.scale.set(1.3, 0.8, 1);
    head.add(sac);
    parts.sac = sac;
    for (let i = 0; i < 3; i++) chest.add(mesh(new THREE.ConeGeometry(0.08 * r, 0.32 * r, 4), M.accent, 1.0 + i * 0.15, 0.55, 0).rotateZ(-0.3));
  }
  if (lv('chargeInstinct')) { // 衝鋒本能：肩膀隆起＋棘
    const c = sz('chargeInstinct');
    chest.add(mesh(new THREE.IcosahedronGeometry(0.45 * c, 0), M.skin, 0.75, 0.45, 0));
    for (const s of [-1, 0, 1]) chest.add(mesh(new THREE.ConeGeometry(0.08 * c, 0.4 * c, 4), M.horn, 0.75 + s * 0.15, 0.85 * c, s * 0.18));
  }
  if (lv('thickHide')) { // 厚皮：背上一排骨板
    const k = sz('thickHide');
    for (let i = 0; i < 5; i++) {
      const host = i < 2 ? hips : chest;
      const x = i < 2 ? -0.35 + i * 0.5 : 0.1 + (i - 2) * 0.42;
      host.add(mesh(new THREE.BoxGeometry(0.32 * k, 0.16 * k, 0.32 * k), M.plate, x, 0.52, 0.28).rotateX(0.3));
      host.add(mesh(new THREE.BoxGeometry(0.32 * k, 0.16 * k, 0.32 * k), M.plate, x, 0.52, -0.28).rotateX(-0.3));
    }
  }

  if (lv('dorsalSpikes')) { // 背甲尖刺：背上一排高高的尖刺
    const k = sz('dorsalSpikes');
    for (let i = 0; i < 6; i++) {
      const host = i < 3 ? hips : chest, x = i < 3 ? -0.45 + i * 0.4 : 0.05 + (i - 3) * 0.38;
      host.add(mesh(new THREE.ConeGeometry(0.1 * k, (0.55 + (i % 2) * 0.15) * k, 4), M.horn, x, 0.62 + 0.2 * k, 0));
    }
  }
  if (lv('boneArmor')) { // 骨甲：側面一排厚骨板
    const k = sz('boneArmor');
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
      const host = i < 2 ? hips : chest, x = i < 2 ? -0.3 + i * 0.5 : 0.2 + (i - 2) * 0.5;
      host.add(mesh(new THREE.BoxGeometry(0.42 * k, 0.32 * k, 0.12), M.plate, x, 0.1, sd * 0.58));
    }
  }
  if (lv('packHunt')) { // 群獵：頭頂羽冠
    const k = sz('packHunt');
    for (let i = 0; i < 3; i++) skull.add(mesh(new THREE.BoxGeometry(0.12, (0.32 - i * 0.06) * k, 0.06), M.accent, 0.15 - i * 0.14, 0.42 + 0.1 * k, 0).rotateZ(0.4));
  }
  if (lv('swift')) { // 迅捷：身上的速度條紋
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) chest.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 0.02), M.accent, 0.3 + i * 0.12, 0.25 - i * 0.12, sd * 0.51).rotateZ(-0.3));
  }

  // ---- 動物小特徵（只限這局）----
  if (al('mammoth')) { // 長毛：身體兩側垂下長毛
    const k = asz('mammoth');
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) {
      const host = i < 2 ? hips : chest, x = i < 2 ? -0.4 + i * 0.45 : 0.1 + (i - 2) * 0.4;
      host.add(mesh(new THREE.BoxGeometry(0.34, 0.55 * k, 0.1), M.fur, x, -0.25, sd * 0.5));
    }
    for (let i = 0; i < 3; i++) chest.add(mesh(new THREE.BoxGeometry(0.3, 0.2 * k, 0.8), M.fur, 0.2 + i * 0.35, 0.5, 0));
  }
  if (al('smilodon')) { // 劍齒：上顎兩根長劍齒
    const k = asz('smilodon');
    for (const sd of [-1, 1]) skull.add(mesh(new THREE.ConeGeometry(0.06 * k, 0.55 * k, 4), M.tooth, 0.62, -0.32 * k, sd * 0.2).rotateX(Math.PI));
  }
  if (al('direwolf')) { // 狼鬃：脖子一圈灰色鬃毛
    const k = asz('direwolf');
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.55 + (i / 8) * Math.PI * 1.1;
      chest.add(mesh(new THREE.ConeGeometry(0.11 * k, 0.45 * k, 4), M.mane, 1.15, 0.15 + Math.cos(a) * 0.42, Math.sin(a) * 0.45).rotateX(-a).rotateZ(0.6));
    }
  }
  if (al('glyptodon')) { // 背殼：屁股上一片圓殼
    const k = asz('glyptodon');
    const dome = new THREE.SphereGeometry(0.75 * k, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1.25, 0.7, 0.95);
    hips.add(mesh(dome, M.shell, -0.05, 0.3, 0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; hips.add(mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), M.plate, -0.05 + Math.cos(a) * 0.45 * k, 0.3 + 0.42 * k, Math.sin(a) * 0.35 * k)); }
  }
  if (al('crocodile')) { // 鱗甲：背上兩排鱗片
    const k = asz('crocodile');
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) {
      const host = i < 3 ? hips : chest, x = i < 3 ? -0.5 + i * 0.35 : 0.1 + (i - 3) * 0.35;
      host.add(mesh(new THREE.BoxGeometry(0.2 * k, 0.12 * k, 0.16 * k), M.scale, x, 0.5, sd * 0.2));
    }
  }
  if (al('porcupine')) { // 棘刺：背上往後倒的長刺
    const k = asz('porcupine');
    for (let i = 0; i < 10; i++) {
      const host = i < 5 ? hips : chest, x = i < 5 ? -0.5 + i * 0.2 : 0.05 + (i - 5) * 0.2;
      host.add(mesh(new THREE.ConeGeometry(0.035, 0.6 * k, 3), i % 2 ? M.quill : M.quillDark, x, 0.65, ((i % 3) - 1) * 0.22).rotateZ(1.0));
    }
  }
  if (al('cheetah')) { // 斑點：身上一堆深色斑點
    const n = 3 + al('cheetah') * 2;
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
      const host = i % 2 ? hips : chest;
      host.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.02), M.spot, -0.3 + (i * 0.37) % 1.0, 0.2 - (i % 3) * 0.15, sd * (host === hips ? 0.49 : 0.44)));
    }
  }

  // 尾巴（粗尾：更粗更長，尾端有骨刺）
  const tailThick = lv('thickTail') ? 1.2 * sz('thickTail') : 1;
  let parent = hips; let px = -0.65; let size = 0.72 * tailThick;
  parts.tail = [];
  const segs = lv('thickTail') ? 6 : 5;
  for (let i = 0; i < segs; i++) {
    const seg = pivot(px, i === 0 ? 0.05 : 0, 0); parent.add(seg);
    seg.rotation.z = i === 0 ? 0.15 : 0.02;
    const len = (0.62 - i * 0.05) * (lv('thickTail') ? 1.15 : 1);
    seg.add(mesh(taper(len, size, size * 0.95, 0.72, 0.72), M.skin, -len / 2, 0, 0).rotateY(Math.PI));
    if (i === segs - 1 && lv('thickTail')) {
      for (const s of [-1, 1]) seg.add(mesh(new THREE.ConeGeometry(0.07, 0.35, 4), M.horn, -len * 0.7, 0.05, s * 0.18).rotateX(s * 1.2));
    }
    parts.tail.push(seg);
    parent = seg; px = -len; size *= 0.72;
  }
  if (lv('clubTail')) { // 尾錘
    const k = sz('clubTail');
    const club = pivot(px, 0, 0); parent.add(club);
    club.add(mesh(new THREE.DodecahedronGeometry(0.32 * k, 0), M.plate, -0.15, 0, 0));
    for (const sd of [-1, 1]) club.add(mesh(new THREE.DodecahedronGeometry(0.2 * k, 0), M.plate, -0.15, 0, sd * 0.22 * k));
  }

  // 四條腿
  parts.legs = [];
  const addLeg = (host, x, z, upper, lower, front, w) => {
    const top = pivot(x, -0.3, z); host.add(top);
    top.add(mesh(taper(upper, 0.42 * w, 0.38 * w, 0.75, 0.8).rotateZ(-Math.PI / 2), M.skin, 0, -upper / 2, 0));
    const knee = pivot(0, -upper, 0); top.add(knee);
    knee.add(mesh(new THREE.BoxGeometry(0.28 * w, lower, 0.3 * w), M.skin, 0, -lower / 2, 0));
    const foot = pivot(0, -lower, 0); knee.add(foot);
    foot.add(mesh(new THREE.BoxGeometry(0.42 * w, 0.12, 0.38 * w), M.skin, 0.08, -0.06, 0));
    for (const t of [-1, 0, 1]) foot.add(mesh(new THREE.ConeGeometry(0.04, 0.12, 4), M.claw, 0.32, -0.06, t * 0.12).rotateZ(-Math.PI / 2));
    if (lv('sickleClaw')) { const c = mesh(new THREE.ConeGeometry(0.07, 0.4 * sz('sickleClaw'), 4), M.claw, 0.15, 0.12, 0); c.rotation.z = -0.5; foot.add(c); }
    parts.legs.push({ top, knee, foot, side: Math.sign(z), front });
  };
  for (const s of [-1, 1]) {
    addLeg(hips, -0.05, s * 0.48, 0.5 * legBoost, 0.42 * legBoost, false, lv('strongLegs') ? 1.3 : 1);
    addLeg(chest, 0.95, s * 0.48, 0.48, 0.4, true, 1);
  }

  root.userData.parts = parts;
  settleOnGround(root, hips);
  return root;
}

// 動畫介面同暴龍／三角龍；ex.sfx = 目前招式種類（bite 咬、stab 角刺、swing 甩尾、charge 衝撞）
export function animateCreature(m, state, t, k = 0, speed = 1, ex = {}) {
  const P = m.userData.parts;
  const by = m.userData.baseY;
  const breathe = Math.sin(t * 2);
  P.hips.position.set(0, by + breathe * 0.02, 0);
  P.hips.rotation.set(0, 0, 0);
  P.chest.rotation.x = 0; P.chest.rotation.y = 0;
  P.head.rotation.set(0, 0, -0.05 + Math.sin(t * 1.1) * 0.04);
  P.head.position.x = 1.3;
  P.jaw.rotation.z = -0.04 - Math.max(0, breathe) * 0.04;
  P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 1.7 - i * 0.6) * (0.06 + i * 0.03); s.rotation.z = i === 0 ? 0.15 : 0.02; });
  P.legs.forEach((L) => { L.top.rotation.z = 0; L.knee.rotation.z = 0; });
  if (P.sac) P.sac.scale.set(1.3, 0.8, 1);
  const brace = (a) => {
    P.hips.position.y -= a * 0.2;
    P.legs.forEach((L) => { L.top.rotation.z = (L.front ? -0.25 : 0.2) * a; L.knee.rotation.z = (L.front ? 0.35 : -0.3) * a; });
  };
  const thrust = (a) => { P.head.position.x = 1.3 + a * 0.35; P.hips.position.x = a * 0.15; };
  const bite = (wind, strike, big) => {
    P.jaw.rotation.z = -wind * (big ? 1.0 : 0.8) - 0.04;
    P.head.rotation.z += wind * 0.3 - strike * 0.35;
    thrust(strike * (big ? 1.2 : 1));
  };

  switch (state) {
    case 'walk': {
      const f = 7 * Math.max(speed, 0.4);
      P.legs.forEach((L) => {
        const ph = t * f + ((L.side > 0) !== L.front ? Math.PI : 0);
        L.top.rotation.z = Math.sin(ph) * 0.45;
        L.knee.rotation.z = Math.max(0, Math.cos(ph)) * (L.front ? 0.35 : -0.35);
      });
      P.hips.position.y = by - Math.abs(Math.sin(t * f)) * 0.05;
      P.hips.rotation.y = Math.sin(t * f) * 0.06; // 爬行獸扭身體
      P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * f * 0.5 - i * 0.6) * (0.12 + i * 0.04); });
      break;
    }
    case 'light': {
      const step = ex.step ?? 0, big = step === 2;
      const { wind, strike } = big ? phases(k, 0.33, 0.5) : phases(k, 0.3, 0.5);
      if (ex.sfx === 'stab') { // 角刺／上挑
        P.head.rotation.z += big ? -wind * 0.5 + strike * 0.9 : wind * 0.25 - strike * 0.4;
        P.head.rotation.y = big ? 0 : (step === 0 ? -1 : 1) * (wind * 0.3 - strike * 0.25);
        thrust(strike);
      } else {
        bite(wind, strike, big);
        P.head.rotation.y = big ? 0 : (step === 0 ? -1 : 1) * (wind * 0.25 - strike * 0.35);
      }
      brace(wind * (big ? 1 : 0.5));
      break;
    }
    case 'heavy': {
      if (ex.sfx === 'swing') { // 甩尾：原地轉一圈
        const a = clamp01(k / 0.36), b = clamp01((k - 0.36) / 0.28);
        P.hips.rotation.y = k < 0.36 ? -0.5 * a : -0.5 + (Math.PI * 2 + 0.5) * (1 - (1 - b) ** 3);
        P.tail.forEach((s, i) => { s.rotation.y = -Math.sin(Math.PI * b) * 0.15 * (i + 1); });
        brace(a * (1 - b) * 0.6);
      } else { // 猛撲／衝撞
        const { wind, strike } = phases(k, 0.36, 0.66);
        P.head.rotation.z += -wind * 0.4 - strike * 0.3;
        P.hips.position.x = -wind * 0.25 + strike * 0.4;
        P.hips.position.y = by - wind * 0.15;
        P.jaw.rotation.z = ex.sfx === 'charge' && !P.frill ? -strike * 0.6 : -0.04;
        P.legs.forEach((L) => { L.top.rotation.z = L.front ? -strike * 0.4 : wind * 0.3 * Math.sin(t * 22) - strike * 0.4; });
      }
      break;
    }
    case 'block': {
      const a = Math.min(1, k * 1.5);
      P.head.rotation.z += -a * 0.45;
      P.head.position.x = 1.3 - a * 0.15;
      brace(a);
      break;
    }
    case 'dodge': {
      const s = Math.sin(Math.PI * k);
      P.hips.position.y = by + s * 0.25;
      P.hips.rotation.x = s * 0.2;
      P.legs.forEach((L) => { L.top.rotation.z = (L.front ? -1 : 1) * s * 0.4; });
      break;
    }
    case 'hit': {
      const s = Math.sin(Math.PI * Math.min(1, k * 1.3));
      P.head.rotation.z += s * 0.4;
      P.jaw.rotation.z = -s * 0.4;
      P.hips.position.x = -s * 0.3;
      P.hips.rotation.z = s * 0.1;
      break;
    }
    case 'stun': {
      const w = Math.sin(t * 9);
      P.head.rotation.y = w * 0.35;
      P.head.rotation.x = w * 0.2;
      P.hips.position.y -= 0.12;
      break;
    }
    case 'down': case 'ko': {
      const s = state === 'ko' ? Math.min(k, 1) : Math.min(1, k * 4);
      P.hips.rotation.x = s * 1.5;
      P.hips.position.y = by - s * (by - 0.7);
      P.legs.forEach((L, i) => { L.top.rotation.z = s * (0.3 + (i % 2) * 0.3); });
      break;
    }
    case 'getup': {
      const s = 1 - k;
      P.hips.rotation.x = s * 1.5;
      P.hips.position.y = by - s * (by - 0.7);
      break;
    }
    case 'grab': bite(k, 0, true); thrust(k * 0.7); break;
    case 'grabWhiff': thrust((1 - k) * 0.8); break;
    case 'throw': {
      const up = Math.sin(Math.PI * Math.min(1, k * 1.2));
      P.jaw.rotation.z = -0.2;
      P.head.rotation.z += -0.3 + up * 1.0;
      P.head.rotation.y = Math.sin(k * Math.PI * 3) * 0.5 * (1 - k);
      brace(1 - up * 0.5);
      break;
    }
    case 'grabbed': {
      P.hips.rotation.x = 0.5 + Math.sin(t * 14) * 0.15;
      P.legs.forEach((L, i) => { L.top.rotation.z = Math.sin(t * 16 + i * 2) * 0.6; });
      break;
    }
    case 'special': {
      if (ex.sfx === 'roar') { // 仰頭吼 → 撲咬
        const roar = clamp01(k / 0.22), biteK = clamp01((k - 0.58) / 0.17);
        const up = roar * (1 - biteK);
        P.head.rotation.z += up * 0.7;
        P.jaw.rotation.z = -up * 1.1 - biteK * (1 - biteK) * 3;
        if (P.sac) P.sac.scale.set(1.3 + up * 0.8, 0.8 + up * 0.6, 1 + up * 0.6);
        thrust(Math.sin(Math.PI * biteK) * 1.4);
      } else { // 連續衝撞
        const local = (ex.time ?? 0) % 0.58;
        const wind = clamp01(local / 0.16), dash = local >= 0.16 && local < 0.48 ? 1 : 0;
        P.head.rotation.z += -0.5 * Math.max(wind, dash);
        P.legs.forEach((L) => { L.top.rotation.z = Math.sin(t * 28 + (L.front ? 0 : Math.PI)) * 0.55 * dash; });
      }
      break;
    }
  }
}
