import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 效能：手機上「繪製次數」比三角形數更吃效能
// 把同一個父節點底下、材質相同的網格合併成一個（父節點本身保留，所以動畫照常）
export function mergeChildren(root) {
  const parents = [];
  root.traverse((o) => { if (o.children.some((c) => c.isMesh && !c.children.length)) parents.push(o); });
  for (const parent of parents) {
    const groups = new Map();
    for (const c of [...parent.children]) {
      if (!c.isMesh || c.children.length || c.userData.noMerge) continue;
      const key = c.material.uuid;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    for (const meshes of groups.values()) {
      if (meshes.length < 2) continue;
      const geos = meshes.map((m) => {
        m.updateMatrix();
        const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone());
        for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
        return g.applyMatrix4(m.matrix);
      });
      const merged = new THREE.Mesh(mergeGeometries(geos), meshes[0].material);
      merged.castShadow = meshes.some((m) => m.castShadow);
      merged.receiveShadow = meshes.some((m) => m.receiveShadow);
      geos.forEach((g) => g.dispose());
      meshes.forEach((m) => parent.remove(m));
      parent.add(merged);
    }
  }
  return root;
}
