/** Checkpoints, secrets and exits: the parts of a level that book progress. */
import { rectContains } from '../../core/geometry';
import { clone, distance } from '../../core/math';
import type { PlayerCommand } from '../contracts/input';
import type { SimWorld } from '../contracts/world';
import { claim, claimFoe } from './awards';
import { recordOf } from './record';
import { stampSeals } from './seals';

function rest(world: SimWorld): void {
  const record = recordOf(world);
  const { level, player, balance } = world;
  for (const point of level.checkpoints) {
    if (record.visited.has(point.id)) continue;
    if (distance(point.pos, player.pos) > balance.progression.checkpointRadiusM) continue;
    record.visited.add(point.id);
    record.checkpoint = { levelId: level.id, checkpointId: point.id };
    player.mendCharges = Math.max(player.mendCharges, player.mendChargesMax);
    world.emit('checkpoint:reached', { checkpointId: point.id, pos: clone(point.pos) });
  }
}

function search(world: SimWorld): void {
  const record = recordOf(world);
  const { level, player, balance } = world;
  for (const secret of level.secrets ?? []) {
    const claimId = `secret:${level.id}:${secret.id}`;
    if (record.secrets.has(claimId)) continue;
    if (distance(secret.pos, player.pos) > balance.progression.secretRadiusM) continue;
    record.secrets.add(claimId);
    world.emit('secret:found', { secretId: secret.id, pos: clone(secret.pos) });
    claim(world, claimId, balance.progression.rewards.secret);
  }
}

function leave(world: SimWorld, index = world.level.exits.findIndex((e) => rectContains(e.rect, world.player.pos))): void {
  const record = recordOf(world);
  const { level, content, balance } = world;
  const exit = level.exits[index];
  if (!exit) return;
  if (exit.requires === 'boss' && world.actors.some((a) => a.isBoss && a.alive)) return;
  record.exited = true;

  // Slipping past pays exactly what a takedown would have.
  for (const actor of world.actors) {
    if (actor.alive && !actor.isBoss) claimFoe(world, actor);
  }
  const { roomXp, rewards } = balance.progression;
  claim(world, `room:${level.id}`, roomXp[level.id] ?? rewards.room);

  // "completed" is the app's word, written once the ending has been seen.
  if (exit.to !== 'end') {
    const first = content.levels.has(exit.to) ? content.levels.get(exit.to).checkpoints[0] : undefined;
    record.checkpoint = { levelId: exit.to, checkpointId: first?.id ?? '' };
  }
  stampSeals(world);
  world.emit('room:exit', { exitIndex: index, to: exit.to });
}

/** The room is left from where the hero stands: the story ends without a walk to the door. */
export function leaveNow(world: SimWorld): void {
  if (world.player.alive && !recordOf(world).exited) leave(world, 0);
}

export function visitPlaces(world: SimWorld, cmd: PlayerCommand): void {
  if (!world.player.alive || recordOf(world).exited) return;
  rest(world);
  if (cmd.interact) search(world);
  leave(world);
}
