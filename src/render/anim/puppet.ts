/**
 * A shadow-play figure is moved by hand: trunk and arms jump from pose to pose instead of flowing.
 * The legs stay on the footwork, or the feet would skate.
 */
import { Quaternion, type Object3D } from 'three';

const JOINTS = ['spine', 'chest', 'head', 'upperarml', 'lowerarml', 'upperarmr', 'lowerarmr'];

export class PuppetStep {
  private readonly joints: Object3D[];
  private readonly held: Quaternion[];
  private since = Infinity;

  constructor(
    model: Object3D,
    private readonly stepMs: number,
  ) {
    this.joints = JOINTS.map((name) => model.getObjectByName(name)!);
    this.held = this.joints.map(() => new Quaternion());
  }

  /** Call last, once the pose is written. */
  apply(dtMs: number): void {
    this.since += dtMs;
    const take = this.since >= this.stepMs;
    if (take) this.since = 0;
    for (let i = 0; i < this.joints.length; i++) {
      if (take) this.held[i]!.copy(this.joints[i]!.quaternion);
      else this.joints[i]!.quaternion.copy(this.held[i]!);
    }
  }
}
