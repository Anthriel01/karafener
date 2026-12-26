/** Additive layers written onto the bones after the clip pose: things no clip in the pack does. */
import { Quaternion, Vector3, type Object3D } from 'three';

export interface Additive {
  hipYaw: number;
  /** Pitch and roll of the torso from acceleration, radians. */
  leanPitch: number;
  leanRoll: number;
  /** Head turn relative to facing, radians. */
  lookYaw: number;
  lookPitch: number;
  /** 0..1 strength of the crouch-idle breathing. */
  breathe: number;
  /** Seconds, for the breathing cycle. */
  time: number;
  /** 0..1 recoil after a hit or alarm, decaying. */
  flinch: number;
  /** Body wind-up: positive draws the weapon shoulder and chest back, negative throws them in. */
  coil: number;
  /** Constant forward curve of the back, radians. */
  stoop: number;
  /** 0..1 reeling after a stagger. */
  slump: number;
  /** Raises the left arm towards a world point (lantern held out to drink a lamp). */
  reach: number;
  reachTarget: Vector3;
}

export const createAdditive = (): Additive => ({
  hipYaw: 0,
  leanPitch: 0,
  leanRoll: 0,
  lookYaw: 0,
  lookPitch: 0,
  breathe: 0,
  time: 0,
  flinch: 0,
  coil: 0,
  stoop: 0,
  slump: 0,
  reach: 0,
  reachTarget: new Vector3(),
});

export interface Bones {
  hips: Object3D;
  spine: Object3D;
  chest: Object3D;
  head: Object3D;
  upperArmL: Object3D;
  lowerArmL: Object3D;
  handL: Object3D;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const turn = new Quaternion();
const parent = new Quaternion();
const inverse = new Quaternion();

/** Rotates a bone by `rotation` expressed in the model's frame (x right, y up, z forward). */
function rotateInModel(bone: Object3D, rotation: Quaternion, model: Object3D): void {
  parent.identity();
  for (let at = bone.parent; at && at !== model; at = at.parent) parent.premultiply(at.quaternion);
  inverse.copy(parent).invert();
  bone.quaternion.premultiply(parent).premultiply(rotation).premultiply(inverse);
}

const about = (bone: Object3D, axis: Vector3, angle: number, model: Object3D): void => {
  if (Math.abs(angle) > 1e-3) rotateInModel(bone, turn.setFromAxisAngle(axis, angle), model);
};

/** Turns a bone about a model axis. */
export const turnBone = (bone: Object3D, axis: 'x' | 'y' | 'z', angle: number, model: Object3D): void =>
  about(bone, axis === 'x' ? X : axis === 'y' ? Y : Z, angle, model);

export function applyAdditive(bones: Bones, model: Object3D, a: Additive): void {
  // Legs follow the travel direction; the torso is turned back onto the aim.
  about(bones.hips, Y, a.hipYaw, model);
  about(bones.spine, Y, -a.hipYaw * 0.75, model);
  about(bones.chest, Y, -a.hipYaw * 0.25, model);

  const breath = Math.sin(a.time * 2.1) * a.breathe;
  about(bones.spine, X, a.leanPitch, model);
  about(bones.spine, Z, a.leanRoll, model);
  about(bones.chest, X, breath * 0.075 - a.flinch * 0.45, model);
  // Planted feet stay put, so this flexes the knees.
  bones.hips.position.y += breath * 0.024;

  about(bones.chest, Y, a.lookYaw * 0.22, model);
  about(bones.head, Y, a.lookYaw * 0.72, model);
  about(bones.head, X, a.lookPitch - a.flinch * 0.3 - breath * 0.05, model);

  // The weapon is in the right hand: winding up turns that shoulder away, the strike drives it through.
  about(bones.spine, Y, -a.coil * 0.34, model);
  about(bones.chest, Y, -a.coil * 0.2, model);
  // Forward only slightly: from this camera a deep bow hides the face and the weapon behind the hat.
  about(bones.spine, X, -a.coil * (a.coil > 0 ? 0.2 : 0.07), model);
  about(bones.head, Y, a.coil * 0.4, model);
  bones.hips.position.y -= Math.abs(a.coil) * 0.025;

  if (a.stoop !== 0) {
    // Bent at the back, chin up to still see ahead.
    about(bones.spine, X, a.stoop * 0.6, model);
    about(bones.chest, X, a.stoop * 0.4, model);
    about(bones.head, X, -a.stoop * 0.55, model);
  }

  if (a.slump > 0.01) {
    about(bones.spine, X, a.slump * 0.3, model);
    about(bones.spine, Z, a.slump * 0.16 * Math.sin(a.time * 5.2), model);
    about(bones.head, X, a.slump * 0.35, model);
    about(bones.head, Z, a.slump * 0.22 * Math.sin(a.time * 4.1 + 1), model);
  }

  if (a.reach > 0.01) reachArm(bones, model, a);
}

const shoulder = new Vector3();
const hand = new Vector3();
const want = new Vector3();
const current = new Vector3();
const world = new Quaternion();
const worldInverse = new Quaternion();
const swingQ = new Quaternion();
const identity = new Quaternion();

/** Swings the whole left arm so that the hand points at the target, straightening the elbow. */
function reachArm(bones: Bones, model: Object3D, a: Additive): void {
  bones.lowerArmL.quaternion.slerp(identity, a.reach * 0.6);
  model.updateWorldMatrix(true, true);
  bones.upperArmL.getWorldPosition(shoulder);
  bones.handL.getWorldPosition(hand);
  current.subVectors(hand, shoulder).normalize();
  want.subVectors(a.reachTarget, shoulder).normalize();
  // Never above shoulder-plus, or the arm crosses the hood.
  want.y = Math.max(-0.35, Math.min(0.45, want.y));
  want.normalize();
  swingQ.setFromUnitVectors(current, want);
  swingQ.slerp(identity, 1 - a.reach);
  bones.upperArmL.parent!.getWorldQuaternion(world);
  worldInverse.copy(world).invert();
  bones.upperArmL.quaternion.premultiply(world).premultiply(swingQ).premultiply(worldInverse);
}
