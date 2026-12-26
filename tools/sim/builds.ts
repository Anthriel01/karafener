/** Card builds a player can plausibly carry into a boss arena. */
import { content } from '../../src/content';
import type { Rng } from '../../src/core/rng';
import { FLOW } from './pacing';

/** A card waits until the room its rule first shows in lies behind (or is) the arena `at`. */
const offered = (from: string | undefined, at: string | undefined): boolean => {
  if (!from || !at) return true;
  const here = FLOW.indexOf(at);
  return here < 0 || FLOW.indexOf(from) <= here;
};

/** Level L owns L−1 cards; each pick is one of two random offers, so any legal mix is plausible. */
export function randomBuild(rng: Rng, level: number, at?: string): string[] {
  const owned: string[] = [];
  while (owned.length < level - 1) {
    const pool = content.upgrades
      .all()
      .filter((card) => offered(card.fromLevelId, at))
      .filter((card) => owned.filter((id) => id === card.id).length < card.maxStacks);
    owned.push(rng.pick(pool).id);
  }
  return owned;
}

/** From the per-card measurement: the best and worst against Kandilci. */
export const STRONG = ['sicak-el', 'karanlik-dis', 'genis-hazne', 'genis-hazne', 'kalin-cam', 'uzun-kol'];
export const WEAK = ['yankili-ok', 'son-nefes', 'sessiz-bicak', 'kuru-fitil', 'ince-taban', 'koz-soken'];
