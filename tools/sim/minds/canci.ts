/** Çancı: the ear bot (canciBot.ts). It knows one way to play, so there are no styles to compare. */
import { CanciBot } from '../canciBot';
import type { BossMind } from '../mindTypes';

const mind: BossMind = {
  boss: 'canci',
  level: 'canhane',
  arrival: 11,
  exploits: [],
  references: [],
  create: (c) => new CanciBot(c.level, c.content, c.memory, c.seed),
};

export default mind;
