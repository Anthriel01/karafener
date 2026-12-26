import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../src/core/math';
import { createNavService } from '../src/sim/nav';
import { moveCircle } from '../src/sim/world/collision';
import { level } from './aiFixtures';

const walls = level({
  blockers: [
    { rect: { x: 8, z: 0, w: 0.5, d: 14 }, height: 'high' },
    { rect: { x: 14, z: 6, w: 0.5, d: 14 }, height: 'low' },
  ],
});

/** Walks the path with the real collision code and returns where it ends up. */
function walk(def: typeof walls, from: Vec2, path: Vec2[], radius: number): Vec2 {
  let pos = from;
  for (const point of path) {
    for (let i = 0; i < 2000; i++) {
      const d = Math.hypot(point.x - pos.x, point.z - pos.z);
      if (d < 0.05) break;
      const s = Math.min(0.05, d);
      pos = moveCircle(def, pos, { x: ((point.x - pos.x) / d) * s, z: ((point.z - pos.z) / d) * s }, radius);
    }
  }
  return pos;
}

describe('nav', () => {
  const nav = createNavService(walls);

  it('goes straight when nothing is in the way', () => {
    expect(nav.findPath({ x: 1, z: 1 }, { x: 6, z: 9 }, 0.4)).toEqual([{ x: 6, z: 9 }]);
  });

  it('finds a smoothed path around walls that a body can actually walk', () => {
    const from = { x: 3, z: 3 };
    const to = { x: 20, z: 17 };
    const path = nav.findPath(from, to, 0.4)!;
    expect(path.length).toBeGreaterThan(1);
    expect(path.length).toBeLessThan(10);
    expect(path.at(-1)).toEqual(to);
    const end = walk(walls, from, path, 0.4);
    expect(end.x).toBeCloseTo(to.x, 1);
    expect(end.z).toBeCloseTo(to.z, 1);
  });

  it('inflates by the radius and reports unreachable places', () => {
    const gap = level({
      blockers: [
        { rect: { x: 10, z: 0, w: 1, d: 9.7 }, height: 'high' },
        { rect: { x: 10, z: 10.3, w: 1, d: 9.7 }, height: 'high' },
      ],
    });
    const narrow = createNavService(gap);
    expect(narrow.findPath({ x: 2, z: 10 }, { x: 20, z: 10 }, 0.4)).toBeNull();
    expect(narrow.findPath({ x: 2, z: 10 }, { x: 20, z: 10 }, 0.2)).not.toBeNull();
  });

  it('ends next to a target that lies inside a blocker', () => {
    const path = nav.findPath({ x: 3, z: 3 }, { x: 8.25, z: 5 }, 0.4)!;
    const end = path.at(-1)!;
    expect(Math.abs(end.x - 8.25)).toBeLessThan(1.1);
  });
});
