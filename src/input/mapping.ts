/** Screen-relative keys → world axes, for a camera rotated `yawDeg` around the vertical axis. */
import { DEG2RAD } from '../core/angle';
import { normalize, type Vec2 } from '../core/math';

/** `right` and `up` are -1, 0 or 1 on screen. Result has length 1 (or 0). */
export function screenToWorldMove(right: number, up: number, yawDeg: number): Vec2 {
  const yaw = yawDeg * DEG2RAD;
  // Screen right on the ground is (cos, -sin); screen up is (-sin, -cos).
  return normalize({
    x: right * Math.cos(yaw) - up * Math.sin(yaw),
    z: -right * Math.sin(yaw) - up * Math.cos(yaw),
  });
}
