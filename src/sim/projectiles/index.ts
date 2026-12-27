/** Owner: engineer B. Flight, impact, arrow light pools. */
import { dirFromFacing } from '../../core/angle';
import { clone, distance, lerpVec, scale, type Vec2 } from '../../core/math';
import { segmentDistance } from '../../core/geometry';
import { defineStateKey } from '../../core/stateBag';
import type { ProjectileDef } from '../contracts/content';
import type { ProjectileRequest } from '../contracts/events';
import type { System } from '../contracts/system';
import type { ActorState, PlayerState, ProjectileState } from '../contracts/state';
import { PLAYER_ID, type EntityId } from '../contracts/types';
import type { SimWorld } from '../contracts/world';
import { screensBetween } from '../world/screens';
import { bodyContact, wallContact } from './flight';

interface Payload {
  attackId: string;
  damage: number;
  hitstopMs: number;
  range: number;
  /** Light left by a stuck projectile: when it is absorbed the shaft goes too. */
  poolId: EntityId | null;
}

const WALL_SKIN_M = 0.001;

const projectilesKey = defineStateKey('projectiles', () => ({
  payloads: new Map<EntityId, Payload>(),
  /** Pools burning on a body it hit. */
  riding: [] as { poolId: EntityId; actorId: EntityId }[],
}));

function spawn(world: SimWorld, request: ProjectileRequest): void {
  const def = world.content.projectiles.get(request.defId);
  const id = world.nextId();
  const projectile: ProjectileState = {
    id,
    defId: def.id,
    ownerId: request.ownerId,
    pos: clone(request.from),
    prevPos: clone(request.from),
    height: world.balance.arrow.heightM,
    facing: request.facing,
    stuck: false,
    velocity: scale(dirFromFacing(request.facing), def.speed),
    travelledM: 0,
    power: request.power,
    ttlMs: def.stickMs,
  };
  world.projectiles.push(projectile);
  world.state.get(projectilesKey).payloads.set(id, {
    attackId: request.attackId,
    damage: request.damage,
    hitstopMs: request.hitstopMs,
    range: request.range ?? def.maxRange,
    poolId: null,
  });
  world.emit('arrow:fired', {
    projectileId: id,
    defId: def.id,
    ownerId: request.ownerId,
    pos: clone(request.from),
    facing: request.facing,
    power: request.power,
  });
}

function leaveLight(world: SimWorld, projectile: ProjectileState, def: ProjectileDef): EntityId | null {
  if (!def.light) return null;
  // The player's arrow follows the card-modified numbers; everything else its definition.
  const own = projectile.ownerId === PLAYER_ID;
  const { arrowLightMs, arrowLightRadius } = world.player.stats;
  return world.addLightPool({
    pos: projectile.pos,
    radius: own ? arrowLightRadius : def.light.radius,
    intensity: def.light.intensity,
    ttlMs: own ? arrowLightMs : def.light.ttlMs,
    source: def.light.source ?? 'arrow',
  }).id;
}

function impactNoise(world: SimWorld, projectile: ProjectileState): void {
  if (projectile.ownerId !== PLAYER_ID) return;
  const { arrowM, echoArrowMultiplier } = world.balance.combat.noise;
  const loud = world.player.stats.traits.includes('echo-arrow') ? echoArrowMultiplier : 1;
  world.makeNoise(projectile.pos, arrowM * loud, PLAYER_ID, 'arrow');
}

function damage(world: SimWorld, projectile: ProjectileState, payload: Payload, targetId: EntityId): void {
  const { attackId, hitstopMs } = payload;
  const sourceId = projectile.ownerId;
  world.emit('request:damage', {
    sourceId,
    targetId,
    attackId,
    damage: payload.damage,
    hitstopMs,
    kind: 'projectile',
    // Armour cares which way the bolt flew, not where the archer stands now.
    from: {
      x: projectile.pos.x - Math.sin(projectile.facing) * 2,
      z: projectile.pos.z - Math.cos(projectile.facing) * 2,
    },
  });
}

/** Ends the flight. Returns true when the projectile stays in the world. */
function land(
  world: SimWorld,
  projectile: ProjectileState,
  payload: Payload,
  body: ActorState | PlayerState | null,
): boolean {
  const def = world.content.projectiles.get(projectile.defId);
  if (body) damage(world, projectile, payload, body.id);
  if (def.splashRadius !== undefined) splash(world, projectile, payload, def.splashRadius);
  impactNoise(world, projectile);
  world.emit('arrow:landed', {
    projectileId: projectile.id,
    defId: def.id,
    pos: clone(projectile.pos),
    hitId: body?.id ?? null,
  });
  const poolId = leaveLight(world, projectile, def);
  if (body) {
    if (poolId !== null) {
      world.state.get(projectilesKey).riding.push({ poolId, actorId: body.id });
      burnSpent(world, poolId);
    }
    return false;
  }
  if (def.splashRadius !== undefined) return false;
  payload.poolId = poolId;
  projectile.stuck = true;
  projectile.velocity = { x: 0, z: 0 };
  projectile.ttlMs = poolId === null ? def.stickMs : world.player.stats.arrowLightMs;
  return true;
}

