import * as THREE from 'three';
import { ARENA_RADIUS } from '../data/species.js';

const flat = (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true });

export function buildArena(scene) {
  scene.background = new THREE.Color(0x9fc7d9);
  scene.fog = new THREE.Fog(0x9fc7d9, 30, 75);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a5a2a, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 });
  scene.add(sun);

  const R = ARENA_RADIUS;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(45, 12), flat(0x5d7a30));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const arena = new THREE.Mesh(new THREE.CircleGeometry(R, 20), flat(0xb8a06a));
  arena.rotation.x = -Math.PI / 2; arena.position.y = 0.01; arena.receiveShadow = true; scene.add(arena);

  for (let i = 0; i < 24; i++) { // 場地邊界的石頭
    const a = (i / 24) * Math.PI * 2;
    const s = 0.7 + ((i * 37) % 10) / 14;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), flat(0x7d7468));
    rock.position.set(Math.cos(a) * (R + 0.7), s * 0.45, Math.sin(a) * (R + 0.7));
    rock.rotation.set(i, i * 2, 0); rock.castShadow = true; rock.receiveShadow = true;
    scene.add(rock);
  }
  for (let i = 0; i < 16; i++) { // 外圍的史前針葉樹
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const d = R + 6 + (i % 3) * 3.5;
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    const h = 3.5 + (i % 4) * 0.6;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, h, 5), flat(0x6b4a2b));
    trunk.position.y = h / 2; g.add(trunk);
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.6, 6), flat(i % 2 ? 0x2f6b2f : 0x3b7a33));
    top.position.y = h + 1.4; g.add(top);
    g.traverse((o) => { o.castShadow = true; });
    scene.add(g);
  }
  return { sun };
}
