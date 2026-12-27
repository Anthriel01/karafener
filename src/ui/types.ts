import type { CosmeticSlot } from '../content/cosmetics';
import type { DifficultyId, ShiftId } from '../content/modifiers';
import type { Locale } from '../content/strings';
import type { SimEvent } from '../sim/contracts/events';
import type { RoomSeals, SealId } from '../sim/contracts/seals';
import type { WorldView } from '../sim/contracts/view';

/** Screens the UI can show. The app's screen machine uses the same names. */
export type ScreenName =
  | 'opening'
  | 'bossCard'
  | 'zone'
  | 'shades'
  | 'hideout'
  | 'daily'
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
  difficulty: DifficultyId;
}

/** What the player is holding: decides which keys are named on screen. */
export type InputDevice = 'keys' | 'pad';
/** A menu step from a gamepad (the keyboard goes through the DOM). */
export type PadAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

export type LedgerTab = 'names' | 'looks' | 'seals' | 'shifts';

export interface LookModel {
  id: string;
  slot: CosmeticSlot;
  color: number;
  owned: boolean;
  worn: boolean;
  /** How it is earned. */
  deed: string;
}

export interface LedgerModel {
  tabs: readonly LedgerTab[];
  /** The page to open on; otherwise the one last read. */
  tab?: LedgerTab;
  /** The wall: a name, or `null` where it has not been found yet. */
  names: readonly (string | null)[];
  looks: readonly LookModel[];
  chests: number;
  /** Looks a chest can still give: each at 1 in this many. */
  pool: number;
  /** The look the last chest gave. */
  drawn: string | null;
  rooms: readonly RoomSealsModel[];
  shifts: readonly { id: ShiftId; on: boolean }[];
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
  /** Conditions the room has been finished under. */
  marks?: readonly ShiftId[];
}

/** What each screen needs to draw itself. */
export type ScreenModel =
  | { screen: 'title'; canContinue: boolean; finished?: boolean; daily?: boolean }
  | { screen: 'opening' }
  | { screen: 'bossCard'; id: string; name: string }
  | { screen: 'zone'; art: string; name: string }
  | { screen: 'shades' }
  | ({ screen: 'hideout' } & LedgerModel)
  | { screen: 'daily'; room: string; shifts: readonly ShiftId[]; line: string | null }
  | { screen: 'playing' }
  | { screen: 'paused'; roomName: string; cards: readonly UpgradeCard[]; seals: RoomSeals; device?: InputDevice; hideout?: boolean }
  | { screen: 'settings'; settings: Readonly<Settings> }
  | { screen: 'credits' }
  | { screen: 'upgrade'; cards: readonly UpgradeCard[] }
  | { screen: 'dead' }
  /** `picture`: the true ending's painting stands alone before anything is read. */
  | { screen: 'ending'; stats: EndingStats; rooms: readonly RoomSealsModel[]; newNight?: boolean; picture?: boolean };

/** A key hint for what the hero stands next to (a station of the hideout). */
export interface KeyAction {
  key: string;
  label: string;
}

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
  onOpenPages(): void;
  onOpenHideout(): void;
  onWear(slot: CosmeticSlot, id: string | null): void;
  onOpenChest(): void;
  onShift(id: ShiftId, on: boolean): void;
  onDaily(): void;
  onStartDaily(): void;
  onCopyDaily(): void;
  onNewNight(): void;
}

export interface LoadingView {
  /** 0..100. */
  percent: number;
  part: 'sounds' | 'characters' | 'city';
  failed: boolean;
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
  setDevice?(device: InputDevice): void;
  /** The thing within reach, or `null`. */
  setAction?(action: KeyAction | null): void;
  /** The colour of the lantern's glass in the corner; `null` for the plain one. */
  setGlass?(color: number | null): void;
  /** The last scene: everything in the HUD stands down but a key hint. */
  setFinale?(on: boolean): void;
  /** A short light, like a name lighting on the wall, at a point of the page. */
  glint?(x: number, y: number): void;
  pad?(action: PadAction): void;
  /** The title menu waits: nothing can be started before the files are in. */
  hold?(held: boolean): void;
  /** The lantern that fills while files arrive; `null` takes it away. */
  loading?(view: LoadingView | null, retry: () => void): void;
  dispose(): void;
}
