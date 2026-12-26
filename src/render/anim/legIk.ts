/**
 * Two-bone leg IK in model space: puts an ankle on a target with the knee bending towards a pole,
 * then sets the sole's yaw and pitch (toes stay flat while the heel lifts). No allocation per solve.
 */
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';

interface Leg {
  upper: Object3D;
  lower: Object3D;
  foot: Object3D;
  toes: Object3D;
  /** Rest orientations in model space. */
  upperRest: Quaternion;
  lowerRest: Quaternion;
  footRest: Quaternion;
  toesRest: Quaternion;
  /** Inverse of the rest basis (bone direction, forward) of thigh and shin. */
  upperBasis: Quaternion;
  lowerBasis: Quaternion;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const matrix = new Matrix4();
const bx = new Vector3();
const by = new Vector3();
const bz = new Vector3();

/** Orientation whose x runs along `along` and whose y leans towards `towards`. */
export function basis(out: Quaternion, along: Vector3, towards: Vector3): Quaternion {
  bx.copy(along).normalize();
  by.copy(towards).addScaledVector(bx, -towards.dot(bx)).normalize();
  bz.crossVectors(bx, by);
  return out.setFromRotationMatrix(matrix.makeBasis(bx, by, bz));
}

const chainQ = (bone: Object3D, model: Object3D, out: Quaternion): Quaternion => {
  out.copy(bone.quaternion);
  for (let at = bone.parent; at && at !== model; at = at.parent) out.premultiply(at.quaternion);
  return out;
};

export class LegRig {
  readonly thigh: number;
  readonly shin: number;
  /** Ankle height above the sole, model units. */
  readonly ankleHeight: number;
  /** Height of the hip joint above the hips bone. */
  readonly jointLift: number;
  private readonly legs: Leg[];
  private readonly hips: Object3D;
  private readonly hipQ = new Quaternion();
  private readonly hipP = new Vector3();
  private readonly joint = new Vector3();
  private readonly knee = new Vector3();
  private readonly end = new Vector3();
  private readonly line = new Vector3();
  private readonly bend = new Vector3();
  private readonly pole = new Vector3();
  private readonly upperQ = new Quaternion();
  private readonly lowerQ = new Quaternion();
  private readonly footQ = new Quaternion();
  private readonly goal = new Quaternion();
  private readonly yawQ = new Quaternion();
  private readonly pitchQ = new Quaternion();
  private readonly inverse = new Quaternion();

