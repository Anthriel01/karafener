/**
 * Plays the choreography of `armMoves` over the clip pose: each attack winds up to a silhouette of
 * its own, holds it, then drives through; between attacks the arms keep whatever they carry. The
 * pack's two-handed clips are sword swings and read as one motion from the game camera.
 */
import { Vector3, type Object3D } from 'three';
import type { ActionView } from '../../sim/contracts/view';
import { ArmIk } from './armIk';
import { CARRIES, MOVE_SETS, type ArmMove, type Carry, type Hold, type Key, type MoveSet } from './armMoves';
import { turnBone, type Bones } from './procedural';

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export interface ArmsFrame {
  action: ActionView | null;
  alive: boolean;
  /** Gait cycle position and how far into the gait the body is. */
  phase: number;
  moving: number;
}

export class PoleStrike {
  private readonly right: ArmIk;
  private readonly left: ArmIk;
  private readonly moves: MoveSet;
  private readonly carry: Carry | null;
  private readonly grip = new Vector3();
  private readonly dir = new Vector3(0, 1, 0);
  private readonly other = new Vector3();
  private readonly otherDir = new Vector3();
  private readonly elbowRight = new Vector3(-1, -0.45, -0.4).normalize();
  private readonly elbowLeft = new Vector3(1, -0.55, -0.2).normalize();
  private readonly ear = new Vector3(0.48, 1.34, 0.32);
  private move: ArmMove | null = null;
  private weight = 0;
  private held = 0;
  private twist = 0;
  private bend = 0;
  private head = 0;
  private tip = 0;
  private readonly arm: Object3D;
  /** The arm's own length, while a move has it drawn out. */
  private rest = 0;

  /** `model` must be in its rest pose. */
  constructor(
    private readonly model: Object3D,
    moves: keyof typeof MOVE_SETS | undefined,
    carry: keyof typeof CARRIES | undefined,
  ) {
    this.arm = model.getObjectByName('upperarml')!;
    this.right = new ArmIk(model, 'r');
    this.left = new ArmIk(model, 'l');
    this.moves = moves ? MOVE_SETS[moves] : {};
    this.carry = carry ? CARRIES[carry] : null;
  }

  /** True when this action is danced here (the generic torso wind-up stays out of it). */
  owns(actionId: string | undefined): boolean {
    return actionId !== undefined && actionId in this.moves;
  }

  /** Writes torso and arms over the clip pose; call after the footwork. */
  apply(frame: ArmsFrame, bones: Bones, dtMs: number): void {
    const { action, alive } = frame;
    const move = action ? this.moves[action.id] : undefined;
    let goal = 0;
    if (move && action) {
      this.move = move;
      goal = this.time(move, action);
    }
    // Lags the clock a little so a broken-off swing (stagger, death) lets go instead of popping.
    this.weight += (goal - this.weight) * (1 - Math.exp(-dtMs / 35));
    const free = alive && !action ? 1 : 0;
    this.held += (free - this.held) * (1 - Math.exp(-dtMs / 90));
    this.holdArms(frame, this.held * (1 - this.weight));
    this.lengthen(this.weight);
    this.strike(bones, this.weight);
  }

  /** Sets grip and torso for this moment of the action; returns how much of it should show. */
  private time(move: ArmMove, action: ActionView): number {
    const { windup, active, recover } = action.durations;
    const t = action.elapsedMs;
    const release = windup - Math.min(110, windup * 0.35);
    if (t < release) {
      // A last small draw while holding, so the pose breathes before it goes.
      this.pose(move.wound, move.wound, 0, 1 + 0.08 * smooth(windup * 0.45, release, t));
    } else if (t < windup) {
      const k = (t - release) / Math.max(1, windup - release);
      this.pose(move.wound, move.hit, k * k, 1);
    } else {
      const k = Math.min(1, (t - windup) / Math.max(1, active + 70));
      this.pose(move.hit, move.follow, k * (2 - k), 1);
    }
    if (move.shake) {
      const wave = Math.sin(t * 0.028) * move.shake;
      this.dir.x += Math.sin(wave);
      this.dir.normalize();
      this.grip.x += wave * 0.09;
    }
    this.tip = move.cup ?? 0;
    if (move.cup) this.head += Math.sin(t * 0.0042) * 0.45;
    return smooth(0, windup * 0.4, t) * (1 - smooth(windup + active + recover * 0.45, windup + active + recover * 0.95, t));
  }

  private strike(bones: Bones, w: number): void {
    const move = this.move;
    if (w <= 0.01 || !move) return;
    turnBone(bones.spine, 'y', this.twist * 0.6 * w, this.model);
    turnBone(bones.chest, 'y', this.twist * 0.4 * w, this.model);
    turnBone(bones.spine, 'x', this.bend * w, this.model);
    turnBone(bones.head, 'y', this.head * w, this.model);
    if (this.tip) turnBone(bones.head, 'z', -this.tip * w, this.model);
    if (move.left !== 'only') this.right.solve(this.grip, this.elbowRight, this.dir, w);
    else if (move.off) this.hold(this.right, move.off, this.elbowRight, 0, w);
    if (move.left) {
      this.other.set(-this.grip.x, this.grip.y, this.grip.z);
      this.otherDir.set(-this.dir.x, this.dir.y, this.dir.z);
      this.left.solve(this.other, this.elbowLeft, this.otherDir, w);
    } else if (move.cup) {
      this.left.solve(this.ear, this.elbowLeft, null, w);
    } else if (move.second) {
      this.other.copy(this.grip).addScaledVector(this.dir, move.second);
      this.left.solve(this.other, this.elbowLeft, null, w);
    }
  }

  private lengthen(w: number): void {
    const more = this.move?.stretch && w > 0.01 ? (this.move.stretch - 1) * w : 0;
    if (more > 0) {
      this.rest ||= this.arm.scale.x;
      this.arm.scale.setScalar(this.rest * (1 + more));
    } else if (this.rest) {
      this.arm.scale.setScalar(this.rest);
      this.rest = 0;
    }
  }

  private holdArms({ phase, moving }: ArmsFrame, weight: number): void {
    const carry = this.carry;
    if (!carry || weight <= 0.01) return;
    const stride = Math.sin(phase * Math.PI * 2) * carry.swing * moving;
    if (carry.right) this.hold(this.right, carry.right, this.elbowRight, stride, weight);
    if (carry.left) this.hold(this.left, carry.left, this.elbowLeft, -stride, weight);
  }

  private hold(arm: ArmIk, hold: Hold, pole: Vector3, stride: number, weight: number): void {
    this.other.set(hold.grip[0], hold.grip[1] + Math.max(0, stride) * 0.35, hold.grip[2] + stride);
    const along = hold.dir ? this.otherDir.set(hold.dir[0], hold.dir[1], hold.dir[2]).normalize() : null;
    arm.solve(this.other, pole, along, weight);
  }

  private pose(from: Key, to: Key, t: number, draw: number): void {
    this.grip.set(mix(from.grip[0], to.grip[0], t), mix(from.grip[1], to.grip[1], t), mix(from.grip[2], to.grip[2], t));
    const yaw = mix(from.yaw, to.yaw, t) * draw;
    const pitch = mix(from.pitch, to.pitch, t);
    this.dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.twist = mix(from.twist, to.twist, t) * draw;
    this.bend = mix(from.bend, to.bend, t);
    this.head = mix(from.head, to.head, t);
  }
}
