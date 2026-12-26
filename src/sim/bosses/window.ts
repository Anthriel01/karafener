/** Hayalî's opening: it staggers, its armour is off and the first dagger bites twice as deep. */
import { defineStateKey } from '../../core/stateBag';
import type { BossContext } from '../contracts/behaviour';

export interface WindowCfg {
  windowMs: number;
  multiplier: number;
}

/** "İnce İş" makes every such opening this much longer. */
const FINE_WORK_MS = 500;

export const windowKey = defineStateKey('boss:window', () => ({ ms: 0, id: '' }));

export function openWindow(ctx: BossContext, cfg: WindowCfg, mechanicId: string): void {
  const { self, world } = ctx;
  const state = self.state.get(windowKey);
  const ms = cfg.windowMs + (world.player.stats.traits.includes('ince-is') ? FINE_WORK_MS : 0);
  state.ms = ms;
  state.id = mechanicId;
  world.emit('request:stagger', { targetId: self.id, ms });
  world.emit('request:exposure', { actorId: self.id, armed: true, multiplier: cfg.multiplier, gapMs: 0, openMs: ms });
  world.emit('boss:mechanic', { actorId: self.id, mechanicId, stage: 'start' });
}

export function closeWindow(ctx: BossContext): void {
  const { self, world } = ctx;
  const state = self.state.get(windowKey);
  const { id } = state;
  if (id === '') return;
  state.ms = 0;
  state.id = '';
  world.emit('request:exposure', { actorId: self.id, armed: false, multiplier: 1, gapMs: 0 });
  world.emit('boss:mechanic', { actorId: self.id, mechanicId: id, stage: 'end' });
}

/** Each window's own mechanic counts it down. */
export function tickWindow(ctx: BossContext, mechanicId: string): void {
  const state = ctx.self.state.get(windowKey);
  if (state.id !== mechanicId) return;
  state.ms -= ctx.dtMs;
  if (state.ms <= 1e-6) closeWindow(ctx);
}
