/** One strike, one body: from behind an unaware enemy, or out of the dark on one not yet alerted. */
import { angleDiff, DEG2RAD, dirFromFacing, facingTo, inCone } from '../../core/angle';
import { add, distance, scale } from '../../core/math';
import type { AttackDef } from '../contracts/content';
import type { ActorState, PlayerState } from '../contracts/state';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { moveCircle } from '../world/collision';
import { kill } from './damage';
import { startSwing } from './swing';
import { createAction } from './timeline';

/** Seen from the victim, the attacker is in the back half. */
const isBehind = (victim: ActorState, player: PlayerState): boolean =>
  Math.abs(angleDiff(victim.facing, facingTo(victim.pos, player.pos))) > 90 * DEG2RAD;

export function canTakedown(player: PlayerState, victim: ActorState): boolean {
  if (!victim.alive || victim.dissolved || victim.def.noTakedown || victim.awareness === 'alerted') return false;
  if (victim.def.takedownNeedsDarkBack) return player.band === 0 && isBehind(victim, player);
  if (player.band === 0) return true;
  return (victim.awareness === 'unaware' || victim.awareness === 'uneasy') && isBehind(victim, player);
}

export function findTakedownTarget(world: SimWorld, def: AttackDef, facing: number): ActorState | null {
  if (def.shape.kind !== 'arc') return null;
  const { player } = world;
  let best: ActorState | null = null;
  let bestDistance = Infinity;
  for (const actor of world.actors) {
    const d = distance(player.pos, actor.pos);
    if (d >= bestDistance || d > def.shape.range + actor.radius || !canTakedown(player, actor)) continue;
    if (!inCone(player.pos, facing, def.shape.angleDeg, actor.pos) || !world.canReach(player.pos, actor.pos)) continue;
    best = actor;
    bestDistance = d;
  }
  return best;
}

export function performTakedown(world: SimWorld, def: AttackDef, victim: ActorState): void {
  const { player, balance } = world;
  const facing = facingTo(player.pos, victim.pos);
  startSwing(world, player, def, facing).hit.add(victim.id);
  player.facing = facing;

  // Seat the victim in front of the blade, back turned.
  const seat = add(player.pos, scale(dirFromFacing(facing), balance.combat.takedownAlignM));
  const delta = { x: seat.x - victim.pos.x, z: seat.z - victim.pos.z };
  victim.pos = moveCircle(world.level, victim.pos, delta, victim.radius, world.solidScreens());
  victim.prevPos = { ...victim.pos };
  victim.facing = facing;

  const silent = player.stats.traits.includes('silent-takedown');
  world.emit('takedown', { sourceId: PLAYER_ID, targetId: victim.id, pos: { ...victim.pos } });
  kill(world, victim);
  victim.bodyHidden = silent;
  victim.action = createAction('takedown-victim', { windup: def.windupMs, active: def.activeMs, recover: def.recoverMs });
  if (!silent) world.makeNoise(victim.pos, balance.combat.noise.takedownM, PLAYER_ID, 'combat');

  const tended = world.lamps.some((lamp) => lamp.keeperId === victim.id && !lamp.lit);
  if (tended && player.stats.traits.includes('last-breath')) {
    player.embers = Math.min(player.emberCap, player.embers + 1);
  }
}
