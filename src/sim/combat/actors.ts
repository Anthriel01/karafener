/** Enemy and boss attacks: consumes `intent.attack` and runs the same timelines as the player. */
import { facingTo } from '../../core/angle';
import { clamp, clone, distance } from '../../core/math';
import type { AttackDef } from '../contracts/content';
import type { ActorState } from '../contracts/state';
import { PLAYER_ID, TICK_MS } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { applyDamage } from './damage';
import { shapeTouches } from './shapes';
import { combatKey, type CombatState, type Swing } from './state';
import { restrain, startSwing } from './swing';
import { advance, totalMs } from './timeline';

export function updateActor(world: SimWorld, actor: ActorState, dtMs: number): void {
  const state = actor.state.get(combatKey);
  const request = actor.intent.attack;
  actor.intent.attack = null;
  // A shade that came apart takes its swing with it.
  if (actor.dissolved && actor.alive) {
    state.swing = null;
    state.reaction = null;
    actor.action = null;
    return;
  }
  if (!actor.alive) {
    // Only the takedown victim's pose is left to run out.
    if (actor.action && advance(actor.action, dtMs)) actor.action = null;
    return;
  }
  state.clockMs += dtMs;
  state.armorGapMs = Math.max(0, state.armorGapMs - dtMs);
  if (actor.awareness !== 'alerted' && actor.awareness !== 'startled') state.blocksUsed = 0;

  if (actor.hitstopMs <= 0) {
    drive(world, actor, state, dtMs);
    if (request && !state.swing && !state.reaction) begin(world, actor, state, request);
  }
  const swing = state.swing;
  if (swing) {
    if (actor.hitstopMs <= 0) {
      track(world, actor, swing);
      if (swing.action.phase === 'active') strike(world, actor, swing);
    }
    restrain(actor, swing);
  } else if (state.reaction) {
    actor.motion.speedScale = 0;
    actor.motion.faceOverride = actor.facing;
  }
}

function drive(world: SimWorld, actor: ActorState, state: CombatState, dtMs: number): void {
  if (state.swing && actor.action !== state.swing.action) state.swing = null;
  if (state.reaction && actor.action !== state.reaction) state.reaction = null;
  if (state.swing && advance(state.swing.action, dtMs)) {
    const { followUp } = state.swing.def;
    state.swing = null;
    actor.action = null;
    if (followUp) begin(world, actor, state, followUp, true);
  }
  if (state.reaction && advance(state.reaction, dtMs)) {
    state.reaction = null;
    actor.action = null;
  }
}

/** Where the actor believes the player is. */
const targetOf = (world: SimWorld, actor: ActorState) => actor.lastKnown ?? world.player.pos;
const aimFacing = (world: SimWorld, actor: ActorState) => actor.intent.face ?? facingTo(actor.pos, targetOf(world, actor));

function begin(world: SimWorld, actor: ActorState, state: CombatState, id: string, chained = false): void {
  if (!world.content.attacks.has(id)) return;
  // One tick of slack: the requester rounds the same cooldown to whole ticks.
  if (!chained && state.clockMs < (state.readyAtMs.get(id) ?? 0) - TICK_MS) return;
  const def = world.content.attacks.get(id);
  const durations = { windup: def.windupMs, active: def.activeMs, recover: def.recoverMs };
  state.readyAtMs.set(id, state.clockMs + totalMs(durations) + def.cooldownMs);
  const swing = startSwing(world, actor, def, aimFacing(world, actor));
  if (!def.handledBy) actor.facing = swing.facing;
}

/** Aimed attacks follow their target until the aim locks. */
function track(world: SimWorld, actor: ActorState, swing: Swing): void {
  const { def, action } = swing;
  if (def.aimLockMs === undefined || action.elapsedMs >= def.windupMs - def.aimLockMs) return;
  swing.facing = aimFacing(world, actor);
}

function launch(world: SimWorld, actor: ActorState, def: AttackDef, facing: number, projectile: string): void {
  const splash = world.content.projectiles.get(projectile).splashRadius !== undefined;
  const range = splash
    ? clamp(distance(actor.pos, targetOf(world, actor)), def.minRange ?? 0, def.maxRange)
    : undefined;
  world.emit('request:projectile', {
    defId: projectile,
    ownerId: actor.id,
    attackId: def.id,
    damage: def.damage,
    hitstopMs: def.hitstopMs,
    from: clone(actor.pos),
    facing,
    power: 1,
    ...(range === undefined ? {} : { range }),
  });
}

function strike(world: SimWorld, actor: ActorState, swing: Swing): void {
  const { def } = swing;
  if (def.handledBy) return;
  if (def.shape.kind === 'projectile') {
    if (!swing.released) launch(world, actor, def, swing.facing, def.shape.projectile);
    swing.released = true;
    return;
  }
  const player = world.player;
  if (!player.alive || swing.hit.has(PLAYER_ID)) return;
  if (!shapeTouches(def.shape, actor.pos, swing.facing, player.pos, player.radius)) return;
  if (!world.canReach(actor.pos, player.pos)) return;
  // Marked even when dodged: stepping through a swing must not connect again afterwards.
  swing.hit.add(PLAYER_ID);
  const { damage, hitstopMs, id: attackId } = def;
  applyDamage(world, { sourceId: actor.id, targetId: PLAYER_ID, attackId, damage, hitstopMs, kind: 'melee' });
}
