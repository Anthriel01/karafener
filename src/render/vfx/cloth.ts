/**
 * Curtains and lattices (v1). A figure standing in lit light throws its own shadow onto the cloth: the
 * character's own posed geometry, pressed flat against it. A figure in the dark throws none. A torn
 * curtain hangs in two bunches; a lattice casts its holes on the floor as far as an eye gets through.
 */
import {
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MinEquation,
  OneFactor,
  type ShaderMaterial,
  SkinnedMesh,
  Vector2,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import { lerp, type Rect, type Vec2 } from '../../core/math';
import { PLAYER_ID } from '../../sim/contracts/types';
import type { BodyView, ScreenView, WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import type { Figures } from './figures';
import { decal, decalMaterial, DECAL_Y } from './ground';
import type { Puffs } from './puffs';
import type { Scenery } from './scenery';

/** Farther from the cloth than this throws nothing readable. */
const REACH_M = 3.6;
/** Sight passes a lattice from closer than this (balance.perception.screen.latticeM). */
const DAPPLE_M = 3;
const INK = [0.1, 0.072, 0.055] as const;
const TEAR_MS = 420;
const DAPPLES = 3;
const MAX_SHADOWS = 6;

/** How a curtain lies: the near face the camera sees, and the run of cloth along it. */
export interface Face {
  /** 'x' when the cloth runs along x (so its normal is z). */
  run: 'x' | 'z';
  plane: number;
  from: number;
  to: number;
}

export function faceOf(rect: Readonly<Rect>): Face {
  const run = rect.w >= rect.d ? 'x' : 'z';
  // The camera looks from +x, +z: that is the face a shadow has to show on.
  return run === 'x'
    ? { run, plane: rect.z + rect.d + 0.025, from: rect.x, to: rect.x + rect.w }
    : { run, plane: rect.x + rect.w + 0.025, from: rect.z, to: rect.z + rect.d };
}

const off = (face: Face, p: Readonly<Vec2>): number => (face.run === 'x' ? p.z : p.x) - face.plane;
const along = (face: Face, p: Readonly<Vec2>): number => (face.run === 'x' ? p.x : p.z);

interface Uniforms {
  uFoot: { value: Vector3 };
  uNormal: { value: Vector3 };
  uTangent: { value: Vector3 };
  uPlane: { value: number };
  uSpan: { value: Vector2 };
  uTop: { value: number };
  uGrow: { value: number };
  uStrength: { value: number };
}

interface Shadow {
  model: Object3D;
  parts: { source: Mesh; copy: Mesh }[];
  group: Group;
  material: MeshBasicMaterial;
  uniforms: Uniforms;
  used: boolean;
}

/** `min` blending: however many parts of a body overlap, the cloth darkens exactly once. */
function shadowMaterial(uniforms: Uniforms): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendEquation: MinEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      `uniform vec3 uFoot; uniform vec3 uNormal; uniform float uPlane; uniform float uGrow; varying vec3 vCloth;\n` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `vec4 cloth = modelMatrix * vec4(transformed, 1.0);
        cloth.xyz = uFoot + (cloth.xyz - uFoot) * uGrow;
        cloth.xyz -= uNormal * (dot(uNormal, cloth.xyz) - uPlane);
        vCloth = cloth.xyz;
        vec4 mvPosition = viewMatrix * cloth;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader =
      `uniform vec3 uTangent; uniform vec2 uSpan; uniform float uTop; uniform float uStrength; varying vec3 vCloth;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float run = dot(uTangent, vCloth);
        if (run < uSpan.x || run > uSpan.y || vCloth.y > uTop) discard;
        gl_FragColor = vec4(mix(vec3(1.0), vec3(${INK.join(',')}), uStrength), 1.0);`,
      );
  };
  material.customProgramCacheKey = () => 'kf-cloth-shadow';
  return material;
}

const DAPPLE = `
uniform float uAlpha;
uniform vec2 uSize;      // run, depth in metres
void main() {
  vec2 m = (vLocal * 0.5 + 0.5) * uSize;
  float near = m.y;      // 0 at the lattice
  // The shadow of its bars, leaning across the stones.
  float a = abs(fract((m.x + m.y * 0.8) * 2.1) - 0.5);
  float b = abs(fract((m.x - m.y * 0.8) * 2.1) - 0.5);
  float bars = 1.0 - smoothstep(0.05, 0.09, min(a, b));
  float fade = 1.0 - smoothstep(uSize.y * 0.5, uSize.y, near);
  float limit = (1.0 - smoothstep(0.018, 0.045, abs(near - uSize.y + 0.05))) * step(0.5, fract(m.x * 2.2));
  float shade = bars * fade * 0.42;
  float alpha = max(shade, limit * 0.6) * uAlpha;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(mix(vec3(0.01, 0.025, 0.03), vec3(0.66, 0.78, 0.78), step(shade, limit * 0.6)), alpha);
  #include <colorspace_fragment>
}
`;

interface Tear {
  id: string;
  age: number;
  halves: [Mesh, Mesh];
}

export class ClothEffects {
  readonly root = new Group();
  private readonly shadows: Shadow[] = [];
  private readonly dapples = Array.from({ length: DAPPLES }, () => {
    const uniforms = { uAlpha: { value: 0 }, uSize: { value: new Vector2(1, DAPPLE_M) } };
    return { mesh: decal(decalMaterial(DAPPLE, uniforms), 2), uniforms };
  });
  private readonly tears: Tear[] = [];
  private readonly heights = new Map<string, number>();
  private version = -1;
  private readonly at = new Vector3();
  private readonly side = new Vector3();

  constructor(private readonly puffs: Puffs) {
    for (const d of this.dapples) this.root.add(d.mesh);
  }

  clear(): void {
    for (const tear of this.tears) tear.halves.forEach((h) => h.removeFromParent());
    this.tears.length = 0;
    for (const shadow of this.shadows) shadow.group.visible = false;
  }

  /** The stroke that parts the cloth: the bunches slide to the posts and lint comes off the cut. */
  torn(screenId: string, view: WorldView, scenery: Scenery): void {
    this.hang(screenId, view, scenery, 0);
    const screen = view.screens.find((s) => s.id === screenId);
    if (!screen) return;
    const x = screen.rect.x + screen.rect.w / 2;
    const z = screen.rect.z + screen.rect.d / 2;
    const floor = heightAt(view.level, { x, z });
    for (let i = 0; i < 6; i++) {
      this.puffs.emit(x + (i % 3) * 0.14 - 0.14, floor + 0.5 + i * 0.22, z, 0xd8c69c, 0.34, 700 + i * 60, (i % 2 ? 0.5 : -0.5), -0.15, 0, 0.8);
    }
  }

  /** Where the thief's shadow is seen from `eye`, or null when no curtain stands between. */
  seenAt(view: WorldView, eye: Readonly<Vec2>, out: Vector3): Vector3 | null {
    const player = view.player.pos;
    for (const screen of view.screens) {
      if (screen.kind !== 'perde' || screen.torn) continue;
      const face = faceOf(screen.rect);
      const a = off(face, eye);
      const b = off(face, player);
      if (a * b >= 0) continue;
      const run = along(face, player);
      if (run < face.from - 0.3 || run > face.to + 0.3) continue;
      const y = view.player.height + 1.1;
      return face.run === 'x' ? out.set(run, y, face.plane) : out.set(face.plane, y, run);
    }
    return null;
  }

  /** The room whose figures have their shadows. */
  private prepared = '';

  update(view: WorldView, scenery: Scenery, figures: Figures | null, alpha: number, dtMs: number): void {
    if (scenery.version !== this.version) {
      this.version = scenery.version;
      this.heights.clear();
      this.clear();
    }
    if (figures) this.prepare(view, figures);
    for (const shadow of this.shadows) shadow.used = false;
    let dapples = 0;
    for (const screen of view.screens) {
      if (screen.torn) {
        if (screen.kind === 'perde' && !this.tears.some((t) => t.id === screen.id)) this.hang(screen.id, view, scenery, TEAR_MS);
        continue;
      }
      if (screen.kind === 'perde') this.close(screen, scenery);
      else if (this.dapple(screen, view, dapples)) dapples++;
    }
    for (let i = dapples; i < DAPPLES; i++) this.dapples[i]!.mesh.visible = false;
    if (figures) this.cast(view, scenery, figures, alpha);
    for (const shadow of this.shadows) shadow.group.visible = shadow.used;
    this.sway(dtMs);
  }

  /** A whole curtain hides what stands behind it in the dark. */
  private close(screen: ScreenView, scenery: Scenery): void {
    const cloth = scenery.get(`screen/${screen.id}`);
    if (cloth instanceof Mesh) (cloth.material as MeshStandardMaterial).opacity = 0.96;
  }

  private top(screen: ScreenView, view: WorldView, scenery: Scenery): number {
    let top = this.heights.get(screen.id);
    if (top !== undefined) return top;
    const cloth = scenery.get(`screen/${screen.id}`);
    if (!(cloth instanceof Mesh)) return view.player.height + 2.1;
    cloth.geometry.computeBoundingBox();
    top = cloth.position.y + cloth.geometry.boundingBox!.max.y * cloth.scale.y;
    this.heights.set(screen.id, top);
    return top;
  }

  private cast(view: WorldView, scenery: Scenery, figures: Figures, alpha: number): void {
    let count = 0;
    const one = (body: BodyView, id: number): void => {
      // Only lit light makes a shadow: that is the whole rule of the cloth.
      if (count >= MAX_SHADOWS || !body.alive || body.band !== 2) return;
      const x = lerp(body.prevPos.x, body.pos.x, alpha);
      const z = lerp(body.prevPos.z, body.pos.z, alpha);
      let best: ScreenView | null = null;
      let near = REACH_M;
      for (const screen of view.screens) {
        if (screen.kind !== 'perde' || screen.torn) continue;
        const face = faceOf(screen.rect);
        const run = face.run === 'x' ? x : z;
        if (run < face.from - 0.35 || run > face.to + 0.35) continue;
        const away = Math.abs((face.run === 'x' ? z : x) - face.plane);
        if (away < near) {
          near = away;
          best = screen;
        }
      }
      const figure = best && figures.viewOf(id);
      if (!best || !figure) return;
      const shadow = this.shadowFor(figure.model);
      const face = faceOf(best.rect);
      const u = shadow.uniforms;
      u.uFoot.value.set(x, body.height, z);
      u.uNormal.value.set(face.run === 'x' ? 0 : 1, 0, face.run === 'x' ? 1 : 0);
      u.uTangent.value.set(face.run === 'x' ? 1 : 0, 0, face.run === 'x' ? 0 : 1);
      u.uPlane.value = face.plane;
      u.uSpan.value.set(face.from, face.to);
      u.uTop.value = this.top(best, view, scenery);
      // Farther from the cloth the shadow swells and pales.
      u.uGrow.value = 1.04 + near * 0.09;
      u.uStrength.value = 1 - Math.max(0, near - 1.8) / (REACH_M - 1.8);
      figure.root.updateWorldMatrix(true, true);
      for (const { source, copy } of shadow.parts) {
        copy.matrix.copy(source.matrixWorld);
        let visible = true;
        for (let node: Object3D | null = source; node && node !== figure.model; node = node.parent) visible &&= node.visible;
        copy.visible = visible;
      }
      shadow.used = true;
      count++;
    };
    one(view.player, PLAYER_ID);
    for (const actor of view.actors) if (!actor.dissolved) one(actor, actor.id);
  }

  /**
   * In a room with curtains everybody's shadow is built in the first frame, where its shaders are linked
   * with the rest: the first one to walk up to a curtain would stop the game for a third of a second.
   */
  private prepare(view: WorldView, figures: Figures): void {
    if (this.prepared === view.level.id) return;
    this.prepared = view.level.id;
    if (!view.screens.some((screen) => screen.kind === 'perde')) return;
    for (const id of [PLAYER_ID, ...view.actors.map((actor) => actor.id)]) {
      const figure = figures.viewOf(id);
      if (figure) this.shadowFor(figure.model);
    }
  }

  /** Built once per figure, then kept: it shares the figure's skeleton. */
  private shadowFor(model: Object3D): Shadow {
    let shadow = this.shadows.find((s) => s.model === model);
    if (shadow) return shadow;
    const uniforms: Uniforms = {
      uFoot: { value: new Vector3() },
      uNormal: { value: new Vector3() },
      uTangent: { value: new Vector3() },
      uPlane: { value: 0 },
      uSpan: { value: new Vector2() },
      uTop: { value: 3 },
      uGrow: { value: 1 },
      uStrength: { value: 1 },
    };
    const material = shadowMaterial(uniforms);
    const group = new Group();
    const parts: Shadow['parts'] = [];
    model.traverse((node) => {
      if (!(node instanceof Mesh) || node.userData.kfOutline) return;
      // The hero's see-through outline is a second mesh over the same geometry.
      if (parts.some((p) => p.source.geometry === node.geometry && p.source.parent === node.parent)) return;
      let copy: Mesh;
      if (node instanceof SkinnedMesh) {
        const skinned = new SkinnedMesh(node.geometry, material);
        skinned.bind(node.skeleton, node.bindMatrix);
        skinned.boundingSphere = node.boundingSphere;
        copy = skinned;
      } else copy = new Mesh(node.geometry, material);
      copy.matrixAutoUpdate = false;
      copy.frustumCulled = false;
      copy.renderOrder = 3;
      parts.push({ source: node, copy });
      group.add(copy);
    });
    shadow = { model, parts, group, material, uniforms, used: false };
    this.shadows.push(shadow);
    this.root.add(group);
    return shadow;
  }

  private dapple(screen: ScreenView, view: WorldView, index: number): boolean {
    const slot = this.dapples[index];
    if (!slot || !view.player.alive) return false;
    const { rect } = screen;
    const run = rect.w >= rect.d;
    const player = view.player.pos;
    const cx = rect.x + rect.w / 2;
    const cz = rect.z + rect.d / 2;
    const side = Math.sign(run ? player.z - cz : player.x - cx) || 1;
    const dx = Math.max(rect.x - player.x, 0, player.x - rect.x - rect.w);
    const dz = Math.max(rect.z - player.z, 0, player.z - rect.z - rect.d);
    const near = 1 - Math.max(0, Math.hypot(dx, dz) - DAPPLE_M) / 2.5;
    if (near <= 0) return false;
    const length = run ? rect.w : rect.d;
    const half = (run ? rect.d : rect.w) / 2 + DAPPLE_M / 2;
    slot.mesh.visible = true;
    slot.mesh.position.set(run ? cx : cx + side * half, heightAt(view.level, { x: cx, z: cz }) + DECAL_Y, run ? cz + side * half : cz);
    // The decal's far edge (local +z) lies away from the lattice.
    slot.mesh.rotation.y = run ? (side > 0 ? 0 : Math.PI) : side > 0 ? Math.PI / 2 : -Math.PI / 2;
    slot.mesh.scale.set(length, 1, DAPPLE_M);
    slot.uniforms.uSize.value.set(length, DAPPLE_M);
    slot.uniforms.uAlpha.value = Math.min(1, near);
    return true;
  }

  private hang(screenId: string, view: WorldView, scenery: Scenery, age: number): void {
    const cloth = scenery.get(`screen/${screenId}`);
    if (!(cloth instanceof Mesh) || !view.screens.some((s) => s.id === screenId)) return;
    let tear = this.tears.find((t) => t.id === screenId);
    if (!tear) {
      const halves = [new Mesh(cloth.geometry, cloth.material), new Mesh(cloth.geometry, cloth.material)] as [Mesh, Mesh];
      for (const half of halves) {
        half.position.copy(cloth.position);
        half.quaternion.copy(cloth.quaternion);
        half.scale.copy(cloth.scale);
        half.userData.home = cloth.position.clone();
        half.userData.scale = cloth.scale.clone();
        this.root.add(half);
      }
      tear = { id: screenId, age, halves };
      this.tears.push(tear);
    }
    tear.age = age;
  }

  private sway(dtMs: number): void {
    for (const tear of this.tears) {
      tear.age = Math.min(TEAR_MS, tear.age + dtMs);
      const t = tear.age / TEAR_MS;
      const eased = 1 - (1 - t) * (1 - t);
      tear.halves.forEach((half, i) => {
        const sign = i ? 1 : -1;
        const home = half.userData.home as Vector3;
        const scale = half.userData.scale as Vector3;
        half.geometry.computeBoundingBox();
        const span = (half.geometry.boundingBox!.max.x - half.geometry.boundingBox!.min.x) * scale.x;
        const width = lerp(0.5, 0.17, eased);
        this.side.set(1, 0, 0).applyQuaternion(half.quaternion);
        this.at.copy(home).addScaledVector(this.side, sign * (span / 2) * (1 - width));
        half.position.copy(this.at);
        // Bunched cloth gets thicker as it gets narrower.
        half.scale.set(scale.x * width, scale.y * (1 - 0.07 * eased), scale.z * (1 + 1.6 * eased));
      });
    }
  }

  dispose(): void {
    for (const shadow of this.shadows) shadow.material.dispose();
    for (const dapple of this.dapples) (dapple.mesh.material as ShaderMaterial).dispose();
    this.shadows.length = 0;
  }
}
