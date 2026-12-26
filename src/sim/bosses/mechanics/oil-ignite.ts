/** The oil attack lays a patch on the last seen point; a moment later it catches and stays alight. */
import { distance, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import type { AttackDef } from '../../contracts/content';
import type { ActionState } from '../../contracts/state';
import { PLAYER_ID } from '../../contracts/types';

export interface OilCfg {
  attackId: string;
  delayMs: number;
  lightMs: number;
}

const key = defineStateKey('boss:oil', () => ({
  poured: null as ActionState | null,
  patches: [] as { pos: Vec2; radius: number; ageMs: number }[],
}));

function ignite(ctx: BossContext, cfg: OilCfg, attack: AttackDef, patch: { pos: Vec2; radius: number }): void {
  const { self, world } = ctx;
  const { pos, radius } = patch;
  world.emit('hazard:ignited', { actorId: self.id, attackId: attack.id, pos: { ...pos }, radius });
  world.addLightPool({ pos, radius, intensity: 1, ttlMs: cfg.lightMs, source: 'effect' });
  if (distance(pos, world.player.pos) > radius + world.player.radius) return;
  world.emit('request:damage', {
    sourceId: self.id,
    targetId: PLAYER_ID,
    attackId: attack.id,
    damage: attack.damage,
    hitstopMs: attack.hitstopMs,
    kind: 'hazard',
  });
}

const oilIgnite: BossMechanic<OilCfg> = {
  id: 'oil-ignite',
  tick(ctx, cfg) {
    const { self, world, dtMs } = ctx;
    const state = self.state.get(key);
    const attack = world.content.attacks.get(cfg.attackId);
    for (const patch of state.patches) patch.ageMs += dtMs;
    for (const patch of state.patches.filter((p) => p.ageMs >= cfg.delayMs - 1e-6)) ignite(ctx, cfg, attack, patch);
    state.patches = state.patches.filter((p) => p.ageMs < cfg.delayMs - 1e-6);

    const { action } = self;
    if (action?.id !== cfg.attackId || action.phase === 'windup' || state.poured === action) return;
    if (attack.shape.kind !== 'circle') return;
    state.poured = action;
    const at = self.lastKnown ?? world.player.pos;
    const patch = { pos: { x: at.x, z: at.z }, radius: attack.shape.radius, ageMs: 0 };
    state.patches.push(patch);
    world.emit('hazard:placed', {
      actorId: self.id,
      attackId: attack.id,
      pos: { ...patch.pos },
      radius: patch.radius,
      delayMs: cfg.delayMs,
    });
  },
  exit(ctx) {
    // A dead boss lights nothing.
    if (!ctx.self.alive) ctx.self.state.get(key).patches = [];
  },
};

export default oilIgnite;
