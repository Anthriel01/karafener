import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'kuru-fitil',
  ...upgradeStrings.kuruFitil,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('dry-wick');
  },
};

export default card;
