/** Where a sound sits for a camera that looks down at the player. Pure. */
import { DEG2RAD } from '../core/angle';
import type { Vec2 } from '../sim/contracts/types';

/** Full volume inside this distance, silent beyond the far one (m). */
const NEAR = 3;
const FAR = 18;
/** Screen-right offset that pans fully, and the most a sound leaves the centre. */
const PAN_M = 9;
const PAN_MAX = 0.75;

/** A sound that has to carry further than most: silent beyond `farM`, `fall` shapes the way there. */
export interface Reach {
  farM: number;
  fall: number;
}

export function spatialise(
  source: Readonly<Vec2>,
  listener: Readonly<Vec2>,
  cameraYawDeg: number,
  reach?: Readonly<Reach>,
): { gain: number; pan: number } {
  const far = reach?.farM ?? FAR;
  const fall = reach?.fall ?? 1.5;
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const distance = Math.hypot(dx, dz);
  const gain = distance <= NEAR ? 1 : Math.max(0, 1 - (distance - NEAR) / (far - NEAR)) ** fall;
  // Screen right on the ground is (cos yaw, -sin yaw), as in input/mapping.
  const yaw = cameraYawDeg * DEG2RAD;
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return { gain, pan: Math.max(-PAN_MAX, Math.min(PAN_MAX, right / PAN_M)) };
}

/** How loud the relighting fire is: the nearest lamp being worked on decides. */
export function fireLevel(
  lamps: readonly { pos: Readonly<Vec2>; relightProgress: number }[],
  listener: Readonly<Vec2>,
  cameraYawDeg: number,
): number {
  let level = 0;
  for (const lamp of lamps) {
    if (lamp.relightProgress > 0) level = Math.max(level, spatialise(lamp.pos, listener, cameraYawDeg).gain);
  }
  return level;
}
