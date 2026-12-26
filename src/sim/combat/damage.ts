/** The one damage path: melee, arrows, hazards; guards, bosses and the player. */
import { clone } from '../../core/math';
import type { BossDef } from '../contracts/content';
import type { DamageRequest } from '../contracts/events';
import type { ActorState } from '../contracts/state';
import { PLAYER_ID } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { react } from './reactions';
import { combatKey } from './state';

const asBoss = (actor: ActorState): BossDef | null => ('phases' in actor.def ? actor.def : null);

/** False when nothing was hurt (dead target or shadow-step invulnerability). */
export function applyDamage(world: SimWorld, request: DamageRequest): boolean {
  return request.targetId === PLAYER_ID ? hurtPlayer(world, request) : hurtActor(world, request);
}

function freeze(world: SimWorld, request: DamageRequest): void {
  if (request.kind !== 'melee') return;
  const source = request.sourceId === PLAYER_ID ? world.player : world.actor(request.sourceId);
  if (source) source.hitstopMs = request.hitstopMs;
}

function emitHit(world: SimWorld, request: DamageRequest, damage: number, pos: { x: number; z: number }): void {
  const heavy = request.damage >= world.balance.combat.heavyDamageAt;
  const { sourceId, targetId, attackId } = request;
  world.emit('hit', { sourceId, targetId, attackId, damage, pos: clone(pos), heavy });
}

function hurtPlayer(world: SimWorld, request: DamageRequest): boolean {
  const player = world.player;
  if (!player.alive || player.invulnerableMs > 0) return false;
  const damage = Math.min(player.hp, request.damage);
  player.hp -= damage;
  player.hitstopMs = request.hitstopMs;
  freeze(world, request);
  emitHit(world, request, damage, player.pos);
  if (player.hp <= 0) {
    const state = player.state.get(combatKey);
    state.swing = null;
    state.reaction = null;
    player.alive = false;
    player.action = null;
    player.drawFraction = 0;
    world.emit('player:died', { pos: clone(player.pos), byId: request.sourceId, attackId: request.attackId });
  } else {
    react(player, 'hurt', world.balance.combat.stun.playerMs);
  }
  return true;
}

/** Player hits pass through the target's defences; a boss cannot be pushed past its next phase. */
function scaledDamage(world: SimWorld, actor: ActorState, request: DamageRequest): number {
  if (request.sourceId !== PLAYER_ID) return request.damage;
  const state = actor.state.get(combatKey);
  let damage = request.damage;
  if (request.kind === 'projectile') damage *= actor.def.projectileDamageMultiplier ?? 1;
  if (state.exposure && world.balance.combat.combo.includes(request.attackId)) {
    damage *= state.exposure.multiplier;
    state.armorGapMs = state.exposure.gapMs;
    state.exposure = null;
    world.emit('armor:broken', { actorId: actor.id, ms: state.armorGapMs });
  }
  const boss = asBoss(actor);
  if (boss && actor.band === 2 && state.armorGapMs <= 0) damage *= boss.litDamageMultiplier;
  return damage;
}

function hurtActor(world: SimWorld, request: DamageRequest): boolean {
  const actor = world.actor(request.targetId);
  if (!actor?.alive) return false;
  const next = asBoss(actor)?.phases[actor.phase + 1];
  const floor = next ? next.atHpFraction * actor.maxHp : 0;
  const before = actor.hp;
  actor.hp = Math.max(floor, before - scaledDamage(world, actor, request));
  actor.hitstopMs = request.hitstopMs;
  freeze(world, request);
  emitHit(world, request, before - actor.hp, actor.pos);
  if (actor.hp <= 0) kill(world, actor);
  else if (!actor.def.unflinching) {
    const { stun, heavyDamageAt } = world.balance.combat;
    react(actor, 'hurt', request.damage >= heavyDamageAt ? stun.heavyMs : stun.lightMs);
  }
  return true;
}

export function kill(world: SimWorld, actor: ActorState): void {
  const state = actor.state.get(combatKey);
  state.swing = null;
  state.reaction = null;
  actor.hp = 0;
  actor.alive = false;
  actor.action = null;
  actor.suspicion = 0;
  actor.intent = { move: { x: 0, z: 0 }, face: null, attack: null };
  world.emit('death', { actorId: actor.id, defId: actor.defId, pos: clone(actor.pos) });
}
