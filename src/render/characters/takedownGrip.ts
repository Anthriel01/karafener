/**
 * The hero's takedown against a real body. Both heads are huge and the sim stands the two in one
 * line, which no clip can know about: the hero is drawn to the victim's side and behind, drops onto
 * its knees so its head stays under the victim's shoulder, clamps a hand over the mouth and drives
 * the dagger in under the shoulder blade. `tests/takedown.test.ts` keeps the two heads apart.
 */
import { Vector3, type Object3D } from 'three';
import type { ActionView } from '../../sim/contracts/view';
import { ArmIk } from '../anim/armIk';
import { LegRig } from '../anim/legIk';
import { turnBone } from '../anim/procedural';
import type { CharacterView } from './CharacterView';

/** Where the sim seats the victim, ahead of the attacker, metres. */
const SEAT_M = 0.8;
export const TAKEDOWN_POSE = {
  /** Where the hero is drawn, from the victim: behind it and to its left, metres. */
  back: 0.42,
  side: 0.54,
  /** Turned in towards the victim, radians. */
  yaw: -0.26,
  /** Hips down, model units; spine forward and away from the victim, radians. */
  drop: 0.34,
  bend: -0.05,
  away: 0.4,
  tilt: 0.29,
  /** The blow drives the victim on, away from the attacker's head, metres. */
  shove: 0.16,
  /** The victim's back arched and head pulled back, radians. */
  arch: 0,
  /** The victim is turned this far as it falls, and the hero lets go this long after the blow. */
  twist: 1.61,
  hold: 57,
  /** Longest the hand reaches for the mouth, as a factor of the pack's arm. */
  stretch: 2.05,
};

/** Grip to point of the dagger, model units. */
const BLADE = 0.98;
const STAB = new Vector3(-0.3, 0.34, 0.89).normalize();
const COCKED = new Vector3(-0.2, 0.12, 0.97).normalize();
/** In the victim's chest and head bones' frames, model units. */
const BLADE_AT = new Vector3(0.12, 0.02, -0.14);
export const MOUTH = new Vector3(0.42, 0.2, 0.58);
const ELBOW_R = new Vector3(-1, -0.5, -0.2).normalize();
export const ELBOW_L = new Vector3(0.78, 0.1, 0.39).normalize();
/** Ankles off the body's centre: the near foot steps in, the far knee goes down behind. */
const STANCE = [
  { x: 0.2, z: 0.2, lift: 0, pitch: 0 },
  { x: -0.18, z: -0.3, lift: 0.06, pitch: 1.1 },
];

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Both death clips fall backwards: the body is turned so it goes down on the side away from the hero. */
export const takedownTwist = (sinceMs: number): number => TAKEDOWN_POSE.twist * smooth(90, 420, sinceMs);

interface Victim {
  view: CharacterView;
  chest: Object3D;
  spine: Object3D;
  head: Object3D;
}

export class TakedownGrip {
  private readonly right: ArmIk;
  private readonly left: ArmIk;
  private readonly legs: LegRig;
  private readonly arm: Object3D;
  private readonly hips: Object3D;
  private readonly spine: Object3D;
  private readonly head: Object3D;
  private readonly shoulder: Object3D;
  private readonly reach: number;
  private victim: Victim | null = null;
  private stretched = false;
  private readonly grip = new Vector3();
  private readonly point = new Vector3();
  private readonly along = new Vector3();
  private readonly from = new Vector3();

  /** `hero` must be in its rest pose. */
  constructor(private readonly hero: CharacterView) {
    const bone = (name: string): Object3D => hero.model.getObjectByName(name)!;
    this.right = new ArmIk(hero.model, 'r');
    this.left = new ArmIk(hero.model, 'l');
    this.legs = new LegRig(hero.model);
    this.arm = bone('upperarml');
    this.hips = bone('hips');
    this.spine = bone('spine');
    this.head = bone('head');
    this.shoulder = this.arm;
    hero.root.updateWorldMatrix(true, true);
    const at = (name: string): Vector3 => bone(name).getWorldPosition(new Vector3());
    this.reach = (at('upperarml').distanceTo(at('lowerarml')) + at('lowerarml').distanceTo(at('handslotl'))) / hero.model.scale.x;
  }

