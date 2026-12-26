/** The one damage path: melee, arrows, hazards; guards, bosses and the player. */
import { angleDiff, DEG2RAD, facingTo } from '../../core/angle';
import { clone } from '../../core/math';
import type { BossDef } from '../contracts/content';
import type { DamageRequest } from '../contracts/events';
import type { ActorState } from '../contracts/state';
import { PLAYER_ID, type EntityId, type Vec2 } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { react } from './reactions';
import { combatKey } from './state';

declare module '../contracts/events' {
  interface SimEventMap {
    /** A blow rang off armour: sparks. */
    'armour:deflect': { actorId: EntityId; pos: Vec2 };
  }
}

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
  const damage = Math.min(player.hp, request.damage * world.modifiers.damageTaken);
  // Kept to hundredths so that scaled blows cannot leave a sliver of life behind.
  player.hp = Math.round((player.hp - damage) * 100) / 100;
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

/** A player blow that lands on the front of an armoured body. */
function deflects(world: SimWorld, actor: ActorState, request: DamageRequest): boolean {
  const { armour } = actor.def;
  if (!armour || request.sourceId !== PLAYER_ID || request.kind === 'hazard') return false;
  const from = request.from ?? world.player.pos;
  return Math.abs(angleDiff(actor.facing, facingTo(actor.pos, from))) <= (armour.arcDeg * DEG2RAD) / 2;
}

/** Player hits pass through the target's defences; a boss cannot be pushed past its next phase. */
function scaledDamage(world: SimWorld, actor: ActorState, request: DamageRequest): number {
  if (request.sourceId !== PLAYER_ID) return request.damage;
  const state = actor.state.get(combatKey);
  let damage = request.damage;
  if (request.kind === 'projectile') damage *= actor.def.projectileDamageMultiplier ?? 1;
  if (state.exposure && world.balance.combat.combo.includes(request.attackId)) {
    damage *= state.exposure.multiplier;
    state.armorGapMs = Math.max(state.armorGapMs, state.exposure.gapMs);
    state.exposure = null;
    world.emit('armor:broken', { actorId: actor.id, ms: state.armorGapMs });
  }
  const boss = asBoss(actor);
  if (boss && (boss.armorAlways || actor.band === 2) && state.armorGapMs <= 0) damage *= boss.litDamageMultiplier;
  return damage;
}

function hurtActor(world: SimWorld, request: DamageRequest): boolean {
  const actor = world.actor(request.targetId);
  if (!actor?.alive || actor.dissolved) return false;
  const next = asBoss(actor)?.phases[actor.phase + 1];
  const last = asBoss(actor)?.undying && request.sourceId === PLAYER_ID ? 1 : 0;
  const floor = Math.max(last, next ? next.atHpFraction * actor.maxHp : 0);
  const before = actor.hp;
  const sparks = deflects(world, actor, request);
  const glancing = sparks ? (actor.def.armour?.frontMultiplier ?? 1) : 1;
  actor.hp = Math.max(floor, before - scaledDamage(world, actor, request) * glancing);
  actor.hitstopMs = request.hitstopMs;
  freeze(world, request);
  emitHit(world, request, before - actor.hp, actor.pos);
  if (sparks) world.emit('armour:deflect', { actorId: actor.id, pos: clone(actor.pos) });
  if (actor.hp <= 0) kill(world, actor);
  else if (!actor.def.unflinching && !sparks) {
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
