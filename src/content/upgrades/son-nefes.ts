import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'son-nefes',
  ...upgradeStrings.sonNefes,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('last-breath');
  },
};

export default card;
