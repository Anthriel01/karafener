/**
 * The contract of a boss's "mind file" (`minds/<boss>.ts`): everything the report needs to know about
 * a boss. Adding a boss to `npm run sim` is adding one such file.
 */
import type { ContentIndex } from '../../src/sim/contracts/content';
import type { SimEvent } from '../../src/sim/contracts/events';
import type { PlayerCommand } from '../../src/sim/contracts/input';
import type { LevelDef } from '../../src/sim/contracts/level';
import type { WorldView } from '../../src/sim/contracts/view';
import type { Memory } from './mind';
import type { Style } from './style';

export interface Bot {
  step(view: WorldView): PlayerCommand;
  /** What happened this tick, for bots that go by ear. */
  hear?(events: readonly SimEvent[], view: WorldView): void;
}

export interface MindContext {
  level: LevelDef;
  content: ContentIndex;
  memory: Memory;
  style: Style;
  seed: number;
}

export interface BossMind {
  /** Id in `content.bosses`. */
  boss: string;
  /** Arena level id. */
  level: string;
  /** Player level on arrival: this or one more, half of the players each. */
  arrival: number;
  /** First phase index that counts as the last wick; default: the boss's last phase. */
  lastWick?: number;
  /** Degenerate styles that must not win. Empty while the bot knows only one way to play. */
  exploits: readonly Style[];
  /** Ordinary styles shown beside the exploits for scale. */
  references: readonly Style[];
  create(context: MindContext): Bot;
}
