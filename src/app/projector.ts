/**
 * World → screen for text that hangs over actors. The camera is orthographic, so the renderer's
 * screen → ground mapping is affine: three samples invert it, without reaching into the renderer.
 */
import { DEG2RAD } from '../core/angle';
import type { Vec2 } from '../sim/contracts/types';

export interface ScreenPoint {
  x: number;
  y: number;
}

/** `rise` is metres above the plane `toGround` maps to. */
export type Projector = (pos: Readonly<Vec2>, rise: number) => ScreenPoint | null;

export function createProjector(
  toGround: (x: number, y: number) => Vec2,
  width: number,
  height: number,
  cameraPitchDeg: number,
): Projector {
  const origin = toGround(0, 0);
  const right = toGround(width, 0);
  const down = toGround(0, height);
  const ax = right.x - origin.x;
  const az = right.z - origin.z;
  const bx = down.x - origin.x;
  const bz = down.z - origin.z;
  const det = ax * bz - az * bx;
  if (Math.abs(det) < 1e-9) return () => null;
  // Screen-right is horizontal in the world, so it is not foreshortened.
  const pxPerMetre = width / Math.hypot(ax, az);
  const lift = Math.cos(cameraPitchDeg * DEG2RAD) * pxPerMetre;
  return (pos, rise) => {
    const dx = pos.x - origin.x;
    const dz = pos.z - origin.z;
    return {
      x: ((dx * bz - dz * bx) / det) * width,
      y: ((dz * ax - dx * az) / det) * height - rise * lift,
    };
  };
}
