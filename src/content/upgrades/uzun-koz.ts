import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'uzun-koz',
  ...upgradeStrings.uzunKoz,
  maxStacks: 1,
  apply(stats) {
    stats.arrowLightMs += 3000;
    stats.arrowLightRadius += 0.5;
  },
};

export default card;
