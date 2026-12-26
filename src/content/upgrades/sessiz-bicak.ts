import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'sessiz-bicak',
  ...upgradeStrings.sessizBicak,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('silent-takedown');
  },
};

export default card;
