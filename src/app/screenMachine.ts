/** Owner: engineer D. Which screen is up, and which transitions are legal. */
import type { ScreenName } from '../ui/types';

export type ScreenState = ScreenName;

const TRANSITIONS: Readonly<Record<ScreenState, readonly ScreenState[]>> = {
  title: ['playing'],
  playing: ['paused', 'upgrade', 'dead', 'ending', 'title'],
  paused: ['playing', 'title'],
  upgrade: ['playing', 'title'],
  dead: ['playing', 'title'],
  ending: ['title'],
};

export interface ScreenMachine {
  readonly current: ScreenState;
  /** Returns false (and changes nothing) for an illegal transition. */
  go(next: ScreenState): boolean;
}

export function createScreenMachine(
  onEnter: (next: ScreenState, previous: ScreenState) => void,
  initial: ScreenState = 'title',
): ScreenMachine {
  let current = initial;
  return {
    get current() {
      return current;
    },
    go(next) {
      if (!TRANSITIONS[current].includes(next)) return false;
      const previous = current;
      current = next;
      onEnter(next, previous);
      return true;
    },
  };
}
