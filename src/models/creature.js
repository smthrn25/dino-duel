import * as THREE from 'three';
import { taper, materials, mesh, pivot, settleOnGround, phases, clamp01 } from './kit.js';
import { LEVEL, TRAITS } from '../data/traits.js';
import { SPECIES } from '../data/species.js';

// 進化模式的生物：一隻原始爬行獸，吸收的特徵會長出對應部位（等級越高部位越大）
// genome.traits = { 特徵 id: 等級 }
export function buildCreature(colors = {}, genome = { traits: {} }) {
  const T = genome.traits || {};
  const lv = (id) => T[id] || 0;
  const sz = (id) => 1 + LEVEL.scalePerLevel * (lv(id) - 1); // 部位放大倍率
  const M = materials({ skin: colors.skin ?? 0x2f8f83, belly: colors.belly ?? 0xd6e3b0, stripe: colors.stripe ?? 0x1d4f48,
    accent: colors.accent ?? 0xffd36b, horn: 0xefe3c4, plate: colors.stripe ?? 0x1d4f48,
    fur: 0xc07a3e, furDark: 0x8a5228, fang: 0xfffbef, mane: 0xe8eaf2, shell: 0xe0ad52, shellDark: 0x6b4a22,
    scale: 0xc9dc4a, quill: 0xfffbef, quillDark: 0x1a1410, gold: 0xf2b53c, spot: 0x16100a,
    aquaFin: 0x5ab0e8, gillRed: 0xff4a5a, bone: 0xe8e0c8, electro: 0x7af0ff });
  M.electro.emissive = new THREE.Color(0x3ab0d0);
  // 動物部位的材質記下是哪種動物，拿到時畫面層可以讓它發光
  for (const [k, ids] of Object.entries({ mammoth: ['fur', 'furDark'], smilodon: ['fang'], direwolf: ['mane'], glyptodon: ['shell', 'shellDark'],
    crocodile: ['scale'], porcupine: ['quill', 'quillDark'], cheetah: ['gold', 'spot'] })) for (const id of ids) M[id].userData.animal = k;
  // 部位格子：每一格用那種恐龍自己的顏色，一眼看得出是哪幾種恐龍拼起來的
  const SP = {};
  for (const [id, sp] of Object.entries(SPECIES)) SP[id] = materials({ skin: sp.colors.skin, belly: sp.colors.belly, stripe: sp.colors.stripe, accent: sp.colors.frillColor ?? sp.colors.feather ?? sp.colors.plate ?? sp.colors.belly, plate: sp.colors.plate ?? sp.colors.stripe });
  const inSlot = (slot) => Object.keys(T).find((t) => T[t] > 0 && TRAITS[t]?.slot === slot);
  const slotM = (slot) => { const t = inSlot(slot); return t ? SP[TRAITS[t].source] : M; };
  const headM = slotM('head'), neckM = slotM('neck'), backM = slotM('back'), bodyM = slotM('body'), frontM = slotM('front'), hindM = slotM('hind'), tailM = slotM('tail');
  const bulk = lv('thickHide') ? 1.18 + 0.05 * lv('thickHide') : lv('boneArmor') ? 1.1 : lv('swift') ? 0.88 : 1; // 身體粗細
  const A = genome.animals || {}; // 這局打獸群拿到的動物小特徵 { 動物 id: 等級 }
  const al = (id) => A[id] || 0;
  const asz = (id) => 0.85 + 0.15 * al(id); // 動物部位：Lv1 1.0 → Lv3 1.3
  const root = new THREE.Group();
  const parts = {};

  // 強壯後腿：後腿變長，身體前傾像要撲出去
  const legBoost = lv('strongLegs') ? 1.5 * sz('strongLegs') : lv('sickleClaw') ? 1.2 : 1;

  const hips = parts.hips = pivot(0, 1.1, 0); root.add(hips);
  hips.add(mesh(taper(1.3, 0.95 * bulk, 1.05 * bulk, 0.95, 0.95), bodyM.skin, 0, 0, 0));
  hips.add(mesh(taper(1.1, 0.25, 0.85, 0.9, 0.9), M.belly, 0.05, -0.42, 0));
  const chest = parts.chest = pivot(0.65, 0, 0); hips.add(chest);
  chest.rotation.z = lv('strongLegs') ? -0.18 : -0.04;
  chest.add(mesh(taper(1.3, 0.95 * bulk, 1.0 * bulk, 0.85, 0.85), bodyM.skin, 0.6, 0, 0));
  chest.add(mesh(taper(1.1, 0.25, 0.8, 0.85, 0.85), M.belly, 0.6, -0.42, 0));
  for (let i = 0; i < 3; i++) chest.add(mesh(new THREE.BoxGeometry(0.14, 0.06, 0.9 - i * 0.06), bodyM.stripe, 0.15 + i * 0.35, 0.49 * bulk, 0));

  // 頭
  const head = parts.head = pivot(1.3, 0.12, 0); chest.add(head);
  head.rotation.z = -0.05;
  const jawSize = lv('trexJaw') ? 1.85 * sz('trexJaw') : lv('hornTrio') ? 1.25 * sz('hornTrio') : 1; // 暴龍頭超大
  const skull = pivot(0, 0, 0); head.add(skull);
  skull.scale.setScalar(jawSize);
  if (lv('packHunt')) skull.scale.set(1.35 * sz('packHunt'), 0.8, 0.75); // 迅猛龍頭：細長
  skull.add(mesh(taper(0.95, 0.6, 0.62, lv('trexJaw') ? 0.9 : 0.7, 0.65), headM.skin, 0.42, 0.04, 0));
  for (const s of [-1, 1]) {
    skull.add(mesh(new THREE.BoxGeometry(0.14, 0.14, 0.05), M.accent, 0.28, 0.2, s * 0.3));
    skull.add(mesh(new THREE.BoxGeometry(0.06, 0.11, 0.06), M.pupil, 0.31, 0.2, s * 0.31));
  }
  const jaw = parts.jaw = pivot(0.08, -0.2, 0); skull.add(jaw);
  jaw.add(mesh(taper(0.8, 0.18, 0.5, 0.6, 0.6), headM.belly, 0.38, -0.04, 0));
  if (lv('trexJaw')) { // 暴龍顎：一排利牙
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      skull.add(mesh(new THREE.ConeGeometry(0.055, 0.18, 4), M.tooth, 0.35 + i * 0.13, -0.26, s * (0.25 - i * 0.02)).rotateX(Math.PI));
      jaw.add(mesh(new THREE.ConeGeometry(0.05, 0.15, 4), M.tooth, 0.32 + i * 0.12, 0.1, s * (0.21 - i * 0.02)));
    }
    skull.add(mesh(new THREE.BoxGeometry(0.3, 0.1, 0.12), headM.stripe, 0.27, 0.34, 0.22).rotateZ(-0.2));
    skull.add(mesh(new THREE.BoxGeometry(0.3, 0.1, 0.12), headM.stripe, 0.27, 0.34, -0.22).rotateZ(-0.2));
    skull.add(mesh(new THREE.BoxGeometry(0.55, 0.16, 0.5), headM.skin, 0.25, 0.3, 0)); // 方方的大頭頂
  }
  if (lv('hornTrio')) { // 三角角
    const h = sz('hornTrio');
    for (const s of [-1, 1]) {
      const brow = mesh(new THREE.ConeGeometry(0.11 * h, 1.2 * h, 5), M.horn, 0.38, 0.55, s * 0.2);
      brow.rotation.set(s * -0.12, 0, -1.05);
      skull.add(brow);
    }
    const nose = mesh(new THREE.ConeGeometry(0.08 * h, 0.4 * h, 5), M.horn, 0.8, 0.24, 0);
    nose.rotation.z = -0.5;
    skull.add(nose);
    skull.add(mesh(new THREE.ConeGeometry(0.16, 0.3, 4), headM.stripe, 0.92, -0.06, 0).rotateZ(-Math.PI / 2)); // 鳥喙
  }
  if (inSlot('neck')) chest.add(mesh(new THREE.BoxGeometry(0.55, 0.8 * bulk, 0.85 * bulk), neckM.skin, 1.12, 0.05, 0)); // 脖子換成那種恐龍的顏色
  if (lv('frill')) { // 頸盾
    const f = 1.3 * sz('frill');
    const frill = parts.frill = pivot(0.05 * jawSize, 0.2 * jawSize, 0); head.add(frill);
    frill.rotation.z = 0.85;
    frill.add(mesh(new THREE.CylinderGeometry(0.85 * f, 0.85 * f, 0.1, 6), neckM.accent, -0.05, 0.45 * f, 0).rotateZ(Math.PI / 2));
    frill.add(mesh(new THREE.CylinderGeometry(0.55 * f, 0.55 * f, 0.12, 6), neckM.stripe, -0.06, 0.45 * f, 0).rotateZ(Math.PI / 2));
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.45 + (i / 6) * Math.PI * 0.9;
      const sp = mesh(new THREE.ConeGeometry(0.08, 0.25, 4), M.horn, -0.05, 0.45 * f + Math.cos(a) * 0.9 * f, Math.sin(a) * 0.9 * f);
      sp.rotation.x = -a;
      frill.add(sp);
    }
  }
  if (lv('roarThroat')) { // 咆哮喉：紅色喉囊＋頸背刺
    const r = 1.35 * sz('roarThroat');
    const sac = mesh(new THREE.IcosahedronGeometry(0.3 * r, 0), M.gillRed, 0.2, -0.38, 0);
    sac.scale.set(1.3, 0.8, 1);
    head.add(sac);
    parts.sac = sac;
    for (let i = 0; i < 4; i++) chest.add(mesh(new THREE.ConeGeometry(0.09 * r, 0.36 * r, 4), neckM.stripe, 0.95 + i * 0.13, 0.55 * bulk, 0).rotateZ(-0.3));
  }
  if (lv('chargeInstinct')) { // 衝鋒本能：肩膀隆起＋棘
    const c = 1.35 * sz('chargeInstinct');
    chest.add(mesh(new THREE.IcosahedronGeometry(0.45 * c, 0), backM.skin, 0.75, 0.45 * bulk, 0));
    for (const s of [-1, 0, 1]) chest.add(mesh(new THREE.ConeGeometry(0.08 * c, 0.4 * c, 4), M.horn, 0.75 + s * 0.15, 0.85 * c, s * 0.18));
  }
  if (lv('thickHide')) { // 厚皮：背上一排骨板
    const k = sz('thickHide');
    for (let i = 0; i < 5; i++) {
      const host = i < 2 ? hips : chest;
      const x = i < 2 ? -0.35 + i * 0.5 : 0.1 + (i - 2) * 0.42;
      host.add(mesh(new THREE.BoxGeometry(0.34 * k, 0.18 * k, 0.34 * k), bodyM.stripe, x, 0.52 * bulk, 0.3 * bulk).rotateX(0.3));
      host.add(mesh(new THREE.BoxGeometry(0.34 * k, 0.18 * k, 0.34 * k), bodyM.stripe, x, 0.52 * bulk, -0.3 * bulk).rotateX(-0.3));
    }
  }

  if (lv('dorsalSpikes')) { // 背甲尖刺：背上一排高高的尖刺
    const k = 1.3 * sz('dorsalSpikes');
    for (let i = 0; i < 6; i++) {
      const host = i < 3 ? hips : chest, x = i < 3 ? -0.45 + i * 0.4 : 0.05 + (i - 3) * 0.38;
      host.add(mesh(new THREE.ConeGeometry(0.13 * k, (0.7 + (i % 2) * 0.2) * k, 4), M.horn, x, (0.62 + 0.25 * k) * bulk, 0));
      host.add(mesh(new THREE.BoxGeometry(0.36, 0.12, 0.7 * bulk), backM.plate, x, 0.5 * bulk, 0)); // 背甲底板
    }
  }
  if (lv('boneArmor')) { // 骨甲：側面一排厚骨板
    const k = sz('boneArmor');
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
      const host = i < 2 ? hips : chest, x = i < 2 ? -0.3 + i * 0.5 : 0.2 + (i - 2) * 0.5;
      host.add(mesh(new THREE.BoxGeometry(0.46 * k, 0.38 * k, 0.14), bodyM.plate, x, 0.1, sd * 0.6 * bulk));
      host.add(mesh(new THREE.ConeGeometry(0.06 * k, 0.22 * k, 4), M.horn, x, 0.1, sd * 0.72 * bulk).rotateX(sd * Math.PI / 2));
    }
  }
  if (lv('packHunt')) { // 群獵：頭頂羽冠
    const k = sz('packHunt');
    for (let i = 0; i < 4; i++) skull.add(mesh(new THREE.BoxGeometry(0.14, (0.42 - i * 0.07) * k, 0.07), headM.accent, 0.2 - i * 0.13, 0.42 + 0.12 * k, 0).rotateZ(0.5)); // 羽冠
  }
  if (lv('swift')) { // 迅捷：身上的速度條紋
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) for (const host of [hips, chest]) host.add(mesh(new THREE.BoxGeometry(0.55, 0.07, 0.03), bodyM.accent, (host === chest ? 0.3 : -0.2) + i * 0.13, 0.3 - i * 0.12, sd * 0.47 * bulk).rotateZ(-0.35)); // 迅捷紋
  }

  // ---- 動物小特徵（只限這局）：放大、跟綠色身體對比強、從上往下看得到 ----
  const halves = [[hips, 0], [chest, 0.6]]; // 兩段身體的中心 x
  if (al('mammoth')) { // 長毛：一撮一撮往後倒的毛簇蓋滿背，兩側和肚子垂下長短不一的毛束
    const k = asz('mammoth');
    const rnd = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }; // 固定亂數：每次長得一樣
    let n = 0;
    const lock = (top, bottom, len) => new THREE.CylinderGeometry(top * k, bottom * k, len, 5); // 一撮毛：上寬下窄、鈍頭（不像刺）
    for (const [host, cx] of halves) {
      host.add(mesh(new THREE.BoxGeometry(1.32, 0.62, 1.16), M.fur, cx, 0.2, 0)); // 底層毛皮蓋住上半身
      for (let ix = 0; ix < 5; ix++) for (let iz = 0; iz < 4; iz++) { // 背毛：往後、往外倒
        const r = rnd(++n), z = -0.42 + iz * 0.28;
        const tuft = mesh(lock(0.05, 0.17, (0.5 + r * 0.3) * k), (ix + iz) % 3 ? M.fur : M.furDark,
          cx - 0.6 + ix * 0.3 + r * 0.08, 0.5 + 0.06 * k, z);
        tuft.rotation.set(-z * 1.4, r * 0.8, 1.25 + r * 0.25);
        host.add(tuft);
      }
      for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) { // 兩側垂毛
        const r = rnd(++n), len = (0.55 + r * 0.45) * k;
        const strand = mesh(lock(0.15, 0.05, len), i % 2 ? M.furDark : M.fur,
          cx - 0.6 + i * 0.24, 0.05 - len / 2, sd * (0.55 + 0.04 * k));
        strand.rotation.set(sd * (0.12 + r * 0.15), 0, (r - 0.5) * 0.4);
        host.add(strand);
      }
      for (let i = 0; i < 4; i++) { // 肚子下的毛
        const r = rnd(++n), len = (0.35 + r * 0.3) * k;
        const strand = mesh(lock(0.16, 0.06, len), M.furDark, cx - 0.45 + i * 0.3, -0.4 - len / 2, (r - 0.5) * 0.5);
        host.add(strand);
      }
    }
    for (let i = 0; i < 5; i++) { // 頭頂一撮亂毛
      const r = rnd(++n);
      const tuft = mesh(lock(0.04, 0.12, (0.35 + r * 0.2) * k), M.fur, 0.2 + (i % 3) * 0.12, 0.42, (i - 2) * 0.12);
      tuft.rotation.set((i - 2) * -0.35, 0, 0.9 + r * 0.4);
      skull.add(tuft);
    }
  }
  if (al('smilodon')) { // 劍齒：兩根超長白劍齒往前下方伸出嘴外
    const k = asz('smilodon');
    for (const sd of [-1, 1]) {
      const g = new THREE.ConeGeometry(0.14 * k, 1.3 * k, 5);
      g.translate(0, 0.65 * k, 0); g.rotateX(Math.PI - sd * 0.25); g.rotateZ(0.85);
      skull.add(mesh(g, M.fang, 0.72, -0.1, sd * 0.24));
      skull.add(mesh(new THREE.BoxGeometry(0.3, 0.12, 0.14), M.fang, 0.72, -0.12, sd * 0.24)); // 牙根
    }
  }
  if (al('direwolf')) { // 狼鬃：脖子一整圈淺色大鬃毛，背上也有
    const k = asz('direwolf');
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI * 0.75 + (i / 12) * Math.PI * 1.5;
      const c = mesh(new THREE.ConeGeometry(0.22 * k, 1.0 * k, 4), M.mane, 1.15, 0.05 + Math.cos(a) * 0.55, Math.sin(a) * 0.6);
      c.rotateX(a); c.rotateZ(0.55);
      chest.add(c);
    }
    for (let i = 0; i < 4; i++) for (const sd of [-1, 0, 1]) chest.add(mesh(new THREE.ConeGeometry(0.16 * k, 0.75 * k, 4), M.mane, 0.9 - i * 0.3, 0.72, sd * 0.25).rotateZ(0.8));
  }
  if (al('glyptodon')) { // 背殼：屁股上一大片金色圓殼＋深色甲片
    const k = asz('glyptodon');
    const dome = new THREE.SphereGeometry(0.85 * k, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1.35, 0.75, 1.05);
    hips.add(mesh(dome, M.shell, -0.05, 0.3, 0));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; hips.add(mesh(new THREE.CylinderGeometry(0.16 * k, 0.16 * k, 0.08, 6), M.shellDark, -0.05 + Math.cos(a) * 0.55 * k, 0.3 + 0.5 * k, Math.sin(a) * 0.42 * k)); }
    hips.add(mesh(new THREE.CylinderGeometry(0.2 * k, 0.2 * k, 0.08, 6), M.shellDark, -0.05, 0.3 + 0.64 * k, 0));
  }
  if (al('crocodile')) { // 鱗甲：背中央一排黃綠高鱗脊＋兩排大鱗片
    const k = asz('crocodile');
    for (const [host, cx] of halves) {
      for (let i = 0; i < 3; i++) {
        host.add(mesh(new THREE.ConeGeometry(0.13 * k, 0.42 * k, 4), M.scale, cx - 0.4 + i * 0.4, 0.62 + 0.1 * k, 0));
        for (const sd of [-1, 1]) host.add(mesh(new THREE.BoxGeometry(0.3 * k, 0.14, 0.26 * k), M.scale, cx - 0.4 + i * 0.4, 0.5, sd * 0.32));
      }
    }
  }
  if (al('porcupine')) { // 棘刺：滿背黑白相間的長刺往後豎起
    const k = asz('porcupine');
    for (let i = 0; i < 18; i++) {
      const [host, cx] = halves[i < 9 ? 0 : 1], j = i % 9;
      const q = mesh(new THREE.ConeGeometry(0.06 * k, 1.05 * k, 4), i % 2 ? M.quill : M.quillDark, cx - 0.45 + (j % 3) * 0.45, 0.75, (Math.floor(j / 3) - 1) * 0.3);
      q.rotation.set((Math.floor(j / 3) - 1) * -0.45, 0, 0.75);
      host.add(q);
    }
  }
  if (al('cheetah')) { // 斑點：背上一片金黃底＋黑色斑點（從上面看得到）
    const n = 4 + al('cheetah') * 2;
    for (const [host, cx] of halves) {
      host.add(mesh(new THREE.BoxGeometry(1.22, 0.06, 1.0), M.gold, cx, 0.5, 0));
      for (let i = 0; i < n; i++) host.add(mesh(new THREE.BoxGeometry(0.17, 0.05, 0.17), M.spot, cx - 0.5 + ((i * 0.37) % 1.0), 0.55, -0.38 + ((i * 0.53) % 0.8)));
    }
    skull.add(mesh(new THREE.BoxGeometry(0.55, 0.05, 0.5), M.gold, 0.4, 0.36, 0));
    for (const sd of [-1, 1]) skull.add(mesh(new THREE.BoxGeometry(0.08, 0.3, 0.03), M.spot, 0.55, 0.05, sd * 0.33)); // 淚痕
  }

  // ---- 水生階段帶上來的特徵（打倒滄龍 4 選 1）----
  const aq = genome.aquaTrait;
  if (aq === 'fin') { // 鰭：背上一片大背鰭＋前腳旁小鰭
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 3), M.aquaFin);
    fin.scale.set(1.6, 1, 0.25); fin.position.set(0.1, 0.95, 0); chest.add(fin);
    for (const sd of [-1, 1]) chest.add(mesh(new THREE.ConeGeometry(0.15, 0.5, 3), M.aquaFin, 0.9, -0.1, sd * 0.55).rotateX(sd * 1.2));
  }
  if (aq === 'gill') for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) chest.add(mesh(new THREE.BoxGeometry(0.06, 0.4, 0.04), M.gillRed, 1.05 + i * 0.1, 0.1, sd * 0.47)); // 鰓：脖子兩側紅色鰓裂
  if (aq === 'boneJaw') { // 骨板大嘴：頭上一片片骨甲
    for (let i = 0; i < 3; i++) skull.add(mesh(new THREE.BoxGeometry(0.28, 0.08, 0.66), M.bone, 0.2 + i * 0.25, 0.36, 0));
    for (const sd of [-1, 1]) skull.add(mesh(new THREE.BoxGeometry(0.6, 0.22, 0.06), M.bone, 0.45, 0.02, sd * 0.33));
  }
  if (aq === 'electro') for (let i = 0; i < 6; i++) skull.add(mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), M.electro, 0.6 + (i % 3) * 0.12, 0.25, (i < 3 ? -1 : 1) * 0.2)); // 電感應：吻部發光的小點

  // 尾巴（粗尾：更粗更長，尾端有骨刺）
  const tailThick = lv('thickTail') ? 1.45 * sz('thickTail') : lv('clubTail') ? 1.1 : 1;
  let parent = hips; let px = -0.65; let size = 0.72 * tailThick;
  parts.tail = [];
  const segs = lv('thickTail') ? 6 : 5;
  for (let i = 0; i < segs; i++) {
    const seg = pivot(px, i === 0 ? 0.05 : 0, 0); parent.add(seg);
    seg.rotation.z = i === 0 ? 0.15 : 0.02;
    const len = (0.62 - i * 0.05) * (lv('thickTail') ? 1.15 : 1);
    seg.add(mesh(taper(len, size, size * 0.95, 0.72, 0.72), tailM.skin, -len / 2, 0, 0).rotateY(Math.PI));
    if (i === segs - 1 && lv('thickTail')) {
      for (const s of [-1, 1]) seg.add(mesh(new THREE.ConeGeometry(0.07, 0.35, 4), M.horn, -len * 0.7, 0.05, s * 0.18).rotateX(s * 1.2));
    }
    parts.tail.push(seg);
    parent = seg; px = -len; size *= 0.72;
  }
  if (lv('clubTail')) { // 尾錘
    const k = 1.6 * sz('clubTail');
    const club = pivot(px, 0, 0); parent.add(club);
    club.add(mesh(new THREE.DodecahedronGeometry(0.32 * k, 0), tailM.plate, -0.2 * k, 0, 0));
    for (const sd of [-1, 1]) club.add(mesh(new THREE.DodecahedronGeometry(0.2 * k, 0), tailM.plate, -0.2 * k, 0, sd * 0.24 * k));
  }

  // 四條腿
  parts.legs = [];
  const addLeg = (host, x, z, upper, lower, front, w) => {
    const LM = front ? frontM : hindM;
    const top = pivot(x, -0.3, z); host.add(top);
    top.add(mesh(taper(upper, 0.42 * w, 0.38 * w, 0.75, 0.8).rotateZ(-Math.PI / 2), LM.skin, 0, -upper / 2, 0));
    const knee = pivot(0, -upper, 0); top.add(knee);
    knee.add(mesh(new THREE.BoxGeometry(0.28 * w, lower, 0.3 * w), LM.skin, 0, -lower / 2, 0));
    const foot = pivot(0, -lower, 0); knee.add(foot);
    foot.add(mesh(new THREE.BoxGeometry(0.42 * w, 0.12, 0.38 * w), LM.skin, 0.08, -0.06, 0));
    for (const t of [-1, 0, 1]) foot.add(mesh(new THREE.ConeGeometry(0.04 * w, 0.12 * w, 4), front && lv('pillarLegs') ? M.horn : M.claw, 0.32 * w, -0.06, t * 0.12 * w).rotateZ(-Math.PI / 2));
    if (!front && lv('sickleClaw')) { const c = mesh(new THREE.ConeGeometry(0.1, 0.6 * sz('sickleClaw'), 4), M.claw, 0.15, 0.15, 0); c.rotation.z = -0.5; foot.add(c); } // 鐮刀爪
    if (front && lv('featherClaws')) { // 羽爪：前腳長羽毛＋大爪
      const k = sz('featherClaws');
      for (let i = 0; i < 4; i++) top.add(mesh(new THREE.BoxGeometry(0.06, 0.4 * k, 0.22), LM.accent, -0.2 - i * 0.04, -0.15 - i * 0.12, Math.sign(z) * 0.12).rotateZ(0.5));
      for (const t of [-1, 1]) foot.add(mesh(new THREE.ConeGeometry(0.06, 0.35 * k, 4), M.claw, 0.3, 0.02, t * 0.08).rotateZ(-1.2));
    }
    parts.legs.push({ top, knee, foot, side: Math.sign(z), front });
  };
  for (const s of [-1, 1]) {
    addLeg(hips, -0.05, s * 0.48 * bulk, 0.5 * legBoost, 0.42 * legBoost, false, lv('strongLegs') ? 1.5 : lv('sickleClaw') ? 0.9 : 1);
    addLeg(chest, 0.95, s * 0.48 * bulk, 0.48, 0.4, true, lv('pillarLegs') ? 1.6 + 0.1 * lv('pillarLegs') : lv('featherClaws') ? 0.85 : 1); // 柱腳：粗壯的柱子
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
