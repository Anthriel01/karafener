import type { Vec2 } from './types';

export interface EchoRecord {
  id: string;
  levelId: string;
  pos: Vec2;
  embers: number;
  mendCharges: number;
}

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
  /** Behaviour flags granted by cards, e.g. "silent-takedown". Systems test for the flag they implement. */
  traits: string[];
}
