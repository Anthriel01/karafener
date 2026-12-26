/** One attempt at a boss: a fresh simulation, the carried profile, and a ledger of what happened. */
import { content } from '../../src/content';
import { modifiersFor, type DifficultyId } from '../../src/content/modifiers';
import { createSimulation } from '../../src/sim';
import type { ContentIndex } from '../../src/sim/contracts/content';
import type { PlayerProfile } from '../../src/sim/contracts/profile';
import { PLAYER_ID, TICK_RATE } from '../../src/sim/contracts/types';
import type { Memory } from './mind';
import type { BossMind } from './mindTypes';
import type { Style } from './style';

export interface Attempt {
  won: boolean;
  seconds: number;
  /** Hits taken and damage by attack id. */
  hits: Record<string, number>;
  damage: Record<string, number>;
  /** Times each boss attack was started. */
  thrown: Record<string, number>;
  mends: number;
  echoes: number;
  phase: number;
  bossHp: number;
  /** Damage dealt, by dagger and by arrow. */
  dealt: { dagger: number; arrow: number };
  timedOut: boolean;
}

export interface FightOptions {
  mind: BossMind;
  memory: Memory;
  style: Style;
  profile: PlayerProfile;
  seed: number;
  content?: ContentIndex;
  maxSeconds?: number;
  /** Default: Gece, the shipped numbers. */
  difficulty?: DifficultyId;
}

const bump = (bag: Record<string, number>, key: string, by = 1): void => void (bag[key] = (bag[key] ?? 0) + by);

export function fight(options: FightOptions): Attempt & { profile: PlayerProfile } {
  const index = options.content ?? content;
  const { mind, memory, style } = options;
  const level = index.levels.get(mind.level);
  const modifiers = modifiersFor(options.difficulty ?? 'gece', []);
  const sim = createSimulation({ level, seed: options.seed, profile: options.profile, content: index, modifiers });
  const bot = mind.create({ level, content: index, memory, style, seed: options.seed ^ 0x0b07 });
  const out: Attempt = {
    won: false,
    seconds: 0,
    hits: {},
    damage: {},
    thrown: {},
    mends: 0,
    echoes: 0,
    phase: 0,
    bossHp: 0,
    dealt: { dagger: 0, arrow: 0 },
    timedOut: false,
  };
  const view = sim.view;
  const boss = view.actors.find((a) => a.isBoss);
  if (!boss) throw new Error(`${mind.level} has no boss`);
  const limit = (options.maxSeconds ?? 360) * TICK_RATE;
  let tick = 0;
  for (; tick < limit && boss.alive && view.player.alive; tick++) {
    sim.step(bot.step(view));
    const events = sim.drainEvents();
    bot.hear?.(events, view);
    for (const event of events) {
      if (event.type === 'attack:started' && event.actorId === boss.id) bump(out.thrown, event.attackId);
      else if (event.type === 'mend:done') out.mends++;
      else if (event.type === 'echo:claimed') out.echoes++;
      else if (event.type === 'boss:phase') out.phase = event.phase;
      else if (event.type !== 'hit') continue;
      else if (event.targetId === PLAYER_ID) {
        bump(out.hits, event.attackId);
        bump(out.damage, event.attackId, event.damage);
      } else if (event.targetId === boss.id && event.sourceId === PLAYER_ID) {
        out.dealt[event.attackId.startsWith('dagger') ? 'dagger' : 'arrow'] += event.damage;
      }
    }
  }
  out.won = !boss.alive;
  out.timedOut = boss.alive && view.player.alive;
  out.seconds = tick / TICK_RATE;
  out.bossHp = boss.hp;
  return { ...out, profile: sim.snapshotProfile() };
}
