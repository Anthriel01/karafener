/** One body, one draw: the parts of a pack character hang on the same bones and mostly share a texture. */
import { BufferAttribute, BufferGeometry, Matrix4, SkinnedMesh, Vector3, type InterleavedBufferAttribute, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Parts a look recolours on their own (looks.ts) stay separate. */
const APART = /cape|cloak|pelerin/i;

type Source = BufferAttribute | InterleavedBufferAttribute;

function copy(source: Source, size: number, out: Float32Array | Uint8Array): BufferAttribute {
  for (let i = 0; i < source.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = source.getComponent(i, k);
  return new BufferAttribute(out, size);
}

/**
 * Three sorts by a skinned mesh's bounds and works them out bone by bone when it is first drawn: 8 ms for
 * somebody who walks in mid-fight. The rest pose is near enough to sort by, and clones inherit it.
 */
function restBounds(mesh: SkinnedMesh): void {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  const bone = mesh.skeleton.bones[0]!;
  // At rest every bone takes a vertex to the same place, so one of them is enough.
  const toModel = new Matrix4().copy(mesh.matrixWorld).invert().multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[0]!);
  mesh.boundingSphere = mesh.geometry.boundingSphere!.clone().applyMatrix4(toModel);
}

export function mergeParts(root: Object3D): void {
  const groups = new Map<string, SkinnedMesh[]>();
  root.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const key = `${(node.material as Material).uuid}/${APART.test(node.name) ? node.name : ''}`;
    groups.set(key, [...(groups.get(key) ?? []), node]);
  });
  for (const parts of groups.values()) {
    const first = parts[0]!;
    if (parts.length < 2) continue;
    const back = new Matrix4().copy(first.skeleton.boneInverses[0]!).invert();
    const at = new Vector3();
    const pieces = parts.map((part) => {
      // Quantised positions carry their scale in the bind matrices: bring every part to the first one's.
      const toFirst = new Matrix4().multiplyMatrices(back, part.skeleton.boneInverses[0]!);
      const { position, normal, uv, skinIndex, skinWeight } = part.geometry.attributes;
      const count = position!.count;
      const xyz = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) at.fromBufferAttribute(position!, i).applyMatrix4(toFirst).toArray(xyz, i * 3);
      const piece = new BufferGeometry();
      piece.setAttribute('position', new BufferAttribute(xyz, 3));
      piece.setAttribute('normal', copy(normal!, 3, new Float32Array(count * 3)));
      piece.setAttribute('uv', copy(uv!, 2, new Float32Array(count * 2)));
      piece.setAttribute('skinIndex', copy(skinIndex!, 4, new Uint8Array(count * 4)));
      piece.setAttribute('skinWeight', copy(skinWeight!, 4, new Float32Array(count * 4)));
      piece.setIndex(part.geometry.index);
      return piece;
    });
    const geometry = mergeGeometries(pieces);
    if (!geometry) continue;
    first.geometry = geometry;
    for (const part of parts.slice(1)) part.removeFromParent();
  }
  root.updateWorldMatrix(true, true);
  root.traverse((node) => {
    if (node instanceof SkinnedMesh) restBounds(node);
  });
}
