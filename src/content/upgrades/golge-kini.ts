import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'golge-kini',
  ...upgradeStrings.golgeKini,
  maxStacks: 1,
  apply(stats) {
    stats.echoMendBonus += 1;
  },
};

export default card;
