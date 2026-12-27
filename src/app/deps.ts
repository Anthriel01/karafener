/** What the game is built from: every module it drives is handed in. */
import type { AudioEngine } from '../audio';
import type { InputSource } from '../input';
import type { GameRenderer } from '../render';
import type { Settings, Ui } from '../ui';
import type { RoomGate } from './loading';
import type { SessionDeps } from './session';

export interface GameDeps extends SessionDeps {
  renderer: GameRenderer;
  audio: AudioEngine;
  ui: Ui;
  input: InputSource;
  /** Hands a text file to the player. */
  download(fileName: string, text: string): void;
  /** Puts text on the clipboard. */
  copy?(text: string): void;
  /** Lets the page follow settings (CSS hooks, document language). */
  applyDocument?(settings: Readonly<Settings>): void;
  /** Size of the page; without it no words hang over actors. */
  viewport?(): { width: number; height: number };
  today?(): Date;
  /** Files of the rooms that are not in yet; without it everything is at hand. */
  loading?: RoomGate;
}
