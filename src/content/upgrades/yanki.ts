import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'yanki',
  ...upgradeStrings.yanki,
  maxStacks: 1,
  fromLevelId: 'dokum-avlu',
  apply(stats) {
    stats.traits.push('yanki');
  },
};

export default card;
