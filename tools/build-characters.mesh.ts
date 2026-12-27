/** Mesh surgery for the character build: borrowed parts, cut triangles, glowing lantern glass. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Accessor, Document, Node, NodeIO, Scene } from '@gltf-transform/core';
import { mergeDocuments, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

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

/** Cuts out the triangles whose corners match (source units): all three, or any one with `any`. */
export function cutTriangles(document: Document, matches: (x: number, y: number, z: number) => boolean, any = false): void {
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
        if (!(any ? tri.some(cut) : tri.every(cut))) kept.push(...tri);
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

/** Stripes across a model's height, lowest first: each up to `to` (0 foot, 1 crown). */
export type Bands = readonly { to: number; colour: number }[];

/** A downloaded CC0 model, thinned to a game's budget and painted flat, in one colour or in bands. */
export async function loadMint(
  io: NodeIO,
  path: string,
  spec: { url: string; keep: number; colour: number; bands?: Bands },
): Promise<Document> {
  if (!existsSync(path)) {
    const response = await fetch(spec.url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`cannot fetch ${spec.url}: ${response.status}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
  }
  const document = await io.readBinary(new Uint8Array(readFileSync(path)));
  await MeshoptSimplifier.ready;
  await document.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: spec.keep, error: 0.012 }));
  const swatch = await paint(spec.colour, spec.bands);
  if (spec.bands) mapByHeight(document);
  // One texture per tint: the renderer shares materials by texture.
  for (const material of document.getRoot().listMaterials()) {
    material.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
    material.getBaseColorTexture()?.setImage(swatch).setMimeType('image/png');
  }
  return document;
}

/** A strip of texture: the bands from the foot at its bottom edge, `colour` above them. */
async function paint(colour: number, bands: Bands = []): Promise<Buffer> {
  const rows = 64;
  const data = Buffer.alloc(rows * 4 * 3);
  for (let row = 0; row < rows; row++) {
    const height = 1 - (row + 0.5) / rows;
    const rgb = bands.find((band) => height < band.to)?.colour ?? colour;
    for (let x = 0; x < 4; x++) data.set([rgb >> 16, (rgb >> 8) & 0xff, rgb & 0xff], (row * 4 + x) * 3);
  }
  return sharp(data, { raw: { width: 4, height: rows, channels: 3 } }).png().toBuffer();
}

/** Replaces the model's UVs with its height, so a band runs straight whatever the triangles do. */
function mapByHeight(document: Document): void {
  const primitives = document.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
  const element: number[] = [];
  let low = Infinity;
  let high = -Infinity;
  const each = (primitive: (typeof primitives)[number], visit: (vertex: number, y: number) => void): void => {
    const position = primitive.getAttribute('POSITION')!;
    for (let i = 0; i < position.getCount(); i++) visit(i, position.getElement(i, element)[1]!);
  };
  for (const primitive of primitives) {
    each(primitive, (_, y) => {
      low = Math.min(low, y);
      high = Math.max(high, y);
    });
  }
  for (const primitive of primitives) {
    const uv = new Float32Array(primitive.getAttribute('POSITION')!.getCount() * 2);
    each(primitive, (vertex, y) => uv.set([0.5, 1 - (y - low) / (high - low)], vertex * 2));
    primitive.setAttribute('TEXCOORD_0', document.createAccessor().setType('VEC2').setArray(uv).setBuffer(document.getRoot().listBuffers()[0]!));
  }
}

/** Moves the bind-pose vertices of the meshes whose node name matches. */
export function reshape(document: Document, mesh: RegExp, move: (p: [number, number, number]) => void): void {
  for (const node of document.getRoot().listNodes()) {
    const found = node.getMesh();
    if (!found || !mesh.test(node.getName())) continue;
    for (const primitive of found.listPrimitives()) {
      const position = primitive.getAttribute('POSITION')!.clone();
      const element: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < position.getCount(); i++) {
        position.getElement(i, element);
        move(element);
        position.setElement(i, element);
      }
      primitive.setAttribute('POSITION', position);
    }
  }
}
