/** Default boss behaviour: close on the trace and pick an attack that fits the distance. */
import { distance } from '../../core/math';
import type { BossContext } from '../contracts/behaviour';
import type { AttackDef } from '../contracts/content';
import type { SimWorld } from '../contracts/world';
import { brainKey } from './state';
import { halt, walkTo } from './steer';

const CLOSE_M = 2.4;
const MAX_REPEATS = 2;

/** Seeded pick among the phase's attacks that reach and are ready; never a third time in a row. */
export function chooseAttack(world: SimWorld, ctx: BossContext, dist: number): AttackDef | null {
  const brain = ctx.self.state.get(brainKey);
  const recent = brain.history.slice(-MAX_REPEATS);
  const options = (ctx.def.phases[brain.phase]?.attacks ?? [])
    .map((id) => world.content.attacks.get(id))
    .filter((attack) => {
      if (dist > attack.maxRange || dist < (attack.minRange ?? 0)) return false;
      if (recent.length === MAX_REPEATS && recent.every((id) => id === attack.id)) return false;
      const used = brain.usedAtMs.get(attack.id);
      const total = attack.windupMs + attack.activeMs + attack.recoverMs + attack.cooldownMs;
      return used === undefined || brain.clockMs >= used + total;
    });
  return options.length === 0 ? null : world.rng.pick(options);
}

export function hunt(ctx: BossContext): void {
  const { self, world, def } = ctx;
  const brain = self.state.get(brainKey);
  const target = self.lastKnown;
  if (!brain.engaged || !target) return halt(ctx);
  if (brain.lost) {
    walkTo(ctx, target, CLOSE_M, def.speeds.investigate);
    return;
  }
  const dist = distance(self.pos, target);
  const attack = brain.clockMs >= brain.nextAttackMs && world.player.alive ? chooseAttack(world, ctx, dist) : null;
  if (!attack) {
    walkTo(ctx, target, CLOSE_M, def.speeds.chase);
    return;
  }
  halt(ctx, target);
  self.intent.attack = attack.id;
}
