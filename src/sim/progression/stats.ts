/** Player numbers = balance defaults + every owned upgrade, applied in the order taken. */
import type { ContentIndex } from '../contracts/content';
import type { PlayerStats } from '../contracts/profile';
import type { PlayerState } from '../contracts/state';

export function buildStats(content: ContentIndex, upgrades: readonly string[]): PlayerStats {
  const { player, perception, dash, lantern, arrow, mend } = content.balance;
  const stats: PlayerStats = {
    maxHp: player.maxHp,
    runSpeed: player.runSpeed,
    sneakSpeed: player.sneakSpeed,
    sneakDetectionMultiplier: perception.sneakMultiplier,
    staminaMax: dash.staminaMax,
    staminaRegenPerSec: dash.staminaRegenPerSec,
    dashStaminaCost: dash.staminaCost,
    dashDistance: dash.distance,
    dashDarkDistance: dash.darkDistance,
    dashIframeMs: dash.iframeMs,
    emberCap: lantern.emberCap,
    lanternRevealThreshold: lantern.revealThreshold,
    emberPerLamp: lantern.emberPerLamp,
    absorbRange: lantern.absorbRange,
    arrowMinDamage: arrow.minDamage,
    arrowMaxDamage: arrow.maxDamage,
    arrowDrawMs: arrow.drawMs,
    arrowEmberCost: arrow.emberCost,
    arrowLightMs: arrow.lightMs,
    arrowLightRadius: arrow.lightRadius,
    daggerDamageMultiplier: 1,
    mendHeal: mend.heal,
    mendEmberCost: mend.emberCost,
    mendHoldMs: mend.holdMs,
    mendChargesPerRest: mend.chargesPerRest,
    curtainNoiseMultiplier: 1,
    ropeNoiseMultiplier: 1,
    handlampEmberBonus: 0,
    echoMendBonus: 0,
    traits: [],
  };
  // Ids from an old save that no longer exist are ignored.
  for (const id of upgrades) if (content.upgrades.has(id)) content.upgrades.get(id).apply(stats);
  return stats;
}

/** Writes new stats onto the player, keeping gains from raised maxima. */
export function applyStats(player: PlayerState, stats: PlayerStats): void {
  player.hp = Math.min(stats.maxHp, player.hp + Math.max(0, stats.maxHp - player.maxHp));
  player.stats = stats;
  player.maxHp = stats.maxHp;
  player.emberCap = stats.emberCap;
  player.staminaMax = stats.staminaMax;
  player.mendChargesMax = stats.mendChargesPerRest;
}
