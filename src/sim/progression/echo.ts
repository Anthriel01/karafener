/** Death shadows: left in the last safe dark before the end, cleared by victory. */
import { clone, distance } from '../../core/math';
import { TICK_MS } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { recordOf } from './record';

export function trackSafeDark(world: SimWorld): void {
  const { player, balance } = world;
  if (!player.alive || player.band !== 0) return;
  const { safeEnemyM } = balance.progression.echo;
  if (world.actors.some((a) => a.alive && !a.dissolved && distance(a.pos, player.pos) < safeEnemyM)) return;
  recordOf(world).lastSafeDark = { pos: clone(player.pos), tick: world.tick };
}

export function leaveEcho(world: SimWorld): void {
  const record = recordOf(world);
  const rules = world.balance.progression.echo;
  record.deaths += 1;
  const safe = record.lastSafeDark;
  const recent = safe !== null && (world.tick - safe.tick) * TICK_MS <= rules.windowMs;
  // With no safe dark in the final seconds the shadow stays where they fell.
  const pos = clone(recent ? safe.pos : world.player.pos);
  const mendCharges = world.actors.some((a) => a.isBoss) ? rules.bossMendCharges : 0;
  const echo = {
    id: `echo:${world.level.id}:${record.deaths}`,
    levelId: world.level.id,
    pos,
    embers: rules.embers,
    mendCharges,
  };
  record.echoes.push(echo);
  world.echoes.push({ id: echo.id, pos: clone(pos), embers: echo.embers, mendCharges });

  const here = record.echoes.filter((e) => e.levelId === world.level.id);
  for (const old of here.slice(0, Math.max(0, here.length - rules.maxStacked))) forgetEcho(world, old.id);
}

export function forgetEcho(world: SimWorld, id: string): void {
  const record = recordOf(world);
  record.echoes = record.echoes.filter((e) => e.id !== id);
  const index = world.echoes.findIndex((e) => e.id === id);
  if (index >= 0) world.echoes.splice(index, 1);
}

export function clearEchoes(world: SimWorld): void {
  for (const echo of recordOf(world).echoes.filter((e) => e.levelId === world.level.id)) forgetEcho(world, echo.id);
}
