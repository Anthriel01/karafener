import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'kis-nefesi',
  ...upgradeStrings.kisNefesi,
  maxStacks: 1,
  fromLevelId: 'dokum-avlu',
  apply(stats) {
    stats.traits.push('kis-nefesi');
  },
};

export default card;
