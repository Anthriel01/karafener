import type { Object3D } from 'three';

// Compare with the last rendered pose, so slow movement accumulates. At 32m / 1024
// a quarter shadow texel is under one screen pixel at 1080p.
const EPSILON = 0.25 * 32 / 1024;

export class ShadowChanges {
  private readonly poses = new WeakMap<Object3D, Float32Array>();
  private readonly visible: number[] = [];
  private previousCount = -1;
  private count = 0;
  private dirty = false;

  private readonly visit = (object: Object3D): void => {
    if (!object.castShadow && !('isBone' in object)) return;
    const e = object.matrixWorld.elements;
    let last = this.poses.get(object);
    if (!last) {
      last = new Float32Array(16);
      this.poses.set(object, last);
      this.dirty = true;
    }
    // A prop may replace another without changing the number of visible casters.
    if (this.visible[this.count] !== object.id) this.dirty = true;
    this.visible[this.count++] = object.id;
    for (let i = 0; i < 15; i++) {
      if (Math.abs(e[i]! - last[i]!) > EPSILON) {
        last.set(e);
        this.dirty = true;
        break;
      }
    }
  };

  /** Called after Three updates the world matrices, before its shadow pass. */
  changed(actors: Object3D): boolean {
    this.dirty = false;
    this.count = 0;
    actors.traverseVisible(this.visit);
    if (this.count !== this.previousCount) this.dirty = true;
    this.previousCount = this.count;
    return this.dirty;
  }
}
