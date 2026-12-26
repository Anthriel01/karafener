import type { SimEvent } from '../sim/contracts/events';
import type { WorldView } from '../sim/contracts/view';

/** Screens the UI can show. The app's screen machine uses the same names. */
export type ScreenName = 'title' | 'playing' | 'upgrade' | 'paused' | 'dead' | 'ending';

export interface UpgradeCard {
  id: string;
  name: string;
  text: string;
}

export interface UiCallbacks {
  onStart(): void;
  onResume(): void;
  onRestart(): void;
  onTitle(): void;
  onPickUpgrade(id: string): void;
}

export interface Ui {
  /** `cards` is only used by the upgrade screen. */
  showScreen(screen: ScreenName, cards?: readonly UpgradeCard[]): void;
  updateHud(view: WorldView): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
}
