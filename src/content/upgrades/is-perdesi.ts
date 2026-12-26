import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'is-perdesi',
  ...upgradeStrings.isPerdesi,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('shade-step');
  },
};

export default card;
