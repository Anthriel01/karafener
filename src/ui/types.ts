import type { SimEvent } from '../sim/contracts/events';
import type { WorldView } from '../sim/contracts/view';

/** Screens the UI can show. The app's screen machine uses the same names. */
export type ScreenName = 'title' | 'playing' | 'upgrade' | 'paused' | 'dead' | 'ending' | 'settings' | 'credits';

export interface Settings {
  /** Volumes are 0..1. */
  master: number;
  music: number;
  sfx: number;
  screenShake: boolean;
  reduceFlashes: boolean;
  /** What Shift does; C always toggles. */
  sneakMode: 'hold' | 'toggle';
}

export interface UpgradeCard {
  id: string;
  name: string;
  text: string;
}

export interface EndingStats {
  playMs: number;
  deaths: number;
  lampsSnuffed: number;
  takedowns: number;
  alarms: number;
  level: number;
  cards: readonly string[];
}

export interface DeathInfo {
  /** Attack that landed the last blow, if any. */
  attackId: string | null;
  /** Definition id of the killer, if any. */
  killerDefId: string | null;
}

/** What each screen needs to draw itself. */
export type ScreenModel =
  | { screen: 'title'; canContinue: boolean }
  | { screen: 'playing' }
  | { screen: 'paused'; level: number; xp: number; xpToNext: number; cards: readonly string[]; roomName: string }
  | { screen: 'settings'; settings: Readonly<Settings> }
  | { screen: 'credits' }
  | { screen: 'upgrade'; cards: readonly UpgradeCard[]; level: number }
  | { screen: 'dead'; death: DeathInfo; autoMs: number }
  | { screen: 'ending'; stats: EndingStats };

export type UiSoundId = 'ui-move' | 'ui-confirm' | 'ui-back' | 'ui-open';

export interface UiCallbacks {
  onContinue(): void;
  onNewGame(): void;
  onResume(): void;
  onRestartRoom(): void;
  onQuit(): void;
  onPickUpgrade(id: string): void;
  onSkipDeath(): void;
  onOpenSettings(): void;
  onOpenCredits(): void;
  onBack(): void;
  onSettings(patch: Partial<Settings>): void;
  onExportTelemetry(): void;
  onSound(id: UiSoundId): void;
}

export interface Ui {
  show(model: ScreenModel): void;
  updateHud(view: WorldView, frameMs: number): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
  /** A new room or run: show its name and forget per-room HUD state. */
  enterRoom(name: string): void;
  dispose(): void;
}
