import type { SealId } from './seals';
import type { Vec2 } from './types';

export interface EchoRecord {
  id: string;
  levelId: string;
  pos: Vec2;
  embers: number;
  mendCharges: number;
}

/** No run gets this far; it only keeps a damaged save from looping the level-up maths. */
export const MAX_LEVEL = 200;

/** Progress that survives death and page reloads. Must stay plain JSON. */
export interface PlayerProfile {
  level: number;
  /** XP towards the next level. */
  xp: number;
  /** Upgrade ids, one entry per stack, in the order taken. */
  upgrades: string[];
  /** One-time XP claim ids already paid out. */
  claimedXp: string[];
  shortcuts: string[];
  secrets: string[];
  checkpoint: { levelId: string; checkpointId: string } | null;
  echoes: EchoRecord[];
  deaths: number;
  completed: boolean;
  /** Shadow seals earned, by level id (see sim/progression/seals). */
  seals: Record<string, SealId[]>;
  /** By level id: the boss health fraction left at the best try so far; removed on victory. */
  bossBest: Record<string, number>;
  /** The card offer still open, so a reload shows the same cards. */
  pendingUpgradeChoices: string[];
}

/**
 * Every player number an upgrade may modify. Built from `content.balance` and then passed through
 * each owned upgrade's `apply`. Distances in metres, durations in ms.
 */
export interface PlayerStats {
  maxHp: number;
  runSpeed: number; // m/s
  sneakSpeed: number; // m/s
  /** Multiplies enemy detection speed while sneaking. */
  sneakDetectionMultiplier: number;
  staminaMax: number;
  staminaRegenPerSec: number;
  dashStaminaCost: number;
  dashDistance: number;
  /** Shadow step distance when starting in darkness. */
  dashDarkDistance: number;
  dashIframeMs: number;
  emberCap: number;
  /** Carrying this many embers or more makes darkness count as twilight. */
  lanternRevealThreshold: number;
  emberPerLamp: number;
  absorbRange: number;
  arrowMinDamage: number;
  arrowMaxDamage: number;
  /** Time to full draw. */
  arrowDrawMs: number;
  arrowEmberCost: number;
  arrowLightMs: number;
  arrowLightRadius: number;
  daggerDamageMultiplier: number;
  mendHeal: number;
  mendEmberCost: number;
  mendHoldMs: number;
  mendChargesPerRest: number;
  /** Noise of a curtain the player tears; 0 is silent. */
  curtainNoiseMultiplier: number;
  /** Noise of a lamp the player cuts down. */
  ropeNoiseMultiplier: number;
  /** Extra ember from a swallowed hand lamp. */
  handlampEmberBonus: number;
  /** Extra mend charge from a death shadow. */
  echoMendBonus: number;
  /** Behaviour flags granted by cards, e.g. "silent-takedown". Systems test for the flag they implement. */
  traits: string[];
}
