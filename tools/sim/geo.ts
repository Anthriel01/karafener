/** Geometry the bots may use: the level is on screen, so walls and sight lines are public knowledge. */
import { closestPointOnRect } from '../../src/core/geometry';
import { clone, distance, type Vec2 } from '../../src/core/math';
import type { LevelDef } from '../../src/sim/contracts/level';
import { createNavService } from '../../src/sim/nav';
import { hasLineOfSight } from '../../src/sim/world/collision';

export const PLAYER_RADIUS = 0.35;

export const dirTo = (from: Readonly<Vec2>, to: Readonly<Vec2>): Vec2 => {
  const d = distance(from, to);
  return d < 1e-6 ? { x: 0, z: 0 } : { x: (to.x - from.x) / d, z: (to.z - from.z) / d };
};
export const rotate = (v: Vec2, rad: number): Vec2 => ({
  x: v.x * Math.cos(rad) + v.z * Math.sin(rad),
  z: -v.x * Math.sin(rad) + v.z * Math.cos(rad),
});
export const along = (from: Readonly<Vec2>, dir: Vec2, metres: number): Vec2 => ({
  x: from.x + dir.x * metres,
  z: from.z + dir.z * metres,
});

export interface Geo {
  readonly level: LevelDef;
  sees(a: Readonly<Vec2>, b: Readonly<Vec2>): boolean;
  /** Unit direction that walks towards `goal` around blockers. */
  steer(from: Readonly<Vec2>, goal: Readonly<Vec2>): Vec2;
  /** Direction closest to `preferred` that is not stopped by a wall within `metres`. */
  open(from: Readonly<Vec2>, preferred: Vec2, metres: number): Vec2;
}

export function createGeo(level: LevelDef): Geo {
  const nav = createNavService(level);
  const free = (p: Vec2): boolean =>
    p.x >= PLAYER_RADIUS &&
    p.z >= PLAYER_RADIUS &&
    p.x <= level.size.w - PLAYER_RADIUS &&
    p.z <= level.size.d - PLAYER_RADIUS &&
    level.blockers.every((b) => distance(closestPointOnRect(b.rect, p), p) >= PLAYER_RADIUS - 0.02);
  /** Share of a straight step that is walkable. */
  const clear = (from: Readonly<Vec2>, dir: Vec2, metres: number): number => {
    for (let i = 1; i <= 4; i++) if (!free(along(from, dir, (metres * i) / 4))) return (i - 1) / 4;
    return 1;
  };
  // Path searches are the expensive part; a route stays good for a few ticks.
  let cache = { x: NaN, z: NaN, age: 0, next: { x: 0, z: 0 } };
  return {
    level,
    sees: (a, b) => hasLineOfSight(level, a, b),
    steer(from, goal) {
      const moved = Math.abs(cache.x - goal.x) + Math.abs(cache.z - goal.z) > 0.6;
      if (moved || ++cache.age >= 8 || Number.isNaN(cache.x) || distance(from, cache.next) < 0.3) {
        const path = nav.findPath(from, goal, PLAYER_RADIUS);
        let next = path?.[0] ?? clone(goal);
        if (path && path.length > 1 && distance(from, next) < 0.3) next = path[1] as Vec2;
        cache = { x: goal.x, z: goal.z, age: 0, next };
      }
      return dirTo(from, cache.next);
    },
    open(from, preferred, metres) {
      let best = preferred;
      let bestScore = -Infinity;
      for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
        const dir = rotate(preferred, turn);
        // Prefer the wanted direction; turn away only when the wall eats the step.
        const score = clear(from, dir, metres) - Math.abs(turn) * 0.18;
        if (score > bestScore) {
          best = dir;
          bestScore = score;
        }
      }
      return best;
    },
  };
}
