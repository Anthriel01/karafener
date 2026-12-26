import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'uzun-kol',
  ...upgradeStrings.uzunKol,
  maxStacks: 2,
  apply(stats) {
    stats.absorbRange += 1;
  },
};

export default card;
