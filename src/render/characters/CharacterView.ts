/** One character on screen: a cloned rig, its animation director and the additive layers. */
import { GreaterDepth, Group, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterAnimSet } from '../../content/animsets/data/define';
import type { CharacterModel } from '../../content/animsets/data/models';
import { AnimationDirector, type BodyAnimInput } from '../anim/director';
import { Stride, type Ground } from '../anim/footplant';
import { ShadowStep } from '../anim/shadowStep';
import { StaffHold } from '../anim/staffHold';
import { PoleStrike, type ArmsFrame } from '../anim/poleStrike';
import { PuppetStep } from '../anim/puppet';
import { applyAdditive, createAdditive, type Additive, type Bones } from '../anim/procedural';
import type { ClipLibrary } from '../anim/clips';
import type { LightMaterialPatcher } from '../contracts';
import { dressCharacter, type CharacterMaterials } from './materials';
import { dressShadow } from './shadowDress';
import { inStrike, Swipe } from './swipe';
import type { AttackShape } from '../../sim/contracts/content';
import type { ActionView } from '../../sim/contracts/view';

/** Longer strikes (the boss's turning beam) are not a swing. */
const MAX_SWING_MS = 600;

export interface ViewSources {
  template: Group;
  clips: ClipLibrary;
  set: CharacterAnimSet;
  patcher: LightMaterialPatcher;
}

/** Half an arrow, model units: the nock sits in the drawing hand. */
const ARROW_HALF = 0.55;
const AHEAD = new Vector3(0, 0, 1);
const grip = new Vector3();

/** How much nearer than the body something must be before it counts as cover, metres. */
const COVER_BIAS_M = 0.3;

/**
 * Opaque on purpose: it must be drawn before the body (renderOrder). As a transparent material it
 * would come after, pass the inverted test against the body's own front faces and wash it pale.
 */
