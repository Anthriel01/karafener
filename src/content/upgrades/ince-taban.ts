import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'ince-taban',
  ...upgradeStrings.inceTaban,
  maxStacks: 1,
  apply(stats) {
    stats.sneakSpeed *= 1.2;
  },
};

export default card;
