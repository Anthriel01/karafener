import type { ScreenModel } from '../types';

export interface Screen {
  element: HTMLElement;
  /** Screen-specific keys; `true` means handled. */
  onKey?(event: KeyboardEvent): boolean;
  dispose?(): void;
}

export type ModelOf<K extends ScreenModel['screen']> = Extract<ScreenModel, { screen: K }>;