const outlineMaterial = new MeshBasicMaterial({ color: 0x1b3947, depthFunc: GreaterDepth, depthWrite: false });
// Pulled towards the camera so that the floor under the feet and a brushed edge do not count.
outlineMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
  gl_Position = projectionMatrix * (mvPosition + vec4(0.0, 0.0, ${COVER_BIAS_M.toFixed(2)}, 0.0));`,
  );
};

export class CharacterView {
  /** Placed and turned in the world. */
  readonly root = new Group();
  readonly model: Object3D;
  readonly director: AnimationDirector;
  readonly additive: Additive = createAdditive();
  readonly materials: CharacterMaterials;
  readonly bones: Bones;
  /** Lives in world space: whoever places this view adds its mesh to the scene. */
  readonly swipe: Swipe | null;
  /** Where the body stands and how it travels: whoever drives this view keeps it current. */
  readonly ground: Ground = { x: 0, y: 0, z: 0, facing: 0, vx: 0, vz: 0, sneaking: false, hipYaw: 0, planted: true, hold: false };
  readonly stride: Stride;
  /** Strength and heading (relative to the facing) of a dash in progress. */
  readonly glide = { amount: 0, yaw: 0 };
  private readonly shadowStep: ShadowStep;
  readonly staff: StaffHold | null;
  readonly pole: PoleStrike | null;
  private readonly puppet: PuppetStep | null;
  private readonly arms: ArmsFrame = { action: null, alive: true, phase: 0, moving: 0 };
  private readonly tintRim: ((flash: number) => void) | null = null;
  private readonly rig: readonly (Object3D | null)[];
  private readonly props = new Map<string, Object3D>();
  private readonly hipsIndex: number;

  constructor(
    readonly spec: CharacterModel,
    sources: ViewSources,
    outlined = false,
  ) {
    this.model = cloneSkinned(sources.template);
    this.model.scale.setScalar(spec.scale);
    this.root.add(this.model);
    // Built before any clip has touched the bones: it reads the leg lengths off the rest pose.
    this.stride = new Stride(this.model, spec.scale);
    this.shadowStep = new ShadowStep(this.model);
    this.staff = spec.staff ? new StaffHold(this.model) : null;
    this.pole = spec.moves || spec.carry ? new PoleStrike(this.model, spec.moves, spec.carry) : null;
    this.puppet = spec.stepMs ? new PuppetStep(this.model, spec.stepMs) : null;
    if (spec.armScale) for (const side of ['l', 'r']) this.model.getObjectByName(`upperarm${side}`)!.scale.setScalar(spec.armScale);
    this.swipe = spec.blade ? new Swipe(spec.blade) : null;
    this.director = new AnimationDirector(sources.clips, sources.set);
    if (spec.shadow === undefined) this.materials = dressCharacter(this.model, sources.patcher, spec.watchman, spec.edge);
    else {
      const dressed = dressShadow(this.model, spec.shadow);
      this.materials = dressed;
      this.tintRim = dressed.rimColour;
    }
    this.rig = sources.clips.rig.names.map((name) => this.model.getObjectByName(name) ?? null);
    this.hipsIndex = sources.clips.rig.index('hips');
    const bone = (name: string): Object3D => {
      const found = this.model.getObjectByName(name);
      if (!found) throw new Error(`${spec.file}.glb has no bone "${name}"`);
      return found;
    };
    this.bones = {
      hips: bone('hips'),
      spine: bone('spine'),
      chest: bone('chest'),
      head: bone('head'),
      upperArmL: bone('upperarml'),
      lowerArmL: bone('lowerarml'),
      handL: bone('handslotl'),
    };
    this.model.traverse((node) => {
      if (node.name.startsWith('prop_')) this.props.set(node.name.slice(5), node);
    });
    if (outlined) this.addOutline();
  }

  showProp(name: string, visible: boolean): void {
    const prop = this.props.get(name);
    if (prop) prop.visible = visible;
  }

  bone(name: 'handslotr' | 'handslotl' | 'head' | 'chest' | 'hips'): Object3D {
    return this.model.getObjectByName(name)!;
  }

  /** Advances the animation by `dtMs` (0 freezes it) and writes the bones. */
  animate(input: BodyAnimInput, dtMs: number): void {
    this.ground.hipYaw = this.director.hipYaw;
    this.stride.advance(this.ground, dtMs);
    input.gaitPhase = this.stride.phase;
    input.gaitBack = this.stride.back;
    const pose = this.director.update(input, dtMs);
    for (let i = 0; i < this.rig.length; i++) {
      const bone = this.rig[i];
      if (bone) bone.quaternion.fromArray(pose.q, i * 4);
    }
    this.rig[this.hipsIndex]?.position.fromArray(pose.hips);
    this.additive.hipYaw = this.director.hipYaw;
    applyAdditive(this.bones, this.model, this.additive);
    this.ground.planted = input.alive && this.director.feetPlanted;
    this.stride.apply(this.bones.hips, this.ground, dtMs);
    this.shadowStep.apply(this.bones.hips, this.glide.yaw, this.glide.amount);
    this.staff?.apply();
    if (this.pole) {
      const arms = this.arms;
      arms.action = input.action;
      arms.alive = input.alive;
      arms.phase = this.stride.phase;
      arms.moving = this.stride.moving;
      this.pole.apply(arms, this.bones, dtMs);
    }
    this.puppet?.apply(dtMs);
    if (this.spec.sheathed) {
      const action = input.action;
      for (const { prop, until, thrown } of this.spec.sheathed) {
        const out = action !== null && until.includes(action.id) && !(thrown && action.elapsedMs > action.durations.windup);
        this.showProp(prop, out);
      }
    }
    this.tintRim?.(this.materials.flash.value);
  }

  /** Call after the view is placed and animated: sweeps the weapon trail through a melee strike. */
  trail(action: ActionView | null, shape: AttackShape['kind'] | null, dtMs: number): void {
    if (!this.swipe) return;
    // A takedown goes straight in: an arc through the victim's chest would read as a slash.
    const striking =
      action !== null && action.id !== 'takedown' && shape !== null && shape !== 'projectile' && action.durations.active < MAX_SWING_MS && inStrike(action);
    if (!striking && !this.swipe.mesh.visible) return;
    this.root.updateWorldMatrix(true, true);
    this.swipe.update(this.bone('handslotr'), striking, dtMs);
  }

  /** Lays the nocked arrow from the drawing hand across the bow grip. World matrices must be current. */
  nockArrow(): void {
    const arrow = this.props.get('arrow');
    if (!arrow?.visible || !arrow.parent) return;
    arrow.parent.worldToLocal(this.bone('handslotl').getWorldPosition(grip));
    // Hands still together: the direction means nothing yet.
    if (grip.lengthSq() < 0.09) return;
    grip.normalize();
    arrow.quaternion.setFromUnitVectors(AHEAD, grip);
    arrow.position.copy(grip).multiplyScalar(ARROW_HALF);
    arrow.updateWorldMatrix(false, true);
  }

  /**
   * A flat silhouette drawn only where something nearer hides the character: it is rendered after
   * the world and before the body itself, with an inverted depth test.
   */
  private addOutline(): void {
    const meshes: Mesh[] = [];
    this.model.traverse((node) => {
      if (node instanceof Mesh) meshes.push(node);
    });
    for (const mesh of meshes) {
      mesh.renderOrder = 3;
      if (!(mesh instanceof SkinnedMesh)) continue;
      const shell = new SkinnedMesh(mesh.geometry, outlineMaterial);
      shell.bind(mesh.skeleton, mesh.bindMatrix);
      shell.boundingSphere = mesh.boundingSphere;
      shell.position.copy(mesh.position);
      shell.quaternion.copy(mesh.quaternion);
      shell.scale.copy(mesh.scale);
      shell.renderOrder = 2;
      shell.frustumCulled = false;
      mesh.parent!.add(shell);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.swipe?.mesh.removeFromParent();
    this.swipe?.dispose();
    for (const material of this.materials.all) material.dispose();
  }
}
