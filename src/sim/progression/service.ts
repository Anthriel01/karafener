import type { PlayerProfile } from '../contracts/profile';
import type { ProgressionService } from '../contracts/services';
import { applyStats, buildStats } from './stats';
import { xpToNext } from './xp';

export const createProfile = (): PlayerProfile => ({
  level: 1,
  xp: 0,
  upgrades: [],
  claimedXp: [],
  shortcuts: [],
  secrets: [],
  checkpoint: null,
  echoes: [],
  deaths: 0,
  completed: false,
});

export function createProgressionService(): ProgressionService {
  return {
    buildStats,
    initPlayer(world) {
      const { player, profile } = world;
      player.level = profile.level;
      player.xp = profile.xp;
      player.xpToNext = xpToNext(profile.level, world.balance.progression);
      player.upgrades = [...profile.upgrades];
      player.mendCharges = player.stats.mendChargesPerRest;
    },
    applyUpgrade(world, upgradeId) {
      const def = world.content.upgrades.get(upgradeId);
      const player = world.player;
      if (player.upgrades.filter((id) => id === upgradeId).length >= def.maxStacks) {
        throw new Error(`Upgrade "${upgradeId}" is already at max stacks (${def.maxStacks})`);
      }
      player.upgrades.push(upgradeId);
      player.pendingUpgradeChoices = [];
      applyStats(player, buildStats(world.content, player.upgrades));
    },
    snapshotProfile(world) {
      return {
        ...structuredClone(world.profile),
        level: world.player.level,
        xp: world.player.xp,
        upgrades: [...world.player.upgrades],
      };
    },
  };
}
