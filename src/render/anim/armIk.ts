/**
 * Two-bone arm IK in model space: puts the hand slot on a point and turns whatever it holds along a
 * direction. Wrist and hand stay at rest, so forearm and hand act as one bone. No allocation per solve.
 */
import { Quaternion, Vector3, type Object3D } from 'three';
import { basis } from './legIk';

const Y = new Vector3(0, 1, 0);

export class ArmIk {
  private readonly upper: Object3D;
  private readonly lower: Object3D;
  private readonly wrist: Object3D;
  private readonly hand: Object3D;
  private readonly slot: Object3D;
  private readonly wristRest = new Quaternion();
  private readonly handRest = new Quaternion();
  private readonly upperRest = new Quaternion();
  private readonly lowerRest = new Quaternion();
  private readonly upperBasis = new Quaternion();
  private readonly lowerBasis = new Quaternion();
  /** Elbow to hand slot in the forearm's frame. */
  private readonly reach = new Vector3();
  private readonly parentQ = new Quaternion();
  private readonly parentP = new Vector3();
  private readonly shoulder = new Vector3();
  private readonly elbow = new Vector3();
  private readonly end = new Vector3();
  private readonly line = new Vector3();
  private readonly bend = new Vector3();
  private readonly upperQ = new Quaternion();
  private readonly lowerQ = new Quaternion();
  private readonly goal = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly slotQ = new Quaternion();

  /** `model` must be in its rest pose. */
  constructor(
    private readonly model: Object3D,
    side: 'l' | 'r',
  ) {
    const bone = (name: string): Object3D => {
      const found = model.getObjectByName(`${name}${side}`);
      if (!found) throw new Error(`arm rig: no bone "${name}${side}"`);
      return found;
    };
    this.upper = bone('upperarm');
    this.lower = bone('lowerarm');
    this.wrist = bone('wrist');
    this.hand = bone('hand');
    this.slot = bone('handslot');
    this.wristRest.copy(this.wrist.quaternion);
    this.handRest.copy(this.hand.quaternion);
    this.reach.copy(this.slot.position).applyQuaternion(this.handRest).add(this.hand.position);
    this.reach.applyQuaternion(this.wristRest).add(this.wrist.position);
    for (let at: Object3D | null = this.upper; at && at !== model; at = at.parent) this.upperRest.premultiply(at.quaternion);
    this.lowerRest.copy(this.upperRest).multiply(this.lower.quaternion);
    const down = new Vector3(0, -1, 0);
    basis(this.upperBasis, this.lower.position.clone().applyQuaternion(this.upperRest), down).invert();
    basis(this.lowerBasis, this.reach.clone().applyQuaternion(this.lowerRest), down).invert();
  }

  /**
   * Blends the arm by `weight` towards: hand slot on `target`, elbow towards `pole`; when `along` is
   * given the held thing points that way (model space, unit).
   */
  solve(target: Vector3, pole: Vector3, along: Vector3 | null, weight: number): void {
    if (weight <= 0.001) return;
    this.parentQ.identity();
    this.parentP.set(0, 0, 0);
    this.shoulder.copy(this.upper.position);
    for (let at = this.upper.parent; at && at !== this.model; at = at.parent) {
      this.shoulder.applyQuaternion(at.quaternion).add(at.position);
      this.parentQ.premultiply(at.quaternion);
    }
    // A lengthened arm (bone scale) reaches further; its angles stay the same.
    const stretch = this.upper.scale.x;
    const a = this.lower.position.length() * stretch;
    const b = this.reach.length() * stretch;
    this.line.subVectors(target, this.shoulder);
    const length = Math.min((a + b) * 0.999, Math.max(Math.abs(a - b) + 0.01, this.line.length()));
    this.line.normalize();
    this.bend.copy(pole).addScaledVector(this.line, -pole.dot(this.line)).normalize();
    const cos = Math.min(1, Math.max(-1, (a * a + length * length - b * b) / (2 * a * length)));
    this.elbow.copy(this.shoulder).addScaledVector(this.line, a * cos).addScaledVector(this.bend, a * Math.sqrt(1 - cos * cos));
    this.end.copy(this.shoulder).addScaledVector(this.line, length);

    basis(this.upperQ, this.line.subVectors(this.elbow, this.shoulder), pole).multiply(this.upperBasis).multiply(this.upperRest);
    basis(this.lowerQ, this.line.subVectors(this.end, this.elbow), pole).multiply(this.lowerBasis).multiply(this.lowerRest);

    this.blend(this.upper, this.goal.copy(this.inverse.copy(this.parentQ).invert()).multiply(this.upperQ), weight);
    this.blend(this.lower, this.goal.copy(this.inverse.copy(this.upperQ).invert()).multiply(this.lowerQ), weight);
    this.blend(this.wrist, this.wristRest, weight);
    this.blend(this.hand, this.handRest, weight);
    if (!along) return;
    this.slotQ.copy(this.lowerQ).multiply(this.wristRest).multiply(this.handRest);
    this.goal.setFromUnitVectors(Y, along).premultiply(this.inverse.copy(this.slotQ).invert());
    this.blend(this.slot, this.goal, weight);
  }

  private blend(bone: Object3D, goal: Quaternion, weight: number): void {
    if (weight >= 1) bone.quaternion.copy(goal);
    else bone.quaternion.slerp(goal, weight);
  }
}