/**
 * A bolt buried in a body is spent: its light shines on but cannot be swallowed back.
 * Otherwise arrows refill themselves from range and finish a fight alone.
 */
function burnSpent(world: SimWorld, poolId: EntityId): void {
  const pool = world.lightPools.find((p) => p.id === poolId);
  if (pool) pool.embers = 0;
}

function splash(world: SimWorld, projectile: ProjectileState, payload: Payload, radius: number): void {
  const player = world.player;
  if (projectile.ownerId === PLAYER_ID) return;
  if (distance(projectile.pos, player.pos) > radius + player.radius) return;
  if (world.lineOfSight(projectile.pos, player.pos)) damage(world, projectile, payload, PLAYER_ID);
}

/** Cuts the first hung lamp the bolt passed this step. */
function cutRope(world: SimWorld, from: Vec2, to: Vec2): boolean {
  const reach = world.balance.perception.rope.arrowM;
  // Bars between the bolt and the rope keep the one from the other, however close they hang.
  const barred = (lamp: Vec2) => screensBetween(world.screens, from, lamp).some((s) => s.kind === 'kafes');
  const hung = world.lamps.find(
    (l) => l.rope && !l.cut && segmentDistance(l.pos, from, to) <= reach && !barred(l.pos),
  );
  return hung !== undefined && world.cutLamp(hung.id, PLAYER_ID);
}

/** Flies one tick. Returns false once the projectile is gone. */
function fly(world: SimWorld, projectile: ProjectileState, payload: Payload, dtMs: number): boolean {
  const def = world.content.projectiles.get(projectile.defId);
  const from = projectile.pos;
  const remaining = payload.range - projectile.travelledM;
  const stepM = Math.min(def.speed * (dtMs / 1000), remaining);
  const to: Vec2 = {
    x: from.x + Math.sin(projectile.facing) * stepM,
    z: from.z + Math.cos(projectile.facing) * stepM,
  };
  const wall = wallContact(world, from, to);
  let targets: readonly (ActorState | PlayerState)[] = [];
  // Lobbed things come down where they were aimed; straight shots stop at the first body.
  if (def.splashRadius === undefined) {
    const player = world.player;
    targets = projectile.ownerId === PLAYER_ID ? world.actors : player.invulnerableMs > 0 ? [] : [player];
  }
  const contact = bodyContact(from, to, def.radius, targets);
  const hit = contact && (wall === null || contact.t <= wall) ? contact : null;
  // Come to rest just short of a wall, so sight and sound from the impact are not lost inside it.
  const t = hit ? hit.t : wall === null ? 1 : Math.max(0, wall - WALL_SKIN_M / stepM);
  projectile.pos = lerpVec(from, to, t);
  projectile.travelledM += stepM * t;
  if (projectile.ownerId === PLAYER_ID && cutRope(world, from, projectile.pos)) {
    // The bolt is spent on the rope: no light is left behind.
    world.emit('arrow:landed', { projectileId: projectile.id, defId: def.id, pos: clone(projectile.pos), hitId: null });
    return false;
  }
  if (!hit && wall === null && projectile.travelledM < payload.range - 1e-6) return true;
  return land(world, projectile, payload, hit?.body ?? null);
}

export function createProjectileSystem(): System {
  return {
    id: 'projectiles',
    init(world) {
      world.events.on('request:projectile', (request) => spawn(world, request));
    },
    update(world, _cmd, dtMs) {
      const state = world.state.get(projectilesKey);
      for (let i = 0; i < world.projectiles.length; ) {
        const projectile = world.projectiles[i] as ProjectileState;
        const payload = state.payloads.get(projectile.id) as Payload;
        let alive: boolean;
        if (projectile.stuck) {
          projectile.ttlMs -= dtMs;
          const absorbed = payload.poolId !== null && !world.lightPools.some((p) => p.id === payload.poolId);
          alive = projectile.ttlMs > 0 && !absorbed;
        } else alive = fly(world, projectile, payload, dtMs);
        if (alive) i++;
        else {
          world.projectiles.splice(i, 1);
          state.payloads.delete(projectile.id);
        }
      }
      state.riding = state.riding.filter(({ poolId, actorId }) => {
        const pool = world.lightPools.find((p) => p.id === poolId);
        const actor = world.actor(actorId);
        if (pool && actor) pool.pos = clone(actor.pos);
        return pool !== undefined;
      });
    },
  };
}
