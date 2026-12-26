/** One player against one boss: attempts until the first win, memory and death shadows carried over. */
import type { DifficultyId } from '../../src/content/modifiers';
import { createRng } from '../../src/core/rng';
import type { ContentIndex } from '../../src/sim/contracts/content';
import type { PlayerProfile } from '../../src/sim/contracts/profile';
import { createProfile } from '../../src/sim/progression';
import { randomBuild } from './builds';
import { fight, type Attempt } from './fight';
import { createMemory, PROFILES, type ProfileId } from './mind';
import type { BossMind } from './mindTypes';
import { BALANCED } from './style';

export const MAX_ATTEMPTS = 25;

export interface CareerSpec {
  profile: ProfileId;
  seed: number;
  /** Multiplies the hit probability of the learning curve. */
  curve?: number;
  /** Fixed card build; random when absent. */
  build?: readonly string[];
  noShadows?: boolean;
  difficulty?: DifficultyId;
}

export interface Career {
  attempts: Attempt[];
  /** Attempts needed for the first win; MAX_ATTEMPTS + 1 when it never came. */
  needed: number;
}

export function entryProfile(mind: BossMind, seed: number, build?: readonly string[]): PlayerProfile {
  const rng = createRng(seed ^ 0xb111d);
  const level = build ? build.length + 1 : mind.arrival + (rng.next() < 0.5 ? 0 : 1);
  const upgrades = build ? [...build] : randomBuild(rng, level, mind.level);
  return { ...createProfile(), level, upgrades };
}

export function career(mind: BossMind, spec: CareerSpec, content: ContentIndex): Career {
  const memory = createMemory(PROFILES[spec.profile], spec.seed, spec.curve ?? 1);
  const seeds = createRng(spec.seed);
  let profile = entryProfile(mind, spec.seed, spec.build);
  const attempts: Attempt[] = [];
  while (attempts.length < MAX_ATTEMPTS) {
    const { profile: after, ...attempt } = fight({
      mind,
      memory,
      style: BALANCED,
      profile,
      seed: seeds.int(1_000_000_000),
      content,
      difficulty: spec.difficulty,
    });
    attempts.push(attempt);
    if (attempt.won) return { attempts, needed: attempts.length };
    profile = spec.noShadows ? { ...after, echoes: [] } : after;
  }
  return { attempts, needed: MAX_ATTEMPTS + 1 };
}

export interface ExploitSpec {
  style: string;
  profile: ProfileId;
  seed: number;
  attempts: number;
}

/** A practised player who insists on one trick. Practised: every attack seen often already. */
export function exploit(mind: BossMind, spec: ExploitSpec, content: ContentIndex): Attempt[] {
  const style = [...mind.exploits, ...mind.references].find((s) => s.id === spec.style);
  if (!style) throw new Error(`unknown style ${spec.style} for ${mind.boss}`);
  const memory = createMemory(PROFILES[spec.profile], spec.seed);
  for (const def of content.attacks.all()) memory.seen.set(def.id, 12);
  const seeds = createRng(spec.seed);
  let profile = entryProfile(mind, spec.seed);
  const out: Attempt[] = [];
  for (let i = 0; i < spec.attempts; i++) {
    const { profile: after, ...attempt } = fight({
      mind,
      memory,
      style,
      profile,
      seed: seeds.int(1_000_000_000),
      content,
    });
    out.push(attempt);
    profile = after;
  }
  return out;
}
