/** Hayalî: the shadow bot (hayaliBot.ts). The finale is not a wick: the last one is phase three. */
import { HayaliBot } from '../hayaliBot';
import type { BossMind } from '../mindTypes';

const mind: BossMind = {
  boss: 'hayali',
  level: 'perde-sahnesi',
  arrival: 12,
  lastWick: 2,
  goals: { median: [4, 6] },
  exploits: [],
  references: [],
  create: (c) => new HayaliBot(c.level, c.content, c.memory, c.seed),
};

export default mind;
