import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'ince-is',
  ...upgradeStrings.inceIs,
  maxStacks: 1,
  fromLevelId: 'dokum-avlu',
  apply(stats) {
    stats.traits.push('ince-is');
  },
};

export default card;
