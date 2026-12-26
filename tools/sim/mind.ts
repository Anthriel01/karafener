/**
 * The human model, and all of its assumptions (docs/council/opus.md §3). Bots are not people:
 * these numbers are what the balance is conditional on.
 */
import { createRng, type Rng } from '../../src/core/rng';

export type ProfileId = 'novice' | 'average' | 'expert';

export interface SkillProfile {
  id: ProfileId;
  /** From the start of a telegraph to the first useful input. */
  reactionMs: number;
  /** Multiplies the learning curve's hit probability. */
  hitFactor: number;
  /** Standard deviation of the arrow aim, radians. */
  aimError: number;
  /** Chance per decision of a poor choice (hesitating, swinging at a lit boss). */
  noise: number;
  /** Chance of carrying on with an attack into a telegraph already noticed. */
  greed: number;
  /** Mends when hp is at or under this. */
  mendBelow: number;
  /** Time from deciding to take a light until the key comes up. */
  aimMs: number;
}

export const PROFILES: Record<ProfileId, SkillProfile> = {
  novice: { id: 'novice', reactionMs: 350, hitFactor: 1.3, aimError: 0.11, noise: 0.16, greed: 0.35, mendBelow: 60, aimMs: 420 },
  average: { id: 'average', reactionMs: 270, hitFactor: 1, aimError: 0.065, noise: 0.08, greed: 0.18, mendBelow: 70, aimMs: 300 },
  expert: { id: 'expert', reactionMs: 200, hitFactor: 0.75, aimError: 0.03, noise: 0.03, greed: 0.07, mendBelow: 75, aimMs: 220 },
};

/** h(k) = floor + span·e^(−k/tau): chance of being hit by an attack after k boss attacks seen. */
export const LEARNING = {
  floor: 0.13,
  span: 0.33,
  tau: 65,
  /** k counts per attack id (task brief); each id is roughly a sixth of what is seen. */
  idWeight: 6,
  /** Spread of talent between players (log-normal sigma). */
  sigma: 0.25,
};

export function gaussian(rng: Rng): number {
  const a = Math.max(1e-9, rng.next());
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * rng.next());
}

/** One player's memory. It survives their deaths, like a human's. */
export interface Memory {
  profile: SkillProfile;
  /** Personal multiplier on the hit probability. */
  talent: number;
  /** Times each boss attack has been seen. */
  seen: Map<string, number>;
  /** Scales the whole learning curve; 1 is the assumption, 0.8/1.2 the sensitivity runs. */
  curve: number;
}

export function createMemory(profile: SkillProfile, seed: number, curve = 1): Memory {
  const rng = createRng(seed ^ 0x5eed);
  return { profile, talent: Math.exp(LEARNING.sigma * gaussian(rng)), seen: new Map(), curve };
}

export function hitChance(memory: Memory, attackId: string): number {
  const k = (memory.seen.get(attackId) ?? 0) * LEARNING.idWeight;
  const h = LEARNING.floor + LEARNING.span * Math.exp(-k / LEARNING.tau);
  return Math.min(0.9, h * memory.profile.hitFactor * memory.talent * memory.curve);
}
