/**
 * The shadows' return (DESIGN §12): pale walkers, one per earlier try, over the darkened arena.
 * The app says where each one is every frame (`shadeStage`); this only draws them.
 */
import {
  Group,
  InstancedBufferGeometry,
  LessDepth,
  Mesh,
  MeshBasicMaterial,
  SkinnedMesh,
  Vector2,
  Vector4,
  type BufferGeometry,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HERO_MODEL } from '../../content/animsets/data/models';
import type { WorldView } from '../../sim/contracts/view';
import { ClipLibrary, readRig } from '../anim/clips';
import { createPose } from '../anim/pose';
import { createGhost, type Ghost } from '../characters/ghosts';

const viewport = new Vector4();

export interface ShadeFrame {
  x: number;
  z: number;
  /** Radians, 0 = +z. */
  facing: number;
  /** 0..1 */
  alpha: number;
  /** 0 standing, 1 wholly drawn into the lantern: it thins out on the way. */
  gather: number;
  /** Seconds into its walk, for the step cycle. */
  walked: number;
}

/** Written by the app, read by the vfx of whichever room is on screen. */
export const shadeStage: { frames: readonly ShadeFrame[] } = { frames: [] };

const BONE = 0xbfb39a;
/** Above the death veil (1000), which darkens everything else. */
const ORDER = 1001;
const WALK = 'Walking_A';
/**
 * One flat figure, however many parts the body has: every part is pressed to the same depth, so each
 * pixel is painted once. The soft edge is the same figure nudged a few ways on screen, painted only
 * where nothing nearer is yet.
 */
const LAYERS = [
  // copies, spread (share of the screen height), depth, opacity
  { copies: 1, spread: 0, depth: -0.999, opacity: 0.17 },
  { copies: 8, spread: 0.0028, depth: -0.998, opacity: 0.34 },
  { copies: 10, spread: 0.0075, depth: -0.997, opacity: 0.1 },
] as const;
/** How high the lantern hangs, m. */
const LANTERN_Y = 0.7;

interface Layer {
  material: MeshBasicMaterial;
  /** Shared by the layer's meshes: shrinks as the figure thins. */
  spread: { value: number };
}

