/** Angles are radians. A facing of 0 points to +z and grows towards +x: `atan2(dx, dz)`. */
import type { Vec2 } from './math';

export const DEG2RAD = Math.PI / 180;
export const TAU = Math.PI * 2;

/** Wraps to (-PI, PI]. */
export function wrapAngle(a: number): number {
  const r = a % TAU;
  if (r > Math.PI) return r - TAU;
  if (r <= -Math.PI) return r + TAU;
  return r;
}

/** Signed shortest rotation from `from` to `to`. */
export const angleDiff = (from: number, to: number): number => wrapAngle(to - from);

/** Facing that looks from point `from` towards point `to`. */
export const facingTo = (from: Readonly<Vec2>, to: Readonly<Vec2>): number => Math.atan2(to.x - from.x, to.z - from.z);

export const dirFromFacing = (facing: number): Vec2 => ({ x: Math.sin(facing), z: Math.cos(facing) });

/** Rotates `current` towards `target` by at most `maxStep` radians. */
export function approachAngle(current: number, target: number, maxStep: number): number {
  const d = angleDiff(current, target);
  return Math.abs(d) <= maxStep ? wrapAngle(target) : wrapAngle(current + Math.sign(d) * maxStep);
}

/** True when `point` lies inside the cone of `fovDeg` degrees around `facing`, apex at `origin` (range not checked). */
export function inCone(origin: Readonly<Vec2>, facing: number, fovDeg: number, point: Readonly<Vec2>): boolean {
  return Math.abs(angleDiff(facing, facingTo(origin, point))) <= (fovDeg * DEG2RAD) / 2;
}
