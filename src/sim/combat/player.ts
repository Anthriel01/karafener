/** The dagger: input buffer, three-hit chain, takedown, and what each swing touches. */
import { angleDiff, DEG2RAD, facingTo } from '../../core/angle';
import { distance } from '../../core/math';
import type { PlayerCommand } from '../contracts/input';
import type { ActorState, PlayerState } from '../contracts/state';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { applyDamage } from './damage';
import { react } from './reactions';
import { shapeTouches } from './shapes';
import { combatKey, type CombatState, type Swing } from './state';
import { restrain, startSwing } from './swing';
import { findTakedownTarget, performTakedown } from './takedown';
import { advance } from './timeline';

/** Actions a dagger press simply drops. */
const INTERRUPTIBLE = new Set(['draw', 'absorb', 'mend']);

export function updatePlayer(world: SimWorld, cmd: PlayerCommand, dtMs: number): void {
  const player = world.player;
  const state = player.state.get(combatKey);
  if (cmd.attack) state.bufferMs = world.balance.combat.inputBufferMs;
  if (!player.alive) return;
  if (player.hitstopMs > 0) {
    if (state.swing) restrain(player, state.swing);
    return;
  }
  state.darkBiteCooldownMs = Math.max(0, state.darkBiteCooldownMs - dtMs);
  state.chainMs = Math.max(0, state.chainMs - dtMs);
  drive(world, player, state, dtMs);
  if (state.bufferMs > 0 && tryAttack(world, cmd, state)) state.bufferMs = 0;
  else state.bufferMs = Math.max(0, state.bufferMs - dtMs);

  const swing = state.swing;
  if (swing) {
    restrain(player, swing);
    if (swing.action.phase === 'active') resolve(world, swing);
  } else if (state.reaction) {
    player.motion.speedScale = 0;
  }
}

function drive(world: SimWorld, player: PlayerState, state: CombatState, dtMs: number): void {
  // A shadow step (or death) replaced the action: forget what it drove.
  if (state.swing && player.action !== state.swing.action) state.swing = null;
  if (state.reaction && player.action !== state.reaction) state.reaction = null;
  if (state.swing && advance(state.swing.action, dtMs)) {
    state.chainMs = state.swing.comboIndex >= 0 ? world.balance.combat.chainGraceMs : 0;
    state.swing = null;
    player.action = null;
  }
  if (state.reaction && advance(state.reaction, dtMs)) {
    state.reaction = null;
    player.action = null;
  }
}

/** The combo step a press would start now, or null when the player is busy. */
function nextStep(world: SimWorld, state: CombatState): number | null {
  const { combo, chainFromRecoverMs } = world.balance.combat;
  const { swing } = state;
  if (swing) {
    const { action, comboIndex } = swing;
    if (action.phase !== 'recover') return null;
    // Takedown recovery: a fresh combo may start over it.
    if (comboIndex < 0) return 0;
    const intoRecover = action.elapsedMs - action.durations.windup - action.durations.active;
    return comboIndex < combo.length - 1 && intoRecover >= chainFromRecoverMs - 1e-6 ? comboIndex + 1 : null;
  }
  const { action } = world.player;
  if (action && !INTERRUPTIBLE.has(action.id)) return null;
  return state.chainMs > 0 && state.comboNext < combo.length ? state.comboNext : 0;
}

function tryAttack(world: SimWorld, cmd: PlayerCommand, state: CombatState): boolean {
  const step = nextStep(world, state);
  if (step === null) return false;
  const player = world.player;
  const { combat } = world.balance;
  const facing = distance(player.pos, cmd.aim) > 0.05 ? facingTo(player.pos, cmd.aim) : player.facing;
  player.drawFraction = 0;
  state.chainMs = 0;

  const takedown = world.content.attacks.get(combat.takedownId);
  const victim = findTakedownTarget(world, takedown, facing);
  if (victim) {
    performTakedown(world, takedown, victim);
    state.comboNext = 0;
    return true;
  }
  const swing = startSwing(world, player, world.content.attacks.get(combat.combo[step] as string), facing);
  swing.comboIndex = step;
  swing.damage = swing.def.damage * player.stats.daggerDamageMultiplier;
  state.comboNext = step + 1;
  player.facing = facing;
  return true;
}

/** Front parry: an alerted guard standing in light turns the first blades aside. */
function blocks(world: SimWorld, victim: ActorState, swing: Swing): boolean {
  if (!victim.def.blocksFrontWhenLit || !swing.def.parryable) return false;
  if (victim.awareness !== 'alerted' || victim.band !== 2 || victim.action?.id === 'stagger') return false;
  if (victim.state.get(combatKey).blocksUsed >= world.balance.combat.frontBlocksWhenLit) return false;
  return Math.abs(angleDiff(victim.facing, facingTo(victim.pos, world.player.pos))) <= 90 * DEG2RAD;
}

function resolve(world: SimWorld, swing: Swing): void {
  const player = world.player;
  const { combat } = world.balance;
  if (swing.def.id === combat.takedownId) {
    // Contact frame: the victim is already dead, only the weight of the stab is left.
    if (!swing.released) player.hitstopMs = swing.def.hitstopMs;
    swing.released = true;
    return;
  }
  for (const victim of world.actors) {
    if (!victim.alive || victim.dissolved || swing.hit.has(victim.id)) continue;
    if (!shapeTouches(swing.def.shape, player.pos, swing.facing, victim.pos, victim.radius)) continue;
    if (!world.canReach(player.pos, victim.pos)) continue;
    swing.hit.add(victim.id);
    strike(world, victim, swing);
  }
}

function strike(world: SimWorld, victim: ActorState, swing: Swing): void {
  const player = world.player;
  const { combat } = world.balance;
  const state = player.state.get(combatKey);
  const breaks = swing.comboIndex === combat.combo.length - 1 && player.stats.traits.includes('ember-breaker');

  if (!breaks && blocks(world, victim, swing)) {
    const guard = victim.state.get(combatKey);
    guard.blocksUsed++;
    player.hitstopMs = victim.hitstopMs = combat.blockHitstopMs;
    // A guard parrying in mid-swing keeps swinging.
    if (!guard.swing) react(victim, 'block', combat.stun.blockMs);
    world.emit('blocked', { sourceId: PLAYER_ID, targetId: victim.id, pos: { ...victim.pos } });
    world.makeNoise(victim.pos, combat.noise.hitM, PLAYER_ID, 'combat');
    return;
  }

  let damage = swing.damage;
  const bites = swing.comboIndex === 0 && player.band === 0 && state.darkBiteCooldownMs <= 0;
  if (bites && player.stats.traits.includes('dark-bite')) {
    damage *= 1 + combat.darkBite.bonus;
    state.darkBiteCooldownMs = combat.darkBite.cooldownMs;
  }
  const { id: attackId, hitstopMs } = swing.def;
  applyDamage(world, { sourceId: PLAYER_ID, targetId: victim.id, attackId, damage, hitstopMs, kind: 'melee' });
  // A boss does not flinch: the card would otherwise hold it still for the whole fight.
  if (breaks && victim.alive && !victim.def.unflinching) react(victim, 'stagger', combat.emberBreakerStunMs);
  world.makeNoise(victim.pos, combat.noise.hitM, PLAYER_ID, 'combat');
}
