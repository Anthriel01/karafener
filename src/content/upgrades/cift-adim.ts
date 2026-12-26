import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'cift-adim',
  ...upgradeStrings.ciftAdim,
  maxStacks: 1,
  apply(stats) {
    stats.dashStaminaCost -= 10;
  },
};

export default card;