  /** `model` must be in its rest pose. */
  constructor(private readonly model: Object3D) {
    const bone = (name: string): Object3D => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`leg rig: no bone "${name}"`);
      return found;
    };
    this.hips = bone('hips');
    this.legs = ['l', 'r'].map((side) => {
      const upper = bone(`upperleg${side}`);
      const lower = bone(`lowerleg${side}`);
      const foot = bone(`foot${side}`);
      const toes = bone(`toes${side}`);
      const upperRest = chainQ(upper, model, new Quaternion());
      const lowerRest = chainQ(lower, model, new Quaternion());
      const thighDir = lower.position.clone().applyQuaternion(upperRest);
      const shinDir = foot.position.clone().applyQuaternion(lowerRest);
      return {
        upper,
        lower,
        foot,
        toes,
        upperRest,
        lowerRest,
        footRest: chainQ(foot, model, new Quaternion()),
        toesRest: chainQ(toes, model, new Quaternion()),
        upperBasis: basis(new Quaternion(), thighDir, FORWARD).invert(),
        lowerBasis: basis(new Quaternion(), shinDir, FORWARD).invert(),
      };
    });
    const leg = this.legs[0]!;
    this.thigh = leg.lower.position.length();
    this.shin = leg.foot.position.length();
    this.jointLift = leg.upper.position.y;
    this.readHips();
    this.ankleHeight =
      this.hipP.y + this.jointLift + leg.lower.position.clone().applyQuaternion(leg.upperRest).y + leg.foot.position.clone().applyQuaternion(leg.lowerRest).y;
  }

  get length(): number {
    return this.thigh + this.shin;
  }

  /** Model-space transform of the hips as they stand now; call before `joints` and `solve`. */
  readHips(): void {
    this.hipQ.copy(this.hips.quaternion);
    this.hipP.copy(this.hips.position);
    for (let at = this.hips.parent; at && at !== this.model; at = at.parent) {
      this.hipP.applyQuaternion(at.quaternion).add(at.position);
      this.hipQ.premultiply(at.quaternion);
    }
  }

  /** Model-space hip joint of a leg (0 left, 1 right). */
  hipJoint(side: number, out: Vector3): Vector3 {
    return out.copy(this.legs[side]!.upper.position).applyQuaternion(this.hipQ).add(this.hipP);
  }

  /** Model-space ankle of the pose currently on the bones. */
  ankle(side: number, out: Vector3): Vector3 {
    const { upper, lower, foot } = this.legs[side]!;
    this.hipJoint(side, out);
    this.upperQ.copy(this.hipQ).multiply(upper.quaternion);
    out.add(this.line.copy(lower.position).applyQuaternion(this.upperQ));
    this.lowerQ.copy(this.upperQ).multiply(lower.quaternion);
    return out.add(this.line.copy(foot.position).applyQuaternion(this.lowerQ));
  }

  /**
   * Blends the leg by `weight` towards: ankle on `target`, knee towards heading `yaw`, sole turned by
   * `yaw` and pitched by `pitch` (positive: toes down, heel up). All in model space.
   */
  solve(side: number, target: Vector3, yaw: number, pitch: number, weight: number): void {
    const leg = this.legs[side]!;
    const a = this.thigh;
    const b = this.shin;
    this.hipJoint(side, this.joint);
    this.line.subVectors(target, this.joint);
    const reach = Math.min((a + b) * 0.9995, Math.max(Math.abs(a - b) + 0.001, this.line.length()));
    this.line.normalize();
    // Knees point ahead and a touch outwards.
    const open = yaw + (side === 0 ? 0.12 : -0.12);
    this.pole.set(Math.sin(open), 0, Math.cos(open));
    this.bend.copy(this.pole).addScaledVector(this.line, -this.pole.dot(this.line)).normalize();
    const cos = Math.min(1, Math.max(-1, (a * a + reach * reach - b * b) / (2 * a * reach)));
    this.knee.copy(this.joint).addScaledVector(this.line, a * cos).addScaledVector(this.bend, a * Math.sqrt(1 - cos * cos));
    this.end.copy(this.joint).addScaledVector(this.line, reach);

    basis(this.upperQ, this.line.subVectors(this.knee, this.joint), this.pole).multiply(leg.upperBasis).multiply(leg.upperRest);
    basis(this.lowerQ, this.line.subVectors(this.end, this.knee), this.pole).multiply(leg.lowerBasis).multiply(leg.lowerRest);
    this.yawQ.setFromAxisAngle(Y, yaw);
    this.pitchQ.setFromAxisAngle(X, pitch);
    this.footQ.copy(this.yawQ).multiply(this.pitchQ).multiply(leg.footRest);

    this.apply(leg.upper, this.goal.copy(this.inverse.copy(this.hipQ).invert()).multiply(this.upperQ), weight);
    this.apply(leg.lower, this.goal.copy(this.inverse.copy(this.upperQ).invert()).multiply(this.lowerQ), weight);
    this.apply(leg.foot, this.goal.copy(this.inverse.copy(this.lowerQ).invert()).multiply(this.footQ), weight);
    // The ball of the foot stays flat on the floor while the heel rises.
    this.pitchQ.setFromAxisAngle(X, Math.min(0, pitch));
    this.goal.copy(this.yawQ).multiply(this.pitchQ).multiply(leg.toesRest).premultiply(this.inverse.copy(this.footQ).invert());
    this.apply(leg.toes, this.goal, weight);
  }

  private apply(bone: Object3D, goal: Quaternion, weight: number): void {
    if (weight >= 1) bone.quaternion.copy(goal);
    else bone.quaternion.slerp(goal, weight);
  }
}
