/** Mesh surgery for the character build: borrowed parts, cut triangles, glowing lantern glass. */
import type { Accessor, Document, Node, Scene } from '@gltf-transform/core';
import { mergeDocuments } from '@gltf-transform/functions';

/** Moves the donor's meshes onto the wearer's skeleton; joint indices are remapped by bone name. */
export function borrow(document: Document, source: Document, meshes: readonly string[]): void {
  const root = document.getRoot();
  const skin = root.listSkins()[0]!;
  const bones = skin.listJoints().map((joint) => joint.getName());
  const host = root.listNodes().find((n) => n.getSkin() === skin)!.getParentNode()!;
  const from = source.getRoot().listSkins()[0]!.listJoints().map((joint) => joint.getName());
  for (const mesh of source.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const joints = primitive.getAttribute('JOINTS_0');
      if (!joints) continue;
      const remapped = joints.clone();
      const element: number[] = [];
      for (let i = 0; i < joints.getCount(); i++) {
        joints.getElement(i, element);
        remapped.setElement(i, element.map((j) => Math.max(0, bones.indexOf(from[j]!))));
      }
      primitive.setAttribute('JOINTS_0', remapped);
    }
  }
  const before = new Set<Scene>(root.listScenes());
  const skins = new Set(root.listSkins());
  mergeDocuments(document, source);
  for (const scene of root.listScenes()) {
    if (before.has(scene)) continue;
    scene.traverse((node) => {
      if (meshes.includes(node.getName())) host.addChild(node.setSkin(skin));
    });
    const leftovers: Node[] = [];
    scene.traverse((node) => leftovers.push(node));
    for (const node of leftovers) node.dispose();
    scene.dispose();
  }
  for (const extra of root.listSkins()) if (!skins.has(extra)) extra.dispose();
}

/** Cuts out the triangles whose three corners all match (source units). */
export function cutTriangles(document: Document, matches: (x: number, y: number, z: number) => boolean): void {
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION')!;
      const indices = primitive.getIndices()!;
      const element: number[] = [];
      const cut = (vertex: number): boolean => {
        position.getElement(vertex, element);
        return matches(element[0]!, element[1]!, element[2]!);
      };
      const kept: number[] = [];
      for (let i = 0; i < indices.getCount(); i += 3) {
        const tri = [indices.getScalar(i), indices.getScalar(i + 1), indices.getScalar(i + 2)];
        if (!tri.every(cut)) kept.push(...tri);
      }
      primitive.setIndices(indices.clone().setArray(new Uint16Array(kept)));
    }
  }
}

/** The lantern's glass swatch becomes its own primitive so the renderer can make it glow. */
export function splitGlass(document: Document): void {
  const mesh = document.getRoot().listMeshes()[0]!;
  const primitive = mesh.listPrimitives()[0]!;
  const uv = primitive.getAttribute('TEXCOORD_0')!;
  const indices = primitive.getIndices()!;
  const element: number[] = [];
  const isGlass = (vertex: number): boolean => {
    uv.getElement(vertex, element);
    return Math.floor(element[0]! * 8) === 2 && Math.floor(element[1]! * 4) === 3;
  };
  const frame: number[] = [];
  const glass: number[] = [];
  for (let i = 0; i < indices.getCount(); i += 3) {
    const tri = [indices.getScalar(i), indices.getScalar(i + 1), indices.getScalar(i + 2)];
    (isGlass(tri[0]!) ? glass : frame).push(...tri);
  }
  const accessor = (values: number[]): Accessor =>
    document.createAccessor().setType('SCALAR').setArray(new Uint16Array(values)).setBuffer(document.getRoot().listBuffers()[0]!);
  primitive.setIndices(accessor(frame));
  const glassPrimitive = primitive.clone().setIndices(accessor(glass));
  glassPrimitive.setMaterial(document.createMaterial('glass').setEmissiveFactor([1, 0.62, 0.2]));
  mesh.addPrimitive(glassPrimitive);
}
