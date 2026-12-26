/** Asking combat for an attack: choose by distance, respect the attack's own cooldown. */
import type { AiContext } from '../contracts/behaviour';
import type { AttackDef } from '../contracts/content';
import { brainOf } from './state';

export function chooseAttack(ctx: AiContext, dist: number): AttackDef | null {
  for (const id of ctx.def.attacks) {
    const attack = ctx.world.content.attacks.get(id);
    if (dist <= attack.maxRange && dist >= (attack.minRange ?? 0)) return attack;
  }
  return null;
}

export function requestAttack(ctx: AiContext, attack: AttackDef): boolean {
  const { world, self } = ctx;
  const brain = brainOf(self);
  if (self.action || self.hitstopMs > 0 || world.tick < brain.attackReadyTick) return false;
  const total = attack.windupMs + attack.activeMs + attack.recoverMs + attack.cooldownMs;
  brain.attackReadyTick = world.tick + Math.round((total * 60) / 1000);
  self.intent.attack = attack.id;
  return true;
}