  begin(victim: CharacterView): void {
    const bone = (name: string): Object3D => victim.model.getObjectByName(name)!;
    this.victim = { view: victim, chest: bone('chest'), spine: bone('spine'), head: bone('head') };
  }

  /** Draws the hero from where the sim stands it to its place beside the victim's back. */
  place(action: ActionView | null, facing: number, root: Object3D): void {
    if (!action || action.id !== 'takedown') return;
    const w = this.weight(action);
    // Aside and down first, then in: closing straight up would put one head through the other.
    const ahead = (SEAT_M - TAKEDOWN_POSE.back) * w * smooth(action.durations.windup * 0.35, action.durations.windup, action.elapsedMs);
    const side = TAKEDOWN_POSE.side * w;
    root.position.x += Math.sin(facing) * ahead + Math.cos(facing) * side;
    root.position.z += Math.cos(facing) * ahead - Math.sin(facing) * side;
  }

  /** Added to the hero's facing. */
  turn(action: ActionView | null): number {
    return TAKEDOWN_POSE.yaw * this.weight(action);
  }

  /** Call once both bodies are placed, turned and animated. */
  apply(action: ActionView | null): void {
    const w = this.weight(action);
    const victim = this.victim;
    if (w <= 0.001 || !victim || !action) {
      if (this.stretched) this.arm.scale.setScalar(1);
      this.stretched = false;
      return;
    }
    const { windup, active } = action.durations;
    const t = action.elapsedMs;
    const struck = windup + active;
    // Raised, driven in by the end of the windup, then drawn part of the way back out.
    const plunge = smooth(windup * 0.5, windup, t) * (1 - 0.5 * smooth(struck + 40, struck + 160, t));
    const pose = TAKEDOWN_POSE;
    const model = this.hero.model;

    const root = victim.view.root.position;
    this.from.subVectors(root, this.hero.root.position).setY(0).normalize();
    root.addScaledVector(this.from, pose.shove * smooth(0, windup * 0.3, t));

    // The victim is pulled back onto the blade.
    const arch = pose.arch * w * (1 - smooth(struck + 60, struck + 220, t));
    turnBone(victim.spine, 'x', -arch, victim.view.model);
    turnBone(victim.head, 'x', -arch * 1.4, victim.view.model);

    this.kneel(w);
    turnBone(this.spine, 'x', pose.bend * w, model);
    turnBone(this.spine, 'z', -pose.away * w, model);
    turnBone(this.head, 'z', -pose.tilt * w, model);
    turnBone(this.head, 'y', -0.5 * w, model);

    this.hero.root.updateWorldMatrix(true, true);
    victim.view.root.updateWorldMatrix(true, true);

    model.worldToLocal(victim.chest.localToWorld(this.point.copy(BLADE_AT)));
    this.along.lerpVectors(COCKED, STAB, plunge).normalize();
    this.grip.copy(this.point).addScaledVector(this.along, -BLADE - 0.3 * (1 - plunge));
    this.right.solve(this.grip, ELBOW_R, this.along, w);

    model.worldToLocal(victim.head.localToWorld(this.point.copy(MOUTH)));
    model.worldToLocal(this.shoulder.getWorldPosition(this.from));
    const need = Math.min(TAKEDOWN_POSE.stretch, Math.max(1, (this.point.distanceTo(this.from) / this.reach)));
    this.arm.scale.setScalar(1 + (need - 1) * w);
    this.stretched = true;
    this.left.solve(this.point, ELBOW_L, null, w);
  }

  private weight(action: ActionView | null): number {
    if (action?.id !== 'takedown') return 0;
    const { windup, active, recover } = action.durations;
    const t = action.elapsedMs;
    return Math.min(smooth(0, windup * 0.4, t), 1 - smooth(windup + active + TAKEDOWN_POSE.hold, windup + active + recover, t));
  }

  /** Hips down with the feet set apart: one foot in, one knee back. */
  private kneel(w: number): void {
    this.hips.position.y -= TAKEDOWN_POSE.drop * w;
    this.legs.readHips();
    for (let side = 0; side < 2; side++) {
      const foot = STANCE[side]!;
      this.from.set(foot.x, this.legs.ankleHeight + foot.lift, foot.z);
      this.legs.solve(side, this.from, 0, foot.pitch, w);
    }
  }
}
