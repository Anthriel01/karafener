/** Frozen copies of a character's pose: last-known silhouette, dash soot, death shadows. */
import { Group, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface Ghost {
  readonly root: Group;
  readonly material: MeshBasicMaterial;
  /** Copies the source character's current pose and placement. */
  capture(model: Object3D, placement: Object3D): void;
}

export function createGhost(template: Object3D, scale: number, color: number): Ghost {
  const root = new Group();
  const model = cloneSkinned(template);
  model.scale.setScalar(scale);
  root.add(model);
  const material = new MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  model.traverse((node) => {
    if (node.name.startsWith('prop_')) node.visible = false;
    if (!(node instanceof Mesh)) return;
    node.material = material;
    node.frustumCulled = false;
    node.renderOrder = 1;
  });
  const bones = new Map<string, Object3D>();
  model.traverse((node) => bones.set(node.name, node));
  root.visible = false;
  return {
    root,
    material,
    capture(source, placement) {
      root.position.copy(placement.position);
      root.rotation.copy(placement.rotation);
      source.traverse((node) => {
        const bone = bones.get(node.name);
        if (!bone || node === source || node.name.startsWith('prop_') || node instanceof Mesh) return;
        bone.quaternion.copy(node.quaternion);
        bone.position.copy(node.position);
      });
    },
  };
}
