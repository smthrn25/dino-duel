import * as THREE from 'three';

// 積木風模型的共用工具：所有物種都用這些拼出來

// 沿 +x 漸縮的方塊：ty / tz = 前端（+x）相對後端在 y / z 的縮放
export function taper(len, h, w, ty = 1, tz = 1) {
  const g = new THREE.BoxGeometry(len, h, w);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getX(i) + len / 2) / len;
    p.setY(i, p.getY(i) * (1 + (ty - 1) * t));
    p.setZ(i, p.getZ(i) * (1 + (tz - 1) * t));
  }
  g.computeVertexNormals();
  return g;
}

export function materials(colors) {
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85 });
  const out = {};
  for (const [k, c] of Object.entries({ tooth: 0xf3ead2, eye: 0xffd23f, pupil: 0x111111, claw: 0x2b2b2b, ...colors })) out[k] = mat(c);
  return out;
}

export function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

export function pivot(x = 0, y = 0, z = 0) {
  const o = new THREE.Group();
  o.position.set(x, y, z);
  return o;
}

// 建好後把整隻抬到腳底剛好貼地，記下基準高度給動畫用
export function settleOnGround(root, hips) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  hips.position.y -= box.min.y;
  root.userData.baseY = hips.position.y;
}

export const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
// 動作曲線：0→wind 蓄力、wind→hit 出招、hit→1 收招；回傳三段進度
export function phases(k, wind, hit) {
  const a = clamp01(k / wind);
  const b = clamp01((k - wind) / (hit - wind));
  const c = clamp01((k - hit) / (1 - hit));
  return { wind: a * (1 - b), strike: b * (1 - c), recover: c };
}
