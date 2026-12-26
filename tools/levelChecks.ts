/** Static level checks. Used by `npm run validate:levels` and the content tests. */
import { circleIntersectsRect, rectContains } from '../src/core/geometry';
import type { Vec2 } from '../src/core/math';
import type { ContentIndex } from '../src/sim/contracts/content';
import type { LevelDef } from '../src/sim/contracts/level';

const GRID_M = 0.25;

/** Returns human-readable problems; an empty list means the level is valid. */
export function checkLevel(level: LevelDef, content: ContentIndex): string[] {
  const problems: string[] = [];
  const radius = content.balance.player.radius;
  const fail = (message: string) => problems.push(`${level.id}: ${message}`);

  const blocked = (p: Vec2, r: number): boolean =>
    p.x < r || p.z < r || p.x > level.size.w - r || p.z > level.size.d - r ||
    level.blockers.some((b) => circleIntersectsRect(p, r, b.rect));

  const unique = (kind: string, ids: string[]) => {
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) fail(`duplicate ${kind} id "${id}"`);
  };
  unique('spawn', level.spawns.map((s) => s.id));
  unique('lamp', level.lamps.map((l) => l.id));
  unique('checkpoint', level.checkpoints.map((c) => c.id));

  if (blocked(level.playerStart.pos, radius)) fail('playerStart is blocked or out of bounds');
  for (const c of level.checkpoints) if (blocked(c.pos, radius)) fail(`checkpoint "${c.id}" is blocked`);

  for (const spawn of level.spawns) {
    if (!content.enemies.has(spawn.def) && !content.bosses.has(spawn.def)) {
      fail(`spawn "${spawn.id}" uses unknown def "${spawn.def}"`);
      continue;
    }
    const r = content.actorDef(spawn.def).radius;
    if (blocked(spawn.pos, r)) fail(`spawn "${spawn.id}" is blocked`);
    for (const point of spawn.patrol ?? []) {
      if (blocked(point.pos, r)) fail(`patrol point of "${spawn.id}" at ${point.pos.x},${point.pos.z} is blocked`);
    }
  }
  for (const lamp of level.lamps) {
    if (!content.lamps.has(lamp.type)) fail(`lamp "${lamp.id}" uses unknown type "${lamp.type}"`);
    if (lamp.keeper && !level.spawns.some((s) => s.id === lamp.keeper)) {
      fail(`lamp "${lamp.id}" has unknown keeper "${lamp.keeper}"`);
    }
  }
  for (const exit of level.exits) {
    if (exit.to !== 'end' && !content.levels.has(exit.to)) fail(`exit leads to unknown level "${exit.to}"`);
    if (!reachable(level, level.playerStart.pos, (p) => rectContains(exit.rect, p), (p) => blocked(p, radius))) {
      fail(`exit to "${exit.to}" is not reachable from playerStart`);
    }
  }
  return problems;
}

/** Breadth-first flood over a grid: no embers and no kills are needed to walk it. */
function reachable(level: LevelDef, start: Vec2, goal: (p: Vec2) => boolean, blocked: (p: Vec2) => boolean): boolean {
  const cols = Math.floor(level.size.w / GRID_M);
  const rows = Math.floor(level.size.d / GRID_M);
  const at = (x: number, z: number): Vec2 => ({ x: (x + 0.5) * GRID_M, z: (z + 0.5) * GRID_M });
  const sx = Math.floor(start.x / GRID_M);
  const sz = Math.floor(start.z / GRID_M);
  const queue: [number, number][] = [[sx, sz]];
  const seen = new Set<number>([sz * cols + sx]);
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i] as [number, number];
    if (goal(at(x, z))) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      const key = nz * cols + nx;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows || seen.has(key) || blocked(at(nx, nz))) continue;
      seen.add(key);
      queue.push([nx, nz]);
    }
  }
  return false;
}
