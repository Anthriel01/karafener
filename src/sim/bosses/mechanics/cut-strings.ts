/** Swallow the lamp that throws its shadow and the cloth goes blind: its strings are cut. */
import type { BossContext, BossMechanic } from '../../contracts/behaviour';
import { stageKey } from '../../contracts/stage';
import { brainKey } from '../state';
import { closeWindow, openWindow, tickWindow, windowKey, type WindowCfg } from '../window';

const cutStrings: BossMechanic<WindowCfg> = {
  id: 'cut-strings',
  // Listed before `shadow-stage`: the backlight is still the one it had when the lamp was taken.
  tick(ctx: BossContext, cfg) {
    const { self, world } = ctx;
    const backlight = world.state.get(stageKey).view?.backlightLampId;
    if (backlight && self.state.get(windowKey).id === '' && self.state.get(brainKey).taken.includes(backlight)) {
      openWindow(ctx, cfg, 'cut-strings');
      return;
    }
    tickWindow(ctx, 'cut-strings');
  },
  exit: closeWindow,
};

export default cutStrings;
