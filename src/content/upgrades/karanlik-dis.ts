import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'karanlik-dis',
  ...upgradeStrings.karanlikDis,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('dark-bite');
  },
};

export default card;
