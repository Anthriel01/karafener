/** Static level checks. Used by `npm run validate:levels` and the content tests. */
import { circleIntersectsRect, rectContains } from '../src/core/geometry';
import type { Vec2 } from '../src/core/math';
import type { ContentIndex } from '../src/sim/contracts/content';
import type { LevelDef } from '../src/sim/contracts/level';

import { checkTerrain } from './terrainChecks';
import { isAsset } from '../src/content/environment/manifest';
import { skins } from '../src/content/environment/skins';
import { computeLayer } from '../src/sim/light/lamps';
import { LightField } from '../src/sim/light/LightField';

const GRID_M = 0.25;

/** Returns human-readable problems; an empty list means the level is valid. */
export function checkLevel(level: LevelDef, content: ContentIndex): string[] {
  const problems: string[] = [];
  const radius = content.balance.player.radius;
  const fail = (message: string) => problems.push(`${level.id}: ${message}`);

  if (level.terrain) checkTerrain(level).forEach(fail);
  const blocked = (p: Vec2, r: number): boolean =>
    p.x < r || p.z < r || p.x > level.size.w - r || p.z > level.size.d - r ||
    level.blockers.some((b) => circleIntersectsRect(p, r, b.rect)) ||
    (level.screens ?? []).some((screen) => circleIntersectsRect(p, r, screen.rect));

  const unique = (kind: string, ids: string[]) => {
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) fail(`duplicate ${kind} id "${id}"`);
  };
  for (const [type, values] of Object.entries({
    screen: level.screens, conduit: level.conduits, hammer: level.hammers, bell: level.bells, secret: level.secrets,
  })) unique(type, (values ?? []).map(v => v.id));
  if (level.lamps.filter(lamp => lamp.rope).length * 3 > level.lamps.length) fail('too many cuttable lamps');
  for (const screen of level.screens ?? []) {
    const { x, z, w, d } = screen.rect;
    if (x < 0 || z < 0 || w <= 0 || d <= 0 || x + w > level.size.w || z + d > level.size.d) {
      fail('invalid screen ' + screen.id);
    }
  }
  for (const link of level.conduits ?? []) {
    if (blocked(link.a, radius) || blocked(link.b, radius)) fail('blocked conduit ' + link.id);
  }
  for (const hammer of level.hammers ?? []) {
    if (hammer.periodMs <= hammer.windowMs || hammer.windowMs <= 0 || hammer.radius <= 0) fail('invalid hammer ' + hammer.id);
  }
  for (const bell of level.bells ?? []) {
    if (blocked(bell.pos, radius)) fail('blocked bell ' + bell.id);
  }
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
  for (const { asset } of [...level.floors, ...level.props]) {
    if (!isAsset(asset)) fail(`unknown asset "${asset}"`);
  }
  for (const { skin } of level.blockers) {
    if (skin !== undefined && !Object.hasOwn(skins, skin)) fail(`unknown skin "${skin}"`);
  }
  const grid = new LightField(level.size, content.balance.light);
  for (const lamp of level.lamps) {
    if (content.lamps.has(lamp.type)) {
      const def = content.lamps.get(lamp.type);
      const layer = computeLayer(level, grid, lamp.pos, def.radius, def.intensity, content.balance.light.falloffCore);
      for (const [i, cell] of layer.cells.entries()) {
        grid.intensity[cell] = grid.intensity[cell]! + layer.values[i]!;
      }
    }
    const keeper = level.spawns.find(s => s.id === lamp.keeper);
    if (keeper && (content.enemies.has(keeper.def) || content.bosses.has(keeper.def))) {
      const r = content.actorDef(keeper.def).radius;
      const near = (p: Vec2) => Math.hypot(p.x - lamp.pos.x, p.z - lamp.pos.z) <= GRID_M;
      if (!reachable(level, keeper.pos, near, p => blocked(p, r))) {
        fail(`lamp "${lamp.id}" is unreachable by keeper "${keeper.id}"`);
      }
    }
    if (!content.lamps.has(lamp.type)) fail(`lamp "${lamp.id}" uses unknown type "${lamp.type}"`);
    if (lamp.keeper && !level.spawns.some((s) => s.id === lamp.keeper)) {
      fail(`lamp "${lamp.id}" has unknown keeper "${lamp.keeper}"`);
    }
  }
  if (grid.bandAt(level.playerStart.pos) !== 0) fail('playerStart is in light');
  for (const secret of level.secrets ?? []) {
    if (blocked(secret.pos, radius) || !reachable(level, level.playerStart.pos,
      p => Math.hypot(p.x - secret.pos.x, p.z - secret.pos.z) <= GRID_M, p => blocked(p, radius))) {
      fail(`secret "${secret.id}" is unreachable`);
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
