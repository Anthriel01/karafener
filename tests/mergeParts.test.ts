/** Merging the parts of a shipped body must not move a single vertex, in any pose. */
import { readFileSync } from 'node:fs';
import type { Object3D} from 'three';
import { Quaternion, SkinnedMesh, Vector3, type Group, type Material } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { mergeParts } from '../src/render/characters/mergeParts';

/** The shipped file without its pictures: node has nothing to decode them with. */
function load(file: string): Promise<Group> {
  const data = readFileSync(`assets/models/characters/${file}.glb`);
  const length = data.readUInt32LE(12);
  const json = JSON.parse(data.toString('utf8', 20, 20 + length)) as Record<string, unknown> & { materials: { pbrMetallicRoughness?: object; name?: string }[] };
  for (const material of json.materials) material.pbrMetallicRoughness = {};
  for (const key of ['images', 'textures', 'samplers']) delete json[key];
  if (Array.isArray(json['extensionsUsed'])) json['extensionsUsed'] = json['extensionsUsed'].filter((name) => name !== 'EXT_texture_webp');
  if (Array.isArray(json['extensionsRequired'])) json['extensionsRequired'] = json['extensionsRequired'].filter((name) => name !== 'EXT_texture_webp');
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = data.subarray(20 + length);
  const head = Buffer.from(data.subarray(0, 20));
  head.writeUInt32LE(20 + padded.length + rest.length, 8);
  head.writeUInt32LE(padded.length, 12);
  const whole = Buffer.concat([head, padded, rest]);
  const bytes = whole.buffer.slice(whole.byteOffset, whole.byteOffset + whole.byteLength) as ArrayBuffer;
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '').then((gltf) => gltf.scene);
}

const skinned = (root: Object3D): SkinnedMesh[] => {
  const found: SkinnedMesh[] = [];
  root.traverse((node) => node instanceof SkinnedMesh && found.push(node));
  return found;
};

function pose(root: Object3D): void {
  let i = 0;
  root.traverse((node) => {
    if ('isBone' in node) node.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0.4, 0.2).normalize(), 0.3 * Math.sin(++i * 1.7)));
  });
  root.updateMatrixWorld(true);
}

/** Every vertex in the world, per texture (and the cape on its own), part after part: the order merging keeps. */
function vertices(root: Object3D): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const at = new Vector3();
  for (const mesh of skinned(root)) {
    const key = `${(mesh.material as Material).name}/${/cape/i.test(mesh.name) ? mesh.name : ''}`;
    const list = out.get(key) ?? [];
    out.set(key, list);
    for (let i = 0; i < mesh.geometry.attributes.position!.count; i++) list.push(...mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld).toArray());
  }
  return out;
}

describe.each(['hero', 'bekci', 'arbaletci', 'zirhli', 'fenerci', 'cirak', 'golge', 'karakoncolos', 'kandilci', 'canci', 'hayali'])('%s', (file) => {
  let before: Object3D;
  let after: Object3D;
  beforeAll(async () => {
    const template = await load(file);
    before = clone(template);
    mergeParts(template);
    after = clone(template);
  });

  it('draws in fewer parts and keeps bones, props and cape', () => {
    expect(skinned(after).length).toBeLessThanOrEqual(5);
    expect(skinned(after).length).toBeLessThan(skinned(before).length);
    const names = (root: Object3D): string[] => {
      const list: string[] = [];
      root.traverse((node) => {
        if (!(node instanceof SkinnedMesh) || /cape/i.test(node.name)) list.push(node.name);
      });
      return list.sort();
    };
    expect(names(after)).toEqual(names(before));
  });

  it('stands exactly where it stood, bent and turned', () => {
    pose(before);
    pose(after);
    const old = vertices(before);
    const now = vertices(after);
    expect([...now.keys()].sort()).toEqual([...old.keys()].sort());
    let worst = 0;
    for (const [key, list] of old) {
      expect(now.get(key)!.length).toBe(list.length);
      list.forEach((value, i) => (worst = Math.max(worst, Math.abs(value - now.get(key)![i]!))));
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it('has bounds around the body before it is ever drawn', () => {
    for (const mesh of skinned(after)) {
      const { center, radius } = mesh.boundingSphere!;
      expect(radius).toBeGreaterThan(0.1);
      expect(radius).toBeLessThan(3);
      expect(center.y).toBeGreaterThan(0);
      expect(center.y).toBeLessThan(3);
    }
  });
});
