/** Stand-in level while the real environment loads (or if it fails): flat boxes and posts. */
import * as THREE from 'three';
import type { PresentationBalance } from '../sim/contracts/balance';
import type { LevelDef } from '../sim/contracts/level';
import type { WorldView } from '../sim/contracts/view';
import type { EnvironmentView, LightMaterialPatcher } from './contracts';

export function createPlaceholderEnvironment(
  level: LevelDef,
  config: PresentationBalance,
  patcher: LightMaterialPatcher,
): EnvironmentView {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const material = (color: number, kind: 'floor' | 'wall' | 'prop'): THREE.MeshStandardMaterial => {
    const made = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
    patcher.patch(made, kind);
    materials.push(made);
    return made;
  };
  const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };

  const { w, d } = level.size;
  const floor = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  add(floor, material(0x3a4a4d, 'floor'), w / 2, 0, d / 2).receiveShadow = true;
  const high = material(0x46575b, 'wall');
  const low = material(0x55504a, 'wall');
  for (const { rect, height } of level.blockers) {
    const h = config.blockerHeightM[height];
    const box = add(
      new THREE.BoxGeometry(rect.w, h, rect.d),
      height === 'high' ? high : low,
      rect.x + rect.w / 2,
      h / 2,
      rect.z + rect.d / 2,
    );
    box.castShadow = box.receiveShadow = true;
  }

  const iron = material(0x4a3a2c, 'prop');
  const anchors = new Map<string, THREE.Object3D>();
  const glass = new Map<string, THREE.MeshBasicMaterial>();
  for (const lamp of level.lamps) {
    add(new THREE.CylinderGeometry(0.06, 0.1, 2, 8), iron, lamp.pos.x, 1, lamp.pos.z);
    const flame = new THREE.MeshBasicMaterial({ color: 0xe0a437 });
    materials.push(flame);
    glass.set(lamp.id, flame);
    anchors.set(lamp.id, add(new THREE.BoxGeometry(0.28, 0.34, 0.28), flame, lamp.pos.x, 2.1, lamp.pos.z));
  }

  return {
    root,
    lampAnchors: anchors,
    update(view: WorldView) {
      for (const lamp of view.lamps) glass.get(lamp.id)?.color.setHex(lamp.lit ? 0xe0a437 : 0x241c14);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const made of materials) made.dispose();
      root.removeFromParent();
    },
  };
}
