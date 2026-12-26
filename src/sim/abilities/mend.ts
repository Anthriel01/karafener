/** Cauterise: hold to burn an ember into the wound. The flame shows you while it burns. */
import type { PlayerCommand } from '../contracts/input';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { abilitiesKey, handsFree, openAction, release } from './shared';

function canMend(world: SimWorld): boolean {
  const player = world.player;
  return (
    handsFree(world) && player.mendCharges > 0 && player.embers >= player.stats.mendEmberCost && player.hp < player.maxHp
  );
}

export function updateMend(world: SimWorld, cmd: PlayerCommand, dtMs: number): void {
  const player = world.player;
  const held = world.state.get(abilitiesKey).mend;
  if (!cmd.mend) held.blocked = false;
  if (held.action && player.action !== held.action) {
    held.action = null;
    held.blocked = cmd.mend;
  }

  if (!held.action) {
    if (!cmd.mend || held.blocked || !canMend(world)) return;
    held.action = openAction('mend', player.stats.mendHoldMs);
    player.action = held.action;
    world.emit('mend:started', { actorId: PLAYER_ID, durationMs: player.stats.mendHoldMs });
  } else if (!cmd.mend || cmd.cancel) {
    held.blocked = cmd.mend;
    release(world, held);
    return;
  } else if (player.hitstopMs <= 0) {
    held.action.elapsedMs += dtMs;
  }

  player.motion.speedScale = world.balance.mend.moveScale;
  if (!player.stats.traits.includes('quiet-mend')) player.bandFloor = 2;
  if (held.action.elapsedMs < player.stats.mendHoldMs - 1e-6) return;

  const healed = Math.min(player.stats.mendHeal, player.maxHp - player.hp);
  player.hp += healed;
  player.embers -= player.stats.mendEmberCost;
  player.mendCharges -= 1;
  world.emit('mend:done', { actorId: PLAYER_ID, healed });
  held.blocked = true;
  release(world, held);
}
