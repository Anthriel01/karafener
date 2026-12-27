import type { PlayerProfile } from '../contracts/profile';
import { shortcutKey } from '../contracts/shortcuts';
import type { ProgressionService } from '../contracts/services';
import { canTake, offerCards } from './awards';
import { recordOf } from './record';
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
  seals: {},
  bossBest: {},
  pendingUpgradeChoices: [],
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
      // A choice left open by a reload or a room change is the same choice, not a new roll.
      const open = profile.pendingUpgradeChoices.filter((id) => canTake(world, id));
      if (open.length > 0 && player.level - 1 > player.upgrades.length) player.pendingUpgradeChoices = open;
      else offerCards(world);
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
      offerCards(world);
    },
    snapshotProfile(world) {
      const record = recordOf(world);
      return structuredClone({
        ...world.profile,
        level: world.player.level,
        xp: world.player.xp,
        upgrades: [...world.player.upgrades],
        pendingUpgradeChoices: [...world.player.pendingUpgradeChoices],
        claimedXp: [...record.claimed],
        shortcuts: [...new Set([...world.profile.shortcuts, ...world.state.get(shortcutKey).opened])],
        secrets: [...record.secrets],
        echoes: record.echoes,
        checkpoint: record.checkpoint,
        deaths: record.deaths,
        completed: record.completed,
        seals: record.seals,
        bossBest: record.bossBest,
      });
    },
  };
}
