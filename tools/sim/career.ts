/** One player against the boss: attempts until the first win, memory and death shadows carried over. */
import { createRng } from '../../src/core/rng';
import type { ContentIndex } from '../../src/sim/contracts/content';
import type { PlayerProfile } from '../../src/sim/contracts/profile';
import { createProfile } from '../../src/sim/progression';
import { randomBuild } from './builds';
import { fight, type Attempt } from './fight';
import { createMemory, PROFILES, type ProfileId } from './mind';
import { BALANCED, EXPLOITS, REFERENCES } from './style';

export const MAX_ATTEMPTS = 25;

export interface CareerSpec {
  profile: ProfileId;
  seed: number;
  /** Multiplies the hit probability of the learning curve. */
  curve?: number;
  /** Fixed card build; random (level 6 or 7) when absent. */
  build?: readonly string[];
  noShadows?: boolean;
}

export interface Career {
  attempts: Attempt[];
  /** Attempts needed for the first win; MAX_ATTEMPTS + 1 when it never came. */
  needed: number;
}

export function entryProfile(seed: number, build?: readonly string[]): PlayerProfile {
  const rng = createRng(seed ^ 0xb111d);
  const level = build ? build.length + 1 : rng.next() < 0.5 ? 6 : 7;
  return { ...createProfile(), level, upgrades: build ? [...build] : randomBuild(rng, level) };
}

export function career(spec: CareerSpec, content: ContentIndex): Career {
  const memory = createMemory(PROFILES[spec.profile], spec.seed, spec.curve ?? 1);
  const seeds = createRng(spec.seed);
  let profile = entryProfile(spec.seed, spec.build);
  const attempts: Attempt[] = [];
  while (attempts.length < MAX_ATTEMPTS) {
    const { profile: after, ...attempt } = fight({
      memory,
      style: BALANCED,
      profile,
      seed: seeds.int(1_000_000_000),
      content,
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
export function exploit(spec: ExploitSpec, content: ContentIndex): Attempt[] {
  const style = [...EXPLOITS, ...REFERENCES].find((s) => s.id === spec.style);
  if (!style) throw new Error(`unknown exploit style ${spec.style}`);
  const memory = createMemory(PROFILES[spec.profile], spec.seed);
  for (const def of content.attacks.all()) memory.seen.set(def.id, 12);
  const seeds = createRng(spec.seed);
  let profile = entryProfile(spec.seed);
  const out: Attempt[] = [];
  for (let i = 0; i < spec.attempts; i++) {
    const { profile: after, ...attempt } = fight({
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
