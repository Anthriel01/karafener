/** Turns player commands and actor intents into collided movement. Restrictions come from `motion`. */
import { facingTo } from '../../core/angle';
import { clone, distance, limit, scale, type Vec2 } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import type { PlayerCommand } from '../contracts/input';
import type { System } from '../contracts/system';
import type { ActorState, PlayerState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';
import { floorHeightAt, moveCircle } from '../world/collision';

const strideKey = defineStateKey('movement:stride', () => ({ metres: 0 }));
/** Below this aim distance the facing is kept, to avoid jitter with the cursor on the character. */
const MIN_AIM_DISTANCE = 0.05;

export function createMovementSystem(): System {
  return {
    id: 'movement',
    update(world, cmd, dtMs) {
      movePlayer(world, cmd, dtMs);
      for (const actor of world.actors) moveActor(world, actor, dtMs);
    },
  };
}

function movePlayer(world: SimWorld, cmd: PlayerCommand, dtMs: number): void {
  const player = world.player;
  player.aim = clone(cmd.aim);
  if (!player.alive || player.hitstopMs > 0) {
    player.velocity = { x: 0, z: 0 };
    return;
  }
  player.sneaking = cmd.sneak;
  const speed = player.sneaking ? player.stats.sneakSpeed : player.stats.runSpeed;
  const desired = player.motion.override ?? scale(limit(cmd.move, 1), speed * player.motion.speedScale);
  applyVelocity(world, player, desired, dtMs);

  if (player.motion.faceOverride !== null) player.facing = player.motion.faceOverride;
  else if (distance(player.pos, player.aim) > MIN_AIM_DISTANCE) player.facing = facingTo(player.pos, player.aim);
}

function moveActor(world: SimWorld, actor: ActorState, dtMs: number): void {
  if (!actor.alive || actor.hitstopMs > 0) {
    actor.velocity = { x: 0, z: 0 };
    return;
  }
  const desired = actor.motion.override ?? scale(actor.intent.move, actor.motion.speedScale);
  applyVelocity(world, actor, desired, dtMs);

  const face = actor.motion.faceOverride ?? actor.intent.face;
  if (face !== null) actor.facing = face;
  else if (desired.x !== 0 || desired.z !== 0) actor.facing = Math.atan2(desired.x, desired.z);
}

function applyVelocity(world: SimWorld, body: PlayerState | ActorState, velocity: Vec2, dtMs: number): void {
  const before = body.pos;
  body.pos = moveCircle(world.level, before, scale(velocity, dtMs / 1000), body.radius, world.solidScreens());
  body.velocity = scale({ x: body.pos.x - before.x, z: body.pos.z - before.z }, 1000 / dtMs);
  body.height = floorHeightAt(world.level, body.pos);

  if (body.motion.override !== null) return;
  const stride = body.state.get(strideKey);
  stride.metres += distance(before, body.pos);
  if (stride.metres >= world.balance.player.strideM) {
    stride.metres -= world.balance.player.strideM;
    world.emit('footstep', { actorId: body.id, pos: clone(body.pos), sneaking: body.sneaking });
  }
}
