/**
 * Owner: engineer A. Each tick every living enemy runs the first behaviour of its definition that can
 * run. AI only writes intent (move, face, attack id) and its own `relight`/`startle` actions.
 */
import { distance, limit } from '../../core/math';
import type { AiContext } from '../contracts/behaviour';
import { sensesKey } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { System } from '../contracts/system';
import type { SimWorld } from '../contracts/world';
import { watchLamps } from './alarm';
import { behaviours } from './behaviourRegistry';
import { carryHandlamps } from './handlamp';
import { updateShades } from './shade';
import { updateStaves, watchStaves } from './staff';
import { brainOf } from './state';
import { assignTokens } from './tokens';

export { createAlertService } from './alarm';

/** Extra room bodies try to keep, and how hard they push for it (1/s). */
const SPACE_M = 0.15;
const PUSH = 5;

function think(ctx: AiContext): void {
  const brain = brainOf(ctx.self);
  const ref = ctx.def.behaviours.find((r) => behaviours.get(r.id).canRun(ctx, r.cfg));
  const id = ref?.id ?? null;
  if (id !== brain.behaviour) {
    if (brain.behaviour) {
      const old = ctx.def.behaviours.find((r) => r.id === brain.behaviour);
      behaviours.get(brain.behaviour).exit?.(ctx, old?.cfg);
      brain.path.goal = null;
      brain.path.points = [];
    }
    brain.behaviour = id;
    if (ref) behaviours.get(ref.id).enter?.(ctx, ref.cfg);
  }
  if (ref) behaviours.get(ref.id).tick(ctx, ref.cfg);
}

/** "Uyanık Gece": the watch is already uneasy as the night begins. No events, so nobody calls out. */
function wake(world: SimWorld): void {
  if (!world.modifiers.startUneasy) return;
  for (const actor of world.actors) {
    if (actor.isBoss) continue;
    actor.awareness = 'uneasy';
    actor.state.get(sensesKey).shaken = true;
  }
}

/** Local separation: nobody walks into a neighbour or the player, and overlaps are pushed apart. */
function separate(world: SimWorld): void {
  const living = world.actors.filter((a) => a.alive && !a.dissolved);
  for (const actor of living) {
    let { x, z } = actor.intent.move;
    const speed = Math.hypot(x, z);
    let pushX = 0;
    let pushZ = 0;
    const away = (other: { pos: { x: number; z: number }; radius: number; id: number }) => {
      const room = actor.radius + other.radius + SPACE_M;
      const d = distance(actor.pos, other.pos);
      if (d >= room) return;
      const nx = d > 1e-3 ? (actor.pos.x - other.pos.x) / d : actor.id < other.id ? -1 : 1;
      const nz = d > 1e-3 ? (actor.pos.z - other.pos.z) / d : 0;
      // Slide past instead of pressing on.
      const into = Math.min(0, x * nx + z * nz);
      x -= into * nx;
      z -= into * nz;
      pushX += nx * (room - d) * PUSH;
      pushZ += nz * (room - d) * PUSH;
    };
    for (const other of living) if (other !== actor) away(other);
    if (actor.awareness === 'alerted' && world.player.alive) away(world.player);
    if (pushX === 0 && pushZ === 0) continue;
    actor.intent.move = limit({ x: x + pushX, z: z + pushZ }, Math.max(speed, 1.5));
  }
}

function fall(ctx: AiContext): void {
  const brain = brainOf(ctx.self);
  if (brain.behaviour) {
    behaviours.get(brain.behaviour).exit?.(ctx, ctx.def.behaviours.find((r) => r.id === brain.behaviour)?.cfg);
    brain.behaviour = null;
  }
  ctx.self.intent.move = { x: 0, z: 0 };
  ctx.self.intent.face = null;
  ctx.self.intent.attack = null;
}

const context = (world: SimWorld, self: ActorState, dtMs: number): AiContext => ({ world, self, def: self.def, dtMs });

export function createAiSystem(): System {
  return {
    id: 'ai',
    init(world) {
      wake(world);
      watchLamps(world);
      watchStaves(world);
      // Lit before the first tick: the light grid and the first look must already see it.
      carryHandlamps(world);
      // The shout leaves as the enemy turns alerted, unless it was struck in the startle window.
      world.events.on('awareness:changed', (e) => {
        if (e.to !== 'alerted') return;
        const actor = world.actor(e.actorId);
        if (!actor?.alive || actor.isBoss || actor.state.get(sensesKey).muted) return;
        world.emit('alarm:shout', {
          actorId: actor.id,
          pos: { x: actor.pos.x, z: actor.pos.z },
          radius: world.balance.perception.shoutRadius,
        });
      });
    },
    update(world, _cmd, dtMs) {
      carryHandlamps(world);
      updateShades(world, dtMs);
      assignTokens(world);
      for (const actor of world.actors) {
        const ctx = context(world, actor, dtMs);
        if (!actor.alive || actor.dissolved) {
          fall(ctx);
          continue;
        }
        actor.intent.attack = null;
        if (actor.hitstopMs > 0) continue;
        think(ctx);
      }
      separate(world);
      updateStaves(world, dtMs);
    },
  };
}
