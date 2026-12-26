import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/sim/contracts/level';
import { hasLineOfSight, moveCircle } from '../src/sim/world/collision';

const level: LevelDef = {
  id: 't',
  name: 't',
  size: { w: 10, d: 10 },
  theme: 't',
  floors: [],
  blockers: [
    { rect: { x: 4, z: 0, w: 0.2, d: 6 }, height: 'high' },
    { rect: { x: 7, z: 7, w: 1, d: 1 }, height: 'low' },
  ],
  props: [],
  lamps: [],
  spawns: [],
  playerStart: { pos: { x: 1, z: 1 }, facing: 0 },
  exits: [],
  checkpoints: [],
};
const R = 0.35;

describe('moveCircle', () => {
  it('stops at a wall and slides along it', () => {
    const p = moveCircle(level, { x: 3, z: 3 }, { x: 2, z: 1 }, R);
    expect(p.x).toBeCloseTo(4 - R);
    expect(p.z).toBeCloseTo(4);
  });
  it('does not tunnel through a thin wall on a large step', () => {
    expect(moveCircle(level, { x: 1, z: 3 }, { x: 8, z: 0 }, R).x).toBeCloseTo(4 - R);
  });
  it('stops at low blockers too', () => {
    expect(moveCircle(level, { x: 6, z: 7.5 }, { x: 2, z: 0 }, R).x).toBeCloseTo(7 - R);
  });
  it('rounds corners instead of sticking', () => {
    const p = moveCircle(level, { x: 3.8, z: 6.6 }, { x: 0.8, z: -0.3 }, R);
    expect(p.x).toBeGreaterThan(3.8);
    expect(Math.hypot(Math.max(4 - p.x, 0, p.x - 4.2), Math.max(p.z - 6, 0))).toBeGreaterThanOrEqual(R - 1e-6);
  });
  it('stays inside the level', () => {
    expect(moveCircle(level, { x: 1, z: 1 }, { x: -5, z: -5 }, R)).toEqual({ x: R, z: R });
  });
});

describe('line of sight', () => {
  it('is cut by high blockers only', () => {
    expect(hasLineOfSight(level, { x: 1, z: 3 }, { x: 8, z: 3 })).toBe(false);
    expect(hasLineOfSight(level, { x: 6, z: 7.5 }, { x: 9, z: 7.5 })).toBe(true);
  });
});
