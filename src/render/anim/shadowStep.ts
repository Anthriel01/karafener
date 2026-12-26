/**
 * The dash as a low glide: hips dropped, one foot thrown ahead along the travel direction and the
 * other trailing on its toes. The pack's dodge clip stays upright, which reads as a hop, not a shadow.
 */
import { Vector3, type Object3D } from 'three';
import { LegRig } from './legIk';

const DROP = 0.15;
const LEAD = { ahead: 0.29, height: 0.015, pitch: -0.25 };
const TRAIL = { ahead: -0.31, height: 0.075, pitch: 0.95 };
const WIDTH = 0.15;

export class ShadowStep {
  private readonly rig: LegRig;
  private readonly target = new Vector3();

  /** `model` must be in its rest pose. */
  constructor(model: Object3D) {
    this.rig = new LegRig(model);
  }

  /** `yaw` is the travel direction relative to the facing; `amount` 0..1. */
  apply(hips: Object3D, yaw: number, amount: number): void {
    if (amount <= 0.01) return;
    const rig = this.rig;
    hips.position.y -= DROP * amount;
    rig.readHips();
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    for (let side = 0; side < 2; side++) {
      // The left foot leads: the dagger hand stays back, coiled.
      const pose = side === 0 ? LEAD : TRAIL;
      const x = (side === 0 ? 1 : -1) * WIDTH;
      this.target.set(x * cos + pose.ahead * sin, rig.ankleHeight + pose.height, -x * sin + pose.ahead * cos);
      rig.solve(side, this.target, yaw, pose.pitch, amount);
    }
  }
}
