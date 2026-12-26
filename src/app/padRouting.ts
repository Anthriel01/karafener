/** Where a gamepad's button press goes, by the screen that is up. */
import type { PadPress } from '../input/gamepad';
import type { PadAction } from '../ui';
import type { ScreenState } from './screenMachine';

export interface PadTargets {
  pause(): void;
  skipDeath(): void;
  skipPicture(): void;
  escape(): void;
  menu(action: PadAction): void;
}

const PICTURES: ReadonlySet<ScreenState> = new Set<ScreenState>(['opening', 'bossCard', 'zone', 'shades']);

export function routePad(press: PadPress, screen: ScreenState, to: PadTargets): void {
  if (screen === 'playing') {
    if (press === 'start') to.pause();
  } else if (screen === 'dead') to.skipDeath();
  else if (PICTURES.has(screen)) to.skipPicture();
  else if (press === 'start' || press === 'back') to.escape();
  else to.menu(press);
}
