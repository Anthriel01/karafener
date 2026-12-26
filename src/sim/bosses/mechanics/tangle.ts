/**
 * The last act: the shadow mirrors at once, and only a blade out of the dark, into the shadow where
 * the light left it, tangles the strings.
 */
import { angleDiff, DEG2RAD, facingTo } from '../../../core/angle';
import { clone, distance } from '../../../core/math';
import { defineStateKey } from '../../../core/stateBag';
import type { BossMechanic } from '../../contracts/behaviour';
import { stageKey } from '../../contracts/stage';
import type { ActionState } from '../../contracts/state';
import { closeWindow, openWindow, tickWindow, windowKey, type WindowCfg } from '../window';

export interface TangleCfg extends WindowCfg {
  reachM: number;
  arcDeg: number;
}

const key = defineStateKey('boss:tangle', () => ({ used: null as ActionState | null }));

const tangle: BossMechanic<TangleCfg> = {
  id: 'tangle',
  tick(ctx, cfg) {
    const { self, world } = ctx;
    const { player } = world;
    const shadow = world.state.get(stageKey).view?.shadow;
    const { action } = player;
    const state = self.state.get(key);
    const cut =
      !!shadow?.frozen &&
      player.band === 0 &&
      self.state.get(windowKey).id === '' &&
      !!action?.id.startsWith('dagger') &&
      action.phase === 'active' &&
      state.used !== action &&
      distance(player.pos, shadow.pos) <= cfg.reachM &&
      Math.abs(angleDiff(player.facing, facingTo(player.pos, shadow.pos))) <= (cfg.arcDeg * DEG2RAD) / 2 &&
      world.canReach(player.pos, shadow.pos);
    if (!cut) return tickWindow(ctx, 'tangle');
    state.used = action as ActionState;
    world.emit('shadow:struck', { actorId: self.id, pos: clone(shadow.pos) });
    openWindow(ctx, cfg, 'tangle');
  },
  exit: closeWindow,
};

export default tangle;
