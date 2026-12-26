/** Owner: engineer A. Grid A* with radius inflation and string-pulled paths; grids cached per radius. */
import { clone, type Vec2 } from '../../core/math';
import type { LevelDef } from '../contracts/level';
import type { NavService } from '../contracts/services';
import { searchGrid } from './astar';
import { NavGrid } from './grid';

export function createNavService(level: LevelDef, cellSize = 0.4): NavService {
  const grids = new Map<number, NavGrid>();
  const torn = new Set<string>();
  const gridFor = (radius: number) => {
    let grid = grids.get(radius);
    const whole = (level.screens ?? []).filter((s) => !torn.has(s.id)).map((s) => s.rect);
    if (!grid) grids.set(radius, (grid = new NavGrid(level, cellSize, radius, whole)));
    return grid;
  };

  return {
    openScreen(screenId) {
      torn.add(screenId);
      grids.clear();
    },
    findPath(from, to, radius) {
      const grid = gridFor(radius);
      const goalFree = grid.pointFree(to);
      if (goalFree && grid.segmentFree(from, to)) return [clone(to)];
      const start = grid.nearestFree(from);
      const goal = grid.nearestFree(to);
      if (start < 0 || goal < 0 || grid.component[start] !== grid.component[goal]) return null;
      const cells = searchGrid(grid, start, goal);
      if (!cells) return null;

      const points = cells.map((c) => grid.centre(c));
      if (goalFree) points.push(clone(to));
      const out: Vec2[] = [];
      let anchor: Vec2 = from;
      for (let i = 0; i < points.length - 1; i++) {
        const next = points[i + 1] as Vec2;
        if (grid.segmentFree(anchor, next)) continue;
        anchor = points[i] as Vec2;
        out.push(anchor);
      }
      out.push(points[points.length - 1] as Vec2);
      return out;
    },
  };
}
