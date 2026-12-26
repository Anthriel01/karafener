/** Stand-in geometry until real models exist: capsules for bodies, boxes for blockers, posts for lamps. */
import * as THREE from 'three';
import type { PresentationBalance } from '../sim/contracts/balance';
import type { LevelDef } from '../sim/contracts/level';

export const PALETTE = {
  night: 0x0c1c22,
  stone: 0x34464a,
  stoneHigh: 0x46575b,
  stoneLow: 0x55504a,
  player: 0x7fa9b8,
  enemy: 0xa4563a,
  saffron: 0xe0a437,
  copperDark: 0x4a3a2c,
} as const;

const standard = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 });

/** Capsule with a nose pointing to +z (facing 0). Its origin is at the feet. */
export function createBodyMesh(radius: number, color: number): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(radius, 1.0, 4, 12), standard(color));
  body.position.y = radius + 0.5;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), standard(color));
  nose.position.set(0, radius + 0.85, radius + 0.1);
  group.add(body, nose);
  return group;
}

export function createLampMesh(): { group: THREE.Group; flame: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2, 8), standard(PALETTE.copperDark));
  post.position.y = 1;
  const flame = new THREE.MeshBasicMaterial({ color: PALETTE.saffron });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), flame);
  glass.position.y = 2.1;
  group.add(post, glass);
  return { group, flame };
}

export function createLevelMesh(level: LevelDef, config: PresentationBalance): THREE.Group {
  const group = new THREE.Group();
  const { w, d } = level.size;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), standard(PALETTE.stone));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(w / 2, 0, d / 2);
  group.add(floor);
  for (const blocker of level.blockers) {
    const height = config.blockerHeightM[blocker.height];
    const color = blocker.height === 'high' ? PALETTE.stoneHigh : PALETTE.stoneLow;
    const box = new THREE.Mesh(new THREE.BoxGeometry(blocker.rect.w, height, blocker.rect.d), standard(color));
    box.position.set(blocker.rect.x + blocker.rect.w / 2, height / 2, blocker.rect.z + blocker.rect.d / 2);
    group.add(box);
  }
  return group;
}

/** Frees geometries and materials of everything under `root`. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat() as THREE.Material[]) material.dispose();
  });
}
