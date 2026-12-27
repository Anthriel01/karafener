/** Things that hang in a room and give way to a blade. Runs after combat, on the dagger's active frames. */
import { inCone } from '../../core/angle';
import { closestPointOnRect } from '../../core/geometry';
import { distance, lerpVec } from '../../core/math';
import type { AttackShape } from '../contracts/content';
import type { System } from '../contracts/system';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

/** Sight is tested just short of the lamp, so a sconce on a wall face can be reached. */
const SIGHT_SHORT_M = 0.2;

/** The arc of the dagger swing that is striking right now, or null. */
function blade(world: SimWorld): Extract<AttackShape, { kind: 'arc' }> | null {
  const { action, alive } = world.player;
  if (!alive || action?.phase !== 'active' || !world.balance.combat.combo.includes(action.id)) return null;
  const { shape } = world.content.attacks.get(action.id);
  return shape.kind === 'arc' ? shape : null;
}

function cutRopes(world: SimWorld, angleDeg: number): void {
  const { player, balance } = world;
  for (const lamp of world.lamps) {
    if (!lamp.rope || lamp.cut) continue;
    const d = distance(player.pos, lamp.pos);
    if (d > balance.perception.rope.reachM || !inCone(player.pos, player.facing, angleDeg, lamp.pos)) continue;
    const near = d > SIGHT_SHORT_M ? lerpVec(player.pos, lamp.pos, 1 - SIGHT_SHORT_M / d) : player.pos;
    if (world.canReach(player.pos, near)) world.cutLamp(lamp.id, PLAYER_ID);
  }
}

/** The cloth parts once the stroke is through, so that same stroke never reaches a body behind it. */
function tearCloth(world: SimWorld, dtMs: number): void {
  const { player, balance } = world;
  const { action } = player;
  if (!player.alive || action?.phase !== 'recover' || !balance.combat.combo.includes(action.id)) return;
  if (action.elapsedMs - action.durations.windup - action.durations.active > dtMs) return;
  const { shape } = world.content.attacks.get(action.id);
  if (shape.kind !== 'arc') return;
  for (const screen of world.screens) {
    if (screen.torn || screen.kind !== 'perde' || screen.tearable === false) continue;
    const near = closestPointOnRect(screen.rect, player.pos);
    const d = distance(player.pos, near);
    if (d > shape.range || (d > 0 && !inCone(player.pos, player.facing, shape.angleDeg, near))) continue;
    if (!world.lineOfSight(player.pos, near) || !world.tearScreen(screen.id, PLAYER_ID)) continue;
    const quiet = player.stats.curtainNoiseMultiplier;
    if (quiet > 0) world.makeNoise(near, balance.perception.screen.tearNoiseM * quiet, PLAYER_ID, 'combat');
  }
}

export function createScreenSystem(): System {
  return {
    id: 'screens',
    update(world, _cmd, dtMs) {
      const shape = blade(world);
      if (shape) cutRopes(world, shape.angleDeg);
      tearCloth(world, dtMs);
    },
  };
}
