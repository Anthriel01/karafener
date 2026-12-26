/** Ember arrow: hold to draw, let go to loose, X to put it back. */
import { facingTo } from '../../core/angle';
import { clone, lerp } from '../../core/math';
import type { PlayerCommand } from '../contracts/input';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { abilitiesKey, handsFree, openAction, release } from './shared';

function loose(world: SimWorld, cmd: PlayerCommand, power: number): void {
  const player = world.player;
  const { stats } = player;
  const { arrow, combat } = world.balance;
  player.embers -= stats.arrowEmberCost;
  world.emit('request:projectile', {
    defId: arrow.projectileId,
    ownerId: PLAYER_ID,
    attackId: arrow.projectileId,
    damage: lerp(stats.arrowMinDamage, stats.arrowMaxDamage, power),
    hitstopMs: combat.daggers[0].hitstopMs,
    from: clone(player.pos),
    facing: facingTo(player.pos, cmd.aim),
    power,
  });
}

export function updateDraw(world: SimWorld, cmd: PlayerCommand, dtMs: number): void {
  const player = world.player;
  const held = world.state.get(abilitiesKey).draw;
  if (!cmd.shoot) held.blocked = false;
  // A blade, a blow or a shadow step takes the body: the arrow goes back.
  if (held.action && player.action !== held.action) {
    held.action = null;
    held.blocked = cmd.shoot;
    player.drawFraction = 0;
  }

  if (!held.action) {
    if (!cmd.shoot || held.blocked || world.modifiers.noArrows || !handsFree(world)) return;
    if (player.embers < player.stats.arrowEmberCost) return;
    held.action = openAction('draw', player.stats.arrowDrawMs);
    player.action = held.action;
  } else if (player.hitstopMs <= 0) {
    held.action.elapsedMs += dtMs;
  }

  const elapsed = held.action.elapsedMs;
  player.drawFraction = Math.min(1, (elapsed + 1e-6) / player.stats.arrowDrawMs);
  if (cmd.cancel) {
    held.blocked = true;
  } else if (cmd.shoot) {
    player.motion.speedScale = world.balance.arrow.drawMoveScale;
    return;
  } else if (elapsed >= world.balance.arrow.minDrawMs - 1e-6) {
    loose(world, cmd, player.drawFraction);
  }
  player.drawFraction = 0;
  release(world, held);
}
