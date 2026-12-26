import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { district, fixtureFor } from '../../content/environment/district';
import { heightAt } from '../../sim/world/terrain';
import { kitUrl, manifest, quayTexture, saltUrl } from '../../content/environment/manifest';
import type { Piece } from '../../content/environment/skins';
import type { BuildEnvironment } from '../contracts';
import { mergeScenery } from './merge';
import { materials } from './materials';

const base = import.meta.env.BASE_URL;
const placement = new T.Object3D();
const dims = new T.Vector3();

function matrix(piece: Piece, geometry: T.BufferGeometry, t: number) {
  const { asset, size, x, y, z, rot = 0, tilt = 0, scale = 1 } = piece;
  const boat = asset === 'ship' || asset === 'skiff';
  const swing = boat ? Math.sin(t * 0.9 + x) : 0;
  const hanging = asset === 'rope' && tilt !== 0;
  const wind = asset === 'banner' || hanging ? 0.047 * Math.sin(1.5 * t + x + z) : 0;
  placement.position.set(x, y + swing * 0.034, z);
  // Keep the pole fixed while the lower edge of the cloth rocks.
  if (asset === 'banner') {
    const offset = -wind * 3.2 * manifest.banner.scale * scale;
    placement.position.x += offset * Math.sin(rot);
    placement.position.z += offset * Math.cos(rot);
  }
  placement.rotation.set(tilt + wind, rot, swing * 0.014, 'YXZ');
  if (size) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    geometry.boundingBox!.getSize(dims);
    placement.scale.set(size[0] / dims.x, size[1] / (dims.y || 1), size[2] / dims.z);
  } else placement.scale.setScalar(manifest[asset].scale * scale);
  placement.updateMatrix();
  if (piece.slope) {
    const e = placement.matrix.elements;
    const axis = piece.slope.axis === 'x' ? 0 : 2;
    for (const i of [0, 4, 8]) e[i + 1] = e[i + 1]! + piece.slope.rise * e[i + axis]!;
  }
  return placement.matrix;
}

export const buildEnvironment: BuildEnvironment = async (level, patcher) => {
  const root = new T.Group();
  root.name = 'Kandiye/' + level.id;
  const pieces = district(level);
  const extra = pieces.some(p => manifest[p.asset].url === saltUrl);
  const [kit, cobbles, leaves, salt, brine] = await Promise.all([
    new GLTFLoader().loadAsync(base + kitUrl),
    new T.TextureLoader().loadAsync(base + quayTexture),
    new T.TextureLoader().loadAsync(base + 'textures/leaves.webp'),
    extra ? new GLTFLoader().loadAsync(base + saltUrl) : null,
    level.theme === 'saltworks' ? new T.TextureLoader().loadAsync(base + 'textures/salt.webp') : null,
  ]);
  cobbles.colorSpace = T.SRGBColorSpace;
  cobbles.wrapS = cobbles.wrapT = T.RepeatWrapping;
  cobbles.anisotropy = 4;
  leaves.flipY = false;
  if (brine) {
    brine.colorSpace = T.SRGBColorSpace;
    brine.anisotropy = 4;
  }
  const gate = level.exits.find(e => e.rect.z === 0)?.rect;
  const palette = materials(patcher, cobbles, leaves, brine, gate ? gate.x + gate.w / 2 : -100);
  const geometries = new Map<string, T.BufferGeometry>();
  const defaults = new Set<T.Material>();
  for (const pack of [kit, salt]) pack?.scene.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    geometries.set(o.name, o.geometry);
    defaults.add(o.material);
  });
  defaults.forEach(m => m.dispose());

  const lampAnchors = new Map<string, T.Object3D>();
  const glass = new Map<string, T.MeshStandardMaterial>();
  for (const lamp of level.lamps) {
    const anchor = new T.Object3D();
    anchor.position.set(lamp.pos.x, fixtureFor(lamp.type).height + heightAt(level, lamp.pos), lamp.pos.z);
    anchor.name = 'flame/' + lamp.id;
    root.add(anchor);
    lampAnchors.set(lamp.id, anchor);
  }
  const batches = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const key = manifest[piece.asset].instancing ? piece.asset : piece.asset + '/' + (piece.line ?? '');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(piece);
  }

  const animated: { mesh: T.InstancedMesh; list: Piece[] }[] = [];
  const pipes = new Map<string, { mesh: T.InstancedMesh; index: number }[]>();
  const lastHeat = new Map<string, number>();
  const instances: T.InstancedMesh[] = [];
  const color = new T.Color();
  for (const [name, list] of batches) {
    const first = list[0]!;
    const key = first.asset;
    const def = manifest[key];
    const geo = geometries.get(def.mesh);
    if (!geo) throw new Error('Missing environment mesh ' + def.mesh);
    const material = palette.get(key, first.line);
    if (!def.instancing) {
      const mesh = new T.Mesh(geo, material);
      mesh.name = name;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(matrix(first, geo, 0));
      if (first.line) glass.set(first.line, material);
      root.add(mesh);
      continue;
    }
    const mesh = new T.InstancedMesh(geo, material, list.length);
    mesh.name = name;
    mesh.receiveShadow = key !== 'window';
    // Cast only silhouettes that matter at game scale. Static batches share the shadow pass.
    mesh.castShadow = def.surface !== 'floor' &&
      !['window', 'pipe', 'runner', 'scroll', 'rope', 'quay', 'ship', 'skiff', 'vine', 'jetty', 'chimney', 'awning', 'ledge', 'banner'].includes(key);
    for (const [index, piece] of list.entries()) {
      mesh.setMatrixAt(index, matrix(piece, geo, 0));
      mesh.setColorAt(index, color.setScalar(piece.shade ?? 1));
      if (piece.line) {
        if (!pipes.has(piece.line)) pipes.set(piece.line, []);
        pipes.get(piece.line)!.push({ mesh, index });
      }
    }
    if (['banner', 'skiff', 'ship', 'rope'].includes(key)) animated.push({ mesh, list });
    instances.push(mesh);
    root.add(mesh);
  }

  const scenery = mergeScenery(instances);
  for (const mesh of scenery) root.add(mesh);
  let t = 0;
  return {
    root, lampAnchors,
    update(view, deltaMs) {
      t += deltaMs * 0.001;
      palette.time.value = t;
      palette.glint();
      palette.focus.value.set(view.player.pos.x, view.player.pos.z, view.player.height);
      for (const { mesh, list } of animated) {
        for (let i = 0; i < list.length; i++) mesh.setMatrixAt(i, matrix(list[i]!, mesh.geometry, t));
        mesh.instanceMatrix.needsUpdate = true;
      }
      for (const lamp of view.lamps) {
        const material = glass.get(lamp.id);
        if (!material) continue;
        const heat = lamp.lit ? 1 : lamp.relightProgress;
        material.emissiveIntensity = lamp.lit ? 2.2 + 0.08 * Math.sin(t * 6 + lamp.pos.x) : 1.9 * heat;
        const line = pipes.get(lamp.id);
        if (!line || lastHeat.get(lamp.id) === heat) continue;
        lastHeat.set(lamp.id, heat);
        for (const { mesh, index } of line) {
          color.setRGB(0.8 + heat * 0.65, 0.8 + heat * 0.4, 0.8 + heat * 0.22);
          mesh.setColorAt(index, color);
          mesh.instanceColor!.needsUpdate = true;
        }
      }
    },
    dispose() {
      scenery.forEach(mesh => mesh.geometry.dispose());
      instances.forEach(mesh => mesh.dispose());
      geometries.forEach(geo => geo.dispose());
      palette.dispose();
      root.clear();
    },
  };
};
