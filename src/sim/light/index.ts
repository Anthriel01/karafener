/** Owner: engineer A. Skeleton: the field stays all dark; bands already honour floors and the lantern. */
import type { Balance } from '../contracts/balance';
import type { LevelDef } from '../contracts/level';
import type { LightService } from '../contracts/services';
import type { System } from '../contracts/system';
import type { LightBand } from '../contracts/types';
import { LightField } from './LightField';

export function createLightService(level: LevelDef, balance: Balance): LightService {
  const field = new LightField(level.size, balance.light);
  return {
    field,
    refresh: () => {},
    footprint: () => [],
  };
}

export function createLightSystem(): System {
  return {
    id: 'light',
    update(world) {
      world.services.light.refresh(world);
      const player = world.player;
      player.lanternExposed = player.embers >= player.stats.lanternRevealThreshold;
      player.band = Math.max(world.light.bandAt(player.pos), player.bandFloor, player.lanternExposed ? 1 : 0) as LightBand;
      for (const actor of world.actors) actor.band = world.light.bandAt(actor.pos);
    },
  };
}
