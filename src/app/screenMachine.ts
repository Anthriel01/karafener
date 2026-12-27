/** Owner: engineer D. Which screen is up, which transitions are legal, and where "back" leads. */
import { BOSS_CARD_MS, OPENING, ZONE_MS } from '../content/cinematics';
import type { ScreenName } from '../ui/types';

export type ScreenState = ScreenName;

const TRANSITIONS: Readonly<Record<ScreenState, readonly ScreenState[]>> = {
  title: ['opening', 'playing', 'settings', 'credits', 'hideout', 'daily'],
  opening: ['playing'],
  bossCard: ['playing'],
  zone: ['playing'],
  shades: ['playing', 'title'],
  playing: ['bossCard', 'zone', 'shades', 'hideout', 'daily', 'paused', 'upgrade', 'dead', 'ending', 'title'],
  paused: ['playing', 'settings', 'hideout', 'title'],
  upgrade: ['playing', 'ending', 'title'],
  dead: ['playing', 'title'],
  ending: ['title', 'credits', 'playing'],
  daily: ['playing', 'title'],
  hideout: [],
  settings: ['credits'],
  credits: [],
};

/** Screens that open on top of another one and return to it. */
const OVERLAYS: ReadonlySet<ScreenState> = new Set<ScreenState>(['settings', 'credits', 'hideout']);

/** Screens that hold the game for a moment and then give way to the room. */
export const TIMED: Partial<Record<ScreenState, number>> = { opening: OPENING.totalMs, bossCard: BOSS_CARD_MS, zone: ZONE_MS };
/** Overlays and pictures keep the music of what is behind them. */
export const KEEPS_MUSIC: ReadonlySet<ScreenState> = new Set<ScreenState>([
  'settings', 'credits', 'hideout', 'opening', 'bossCard', 'zone', 'shades', 'daily',
]);

export interface ScreenMachine {
  readonly current: ScreenState;
  /** Returns false (and changes nothing) for an illegal transition. */
  go(next: ScreenState): boolean;
  /** Leaves an overlay. Returns false when not on one. */
  back(): boolean;
}

export function createScreenMachine(
  onEnter: (next: ScreenState, previous: ScreenState) => void,
  initial: ScreenState = 'title',
): ScreenMachine {
  let current = initial;
  const under: ScreenState[] = [];
  const enter = (next: ScreenState) => {
    const previous = current;
    current = next;
    onEnter(next, previous);
  };
  return {
    get current() {
      return current;
    },
    go(next) {
      if (!TRANSITIONS[current].includes(next)) return false;
      if (OVERLAYS.has(next)) under.push(current);
      else under.length = 0;
      enter(next);
      return true;
    },
    back() {
      const previous = under.pop();
      if (previous === undefined) return false;
      enter(previous);
      return true;
    },
  };
}
