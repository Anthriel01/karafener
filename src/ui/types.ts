import type { Locale } from '../content/strings';
import type { SimEvent } from '../sim/contracts/events';
import type { RoomSeals, SealId } from '../sim/contracts/seals';
import type { WorldView } from '../sim/contracts/view';

/** Screens the UI can show. The app's screen machine uses the same names. */
export type ScreenName =
  | 'opening'
  | 'bossCard'
  | 'title'
  | 'playing'
  | 'upgrade' | 'paused' | 'dead' | 'ending' | 'settings' | 'credits';

export interface Settings {
  language: Locale;
  /** Words over watchmen's heads; their voices stay either way. */
  barks: boolean;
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
}

export interface RoomSealsModel {
  name: string;
  offered: readonly SealId[];
  earned: readonly SealId[];
}

/** What each screen needs to draw itself. */
export type ScreenModel =
  | { screen: 'title'; canContinue: boolean }
  | { screen: 'opening' }
  | { screen: 'bossCard'; id: string; name: string }
  | { screen: 'playing' }
  | { screen: 'paused'; roomName: string; cards: readonly UpgradeCard[]; seals: RoomSeals }
  | { screen: 'settings'; settings: Readonly<Settings> }
  | { screen: 'credits' }
  | { screen: 'upgrade'; cards: readonly UpgradeCard[] }
  | { screen: 'dead' }
  | { screen: 'ending'; stats: EndingStats; rooms: readonly RoomSealsModel[] };

export interface RoomInfo {
  /** Boss health left at the best earlier try, 0..1; a notch on the bar. */
  bossMark: number | null;
  /** Keys used at least once: their floor hints stay away. Read live. */
  usedKeys: ReadonlySet<string>;
}

/** One frame of the death moment; the renderer darkens the world itself. */
export interface DeathFrame {
  /** Opacity of the word. */
  word: number;
  /** Ink over everything, at the very end. */
  black: number;
}

export interface SpeechBubble {
  /** One per actor. */
  id: number;
  text: string;
  /** Screen point above the head. */
  x: number;
  y: number;
}

export type UiSoundId = 'ui-move' | 'ui-confirm' | 'ui-back' | 'ui-open';

export interface UiCallbacks {
  onContinue(): void;
  onNewGame(): void;
  onResume(): void;
  onRestartRoom(): void;
  onQuit(): void;
  onPickUpgrade(id: string): void;
  onSkipDeath(): void;
  onSkipCinematic(): void;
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
  enterRoom(name: string, info?: RoomInfo): void;
  updateDeath?(frame: DeathFrame): void;
  /** Time into the opening or the boss card. */
  updateCinematic?(ms: number): void;
  updateBarks?(bubbles: readonly SpeechBubble[]): void;
  dispose(): void;
}
