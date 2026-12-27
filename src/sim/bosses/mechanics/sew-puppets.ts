/** Shade play: it sews shade watchmen on the player's side, never more than a few at once. */
import { facingTo } from '../../../core/angle';
import { clamp, clone, type Vec2 } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { setAwareness } from '../../contracts/senses';
import type { ActionState } from '../../contracts/state';
import { curtainOf } from '../curtain';
import { brainKey } from '../state';

export interface PuppetCfg {
  attackId: string;
  defId: string;
  count: number;
  everyMs: number;
  asideM: number;
  standM: number;
}

const key = defineStateKey('boss:puppets', () => ({ action: null as ActionState | null, nextMs: -1 }));

const standing = (ctx: BossContext, cfg: PuppetCfg): number =>
  ctx.world.actors.filter((a) => a.alive && a.defId === cfg.defId).length;

function choose(ctx: BossContext, cfg: PuppetCfg): void {
  const { self } = ctx;
  const brain = self.state.get(brainKey);
  const state = self.state.get(key);
  if (!brain.engaged) return;
  if (state.nextMs < 0) state.nextMs = brain.clockMs + cfg.everyMs / 2;
  if (brain.claimed || self.action || brain.clockMs < Math.max(state.nextMs, brain.nextAttackMs)) return;
  if (standing(ctx, cfg) >= cfg.count) return;
  brain.claimed = true;
  self.intent.attack = cfg.attackId;
}

function sew(ctx: BossContext, cfg: PuppetCfg, pos: Vec2): void {
  const { self, world } = ctx;
  // A slot's name is used again. None of them is one of the room's own, so none pays experience.
  let slot = 1;
  const name = () => `${self.spawnId}-puppet-${slot}`;
  while (world.actors.some((a) => a.alive && a.spawnId === name())) slot += 1;
  const facing = facingTo(pos, world.player.pos);
  const puppet = world.spawnActor({ id: name(), def: cfg.defId, pos, facing });
  puppet.lastKnown = clone(world.player.pos);
  setAwareness(world, puppet, 'alerted');
}

function resolve(ctx: BossContext, cfg: PuppetCfg): void {
  const { self, world } = ctx;
  const { action } = self;
  const state = self.state.get(key);
  if (action?.id !== cfg.attackId || action.phase !== 'active' || state.action === action) return;
  const curtain = curtainOf(world);
  if (!curtain) return;
  state.action = action;
  state.nextMs = self.state.get(brainKey).clockMs + cfg.everyMs;
  const side = curtain.side(world.player.pos);
  for (let i = standing(ctx, cfg), turn = -1; i < cfg.count; i++, turn = -turn) {
    const pos = curtain.spot(side, self.pos, cfg.standM);
    pos[curtain.along] = clamp(pos[curtain.along] + turn * cfg.asideM, curtain.from, curtain.to);
    sew(ctx, cfg, pos);
  }
}

const sewPuppets: BossMechanic<PuppetCfg> = {
  id: 'sew-puppets',
  tick(ctx, cfg) {
    choose(ctx, cfg);
    resolve(ctx, cfg);
  },
};

export default sewPuppets;
