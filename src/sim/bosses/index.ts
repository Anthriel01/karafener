/** Owner: engineer B. Phase thresholds and mechanics; runs after `ai` so it can override intents. */
import { PLAYER_ID, type EntityId } from '../contracts/types';
import type { BossContext } from '../contracts/behaviour';
import type { BossDef, MechanicRef } from '../contracts/content';
import type { ActorState } from '../contracts/state';
import type { System } from '../contracts/system';
import type { SimWorld } from '../contracts/world';
import { hunt } from './brain';
import { hearBell, hearSound } from './ears';
import { mechanics } from './mechanicRegistry';
import { brainKey } from './state';

const context = (world: SimWorld, self: ActorState, dtMs: number): BossContext => ({
  world,
  self,
  def: self.def as BossDef,
  dtMs,
});

const mechanicsOf = (ctx: BossContext, phase: number): MechanicRef[] => ctx.def.phases[phase]?.mechanics ?? [];

/** Ends and starts mechanics so that exactly the given phase's list is running. */
function enterPhase(ctx: BossContext, phase: number): void {
  const brain = ctx.self.state.get(brainKey);
  const before = mechanicsOf(ctx, brain.phase);
  const after = mechanicsOf(ctx, phase);
  const { world, self } = ctx;
  brain.phase = phase;
  for (const ref of before.filter((old) => !after.some((r) => r.id === old.id))) {
    const { enter, exit } = mechanics.get(ref.id);
    exit?.(ctx, ref.cfg);
    if (enter) world.emit('boss:mechanic', { actorId: self.id, mechanicId: ref.id, stage: 'end' });
  }
  for (const ref of after.filter((r) => !before.some((old) => old.id === r.id))) {
    // Conditional mechanics (no `enter`) announce themselves when their effect really starts.
    const mechanic = mechanics.get(ref.id);
    if (!mechanic.enter) continue;
    mechanic.enter(ctx, ref.cfg);
    world.emit('boss:mechanic', { actorId: self.id, mechanicId: ref.id, stage: 'start' });
  }
}

/** Combat stops the hp at each threshold; this turns the page. */
function advancePhase(ctx: BossContext): void {
  const { self, def, world } = ctx;
  const brain = self.state.get(brainKey);
  if (brain.phase < 0) enterPhase(ctx, 0);
  const next = def.phases[self.phase + 1];
  if (!next || self.hp > next.atHpFraction * self.maxHp + 1e-6) return;
  self.phase += 1;
  world.emit('boss:phase', { actorId: self.id, phase: self.phase });
  enterPhase(ctx, self.phase);
}

function run(ctx: BossContext): void {
  const { self, dtMs } = ctx;
  const brain = self.state.get(brainKey);
  advancePhase(ctx);
  if (self.hitstopMs > 0) return;
  brain.clockMs += dtMs;
  const { awareness } = self;
  if (awareness === 'alerted' || awareness === 'startled' || awareness === 'searching' || brain.hits > 0) {
    brain.engaged = true;
  }
  const busy = self.action !== null;
  if (brain.wasBusy && !busy) brain.nextAttackMs = brain.clockMs + (ctx.def.attackGapMs ?? 0);
  brain.wasBusy = busy;

  self.intent.move = { x: 0, z: 0 };
  self.intent.face = null;
  brain.claimed = false;
  for (const ref of mechanicsOf(ctx, brain.phase)) mechanics.get(ref.id).tick(ctx, ref.cfg);
  brain.taken.length = 0;
  if (!brain.claimed && !self.action) hunt(ctx);
}

function listen(world: SimWorld): void {
  const boss = (id: EntityId): ActorState | undefined => {
    const actor = world.actor(id);
    return actor?.isBoss ? actor : undefined;
  };
  world.events.on('attack:started', ({ actorId, attackId }) => {
    const brain = boss(actorId)?.state.get(brainKey);
    if (!brain) return;
    brain.usedAtMs.set(attackId, brain.clockMs);
    brain.history.push(attackId);
    if (brain.history.length > 8) brain.history.shift();
  });
  world.events.on('hit', ({ sourceId, targetId }) => {
    const brain = boss(targetId)?.state.get(brainKey);
    if (brain && sourceId === PLAYER_ID) brain.hits += 1;
  });
  world.events.on('sound', (e) => {
    for (const actor of world.actors) if (actor.isBoss && actor.alive) hearSound(world, actor, e);
  });
  world.events.on('bell:rung', (e) => {
    for (const actor of world.actors) if (actor.isBoss && actor.alive) hearBell(actor, e);
  });
  world.events.on('lamp:absorbed', ({ lampId, byId }) => {
    if (byId !== PLAYER_ID) return;
    for (const actor of world.actors) if (actor.isBoss && actor.alive) actor.state.get(brainKey).taken.push(lampId);
  });
  world.events.on('death', ({ actorId }) => {
    const actor = boss(actorId);
    if (!actor) return;
    const ctx = context(world, actor, 0);
    const brain = actor.state.get(brainKey);
    for (const ref of mechanicsOf(ctx, brain.phase)) mechanics.get(ref.id).exit?.(ctx, ref.cfg);
  });
}

export function createBossSystem(): System {
  return {
    id: 'bosses',
    init: listen,
    update(world, _cmd, dtMs) {
      for (const actor of world.actors) {
        if (actor.isBoss && actor.alive) run(context(world, actor, dtMs));
      }
    },
  };
}
