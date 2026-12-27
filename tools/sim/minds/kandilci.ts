/** Kandilci: the light bot. Its lesson is to swallow what he lights and cut him in the dark. */
import { BossBot } from '../bossBot';
import type { BossMind } from '../mindTypes';
import { EXPLOITS, REFERENCES } from '../style';

const mind: BossMind = {
  boss: 'kandilci',
  level: 'yaghane',
  arrival: 6,
  goals: { lastWick: 0.35, novice: true },
  exploits: EXPLOITS,
  references: REFERENCES,
  create: (c) => new BossBot(c.level, c.content, c.memory, c.style, c.seed),
};

export default mind;