function shadeLayer({ copies, spread, depth, opacity }: (typeof LAYERS)[number], half: { value: Vector2 }): Layer {
  const material = new MeshBasicMaterial({ color: BONE, transparent: true, opacity, depthFunc: LessDepth });
  const uniform = { value: spread };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSpread: uniform, uHalf: half });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSpread;\nuniform vec2 uHalf;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  float kfTurn = 6.2831853 * float(gl_InstanceID) / ${copies.toFixed(1)};
  gl_Position.xy += vec2(cos(kfTurn) * uHalf.y / uHalf.x, sin(kfTurn)) * uSpread * 2.0 * gl_Position.w;
  gl_Position.z = ${depth.toFixed(3)} * gl_Position.w;`,
      );
  };
  material.customProgramCacheKey = () => `kf-shade-${copies}-${depth}`;
  return { material, spread: uniform };
}

/** The same buffers, drawn `copies` times. */
function repeated(source: BufferGeometry, copies: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.index = source.index;
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.instanceCount = copies;
  return geometry;
}

interface Walker {
  ghost: Ghost;
  layers: Layer[];
  copies: BufferGeometry[];
}

interface Kit {
  hero: Object3D;
  clips: ClipLibrary;
}

let kit: Promise<Kit> | null = null;
let loaded: Kit | null = null;

/** Fetches what the walkers are made of; call as early as a boss fight so it is there in time. */
export function prepareShades(): void {
  if (kit || typeof window === 'undefined') return;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const url = (file: string) => `${import.meta.env.BASE_URL}models/characters/${file}.glb`;
  kit = Promise.all([loader.loadAsync(url('hero')), loader.loadAsync(url('anims'))]).then(([hero, anims]) => {
    loaded = { hero: hero.scene, clips: new ClipLibrary(readRig(anims.scene), anims.animations) };
    return loaded;
  });
  // Without them the arena only darkens.
  kit.catch(() => {
    kit = null;
  });
}

export class Shades {
  readonly root = new Group();
  private readonly walkers: Walker[] = [];
  private readonly half = { value: new Vector2(1, 1) };

  update(view: WorldView): void {
    const { frames } = shadeStage;
    if (frames.length === 0) {
      for (const { ghost } of this.walkers) ghost.root.visible = false;
      return;
    }
    prepareShades();
    if (!loaded) return;
    const { hero, clips } = loaded;
    while (this.walkers.length < frames.length) this.walkers.push(this.walker(hero));
    const pose = createPose(clips.rig.names.length);
    this.walkers.forEach(({ ghost, layers }, i) => {
      const frame = frames[i];
      ghost.root.visible = frame !== undefined && frame.alpha > 0.01;
      if (!frame || !ghost.root.visible) return;
      const g = frame.gather;
      ghost.root.position.set(frame.x, view.player.height + g * LANTERN_Y, frame.z);
      ghost.root.rotation.y = frame.facing;
      // Drawn out like smoke: narrow first, short only at the end.
      ghost.root.scale.set(1 - 0.85 * g, 1 - 0.55 * g * g, 1 - 0.85 * g);
      layers.forEach((layer, k) => {
        layer.material.opacity = LAYERS[k]!.opacity * frame.alpha;
        layer.spread.value = LAYERS[k]!.spread * (1 - 0.8 * g);
      });
      // Out of step with one another: they are different nights.
      clips.sample(WALK, (frame.walked * 1.4 + i * 0.31) % clips.duration(WALK), pose);
      clips.rig.names.forEach((name, bone) => ghost.root.getObjectByName(name)?.quaternion.fromArray(pose.q, bone * 4));
      ghost.root.getObjectByName('hips')?.position.fromArray(pose.hips);
    });
  }

  private walker(hero: Object3D): Walker {
    const ghost = createGhost(hero, HERO_MODEL.scale, BONE);
    ghost.material.dispose();
    const layers = LAYERS.map((layer) => shadeLayer(layer, this.half));
    const copies: BufferGeometry[] = [];
    const meshes: SkinnedMesh[] = [];
    ghost.root.traverse((node) => {
      if (node instanceof SkinnedMesh) meshes.push(node);
      // The bow, the arrow and the blade are not part of the figure.
      else if (node instanceof Mesh) node.visible = false;
    });
    const measure = (renderer: WebGLRenderer) => {
      // What is drawn into: smaller than the canvas while the quality is stepped down.
      renderer.getCurrentViewport(viewport);
      this.half.value.set(viewport.z / 2, viewport.w / 2);
    };
    for (const mesh of meshes) {
      mesh.material = layers[0]!.material;
      mesh.renderOrder = ORDER;
      mesh.onBeforeRender = measure;
      for (let k = 1; k < LAYERS.length; k++) {
        const geometry = repeated(mesh.geometry, LAYERS[k]!.copies);
        copies.push(geometry);
        const shell = new SkinnedMesh(geometry, layers[k]!.material);
        shell.bind(mesh.skeleton, mesh.bindMatrix);
        shell.position.copy(mesh.position);
        shell.quaternion.copy(mesh.quaternion);
        shell.scale.copy(mesh.scale);
        shell.frustumCulled = false;
        shell.renderOrder = ORDER + k;
        mesh.parent!.add(shell);
      }
    }
    this.root.add(ghost.root);
    return { ghost, layers, copies };
  }

  dispose(): void {
    // The buffers belong to the template; the materials and the repeated views are ours.
    for (const { layers, copies } of this.walkers) {
      for (const layer of layers) layer.material.dispose();
      for (const geometry of copies) geometry.dispose();
    }
    this.walkers.length = 0;
    this.root.clear();
  }
}
