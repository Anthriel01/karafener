/** The watchman's staff: its butt is on the stone at the beat, and stays up when the beat is broken. */
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { STAFF_GRIP, type StaffStance } from '../src/render/anim/staffHold';
import { createPuppet, loadSkeleton, stepPuppet, type Skeleton } from './helpers/animRig';

const FRAME = 1000 / 60;
const PERIOD = 1600;

let skeleton: Skeleton;
beforeAll(async () => {
  skeleton = await loadSkeleton();
});

/** Butt height over the floor (m) after each frame; `out` gets its distance from the body's axis. */
function play(ms: number, stance: (t: number) => StaffStance, out: number[] = []): number[] {
  const puppet = createPuppet(skeleton, 'guard');
  const staff = puppet.view.staff!;
  staff.setPeriod(PERIOD, 0);
  const slot = puppet.view.model.getObjectByName('handslotr')!;
  const point = new Vector3();
  const body = { x: 0, z: 0 };
  const heights: number[] = [];
  for (let frame = 1; frame * FRAME <= ms; frame++) {
    const t = frame * FRAME;
    if (Math.floor(t / PERIOD) !== Math.floor((t - FRAME) / PERIOD) && stance(t) === 'beat') staff.strike();
    staff.update(stance(t), 0, 0, FRAME);
    stepPuppet(puppet, body, { speed: 0 });
    puppet.view.root.updateWorldMatrix(true, true);
    slot.localToWorld(point.set(0, -STAFF_GRIP, 0));
    heights.push(point.y);
    out.push(Math.hypot(point.x, point.z));
  }
  return heights;
}

const at = (heights: number[], ms: number): number => heights[Math.floor(ms / FRAME) - 1]!;

describe('watchman staff', () => {
  it('is raised before the beat and meets the floor on it', () => {
    const heights = play(PERIOD * 2 + 100, () => 'beat');
    expect(at(heights, PERIOD * 2 - 200)).toBeGreaterThan(0.2);
    expect(Math.abs(at(heights, PERIOD * 2 + 17))).toBeLessThan(0.03);
    expect(Math.abs(at(heights, PERIOD * 2 - 800))).toBeLessThan(0.03);
  });

  it('freezes in the air the moment he suspects something', () => {
    const out: number[] = [];
    const heights = play(3000, (t) => (t < 1000 ? 'beat' : 'still'), out);
    // Half a metre up and clear of the body, soon after he stops.
    expect(at(heights, 1300)).toBeGreaterThan(0.5);
    expect(at(out, 2000)).toBeGreaterThan(0.6);
    expect(Math.abs(at(heights, 2900) - at(heights, 2000))).toBeLessThan(0.005);
  });
});
