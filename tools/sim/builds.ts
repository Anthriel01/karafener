/** Card builds a player can plausibly carry into the Yağhane. */
import { content } from '../../src/content';
import type { Rng } from '../../src/core/rng';

/** Level L owns L−1 cards; each pick is one of two random offers, so any legal mix is plausible. */
export function randomBuild(rng: Rng, level: number): string[] {
  const owned: string[] = [];
  while (owned.length < level - 1) {
    const pool = content.upgrades
      .all()
      .filter((card) => owned.filter((id) => id === card.id).length < card.maxStacks);
    owned.push(rng.pick(pool).id);
  }
  return owned;
}

/** From the per-card measurement (`npm run sim -- --cards`): the best and worst against the boss. */
export const STRONG = ['sicak-el', 'karanlik-dis', 'genis-hazne', 'genis-hazne', 'kalin-cam', 'uzun-kol'];
export const WEAK = ['yankili-ok', 'son-nefes', 'sessiz-bicak', 'kuru-fitil', 'ince-taban', 'koz-soken'];
