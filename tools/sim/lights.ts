/** Which light to swallow. Lamps, arrow pools, thrown lanterns, death shadows: all visible. */
import { distance, type Vec2 } from '../../src/core/math';
import type { ActorView, WorldView } from '../../src/sim/contracts/view';
import { dirTo, type Geo } from './geo';

export interface Source {
  pos: Vec2;
  radius: number;
  /** Lies in absorb range with a clear line from where the player stands. */
  reach: boolean;
}

/** Sight stops just short of the light, as the absorb ability tests it. */
function inReach(view: WorldView, geo: Geo, pos: Readonly<Vec2>, range: number): boolean {
  const me = view.player.pos;
  const d = distance(me, pos);
  if (d > range - 0.15) return false;
  const back = d > 0.25 ? dirTo(pos, me) : { x: 0, z: 0 };
  return geo.sees(me, { x: pos.x + back.x * 0.25, z: pos.z + back.z * 0.25 });
}

export function sources(view: WorldView, geo: Geo, range: number): Source[] {
  const out: Source[] = [];
  const add = (pos: Readonly<Vec2>, radius: number) =>
    out.push({ pos: { ...pos }, radius, reach: inReach(view, geo, pos, range) });
  for (const lamp of view.lamps) if (lamp.lit) add(lamp.pos, lamp.radius);
  for (const pool of view.lightPools) {
    if (pool.source === 'arrow' || pool.source === 'handlamp') add(pool.pos, pool.radius);
  }
  return out;
}

/** True when this light is (part of) what keeps the boss lit. */
export const covers = (geo: Geo, source: Source, boss: ActorView): boolean =>
  distance(source.pos, boss.pos) <= source.radius * 0.88 && geo.sees(source.pos, boss.pos);

export const nearest = <T extends { pos: Readonly<Vec2> }>(list: T[], to: Readonly<Vec2>): T | null =>
  list.reduce<T | null>((best, s) => (!best || distance(s.pos, to) < distance(best.pos, to) ? s : best), null);
