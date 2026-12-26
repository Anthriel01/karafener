import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'genis-hazne',
  ...upgradeStrings.genisHazne,
  maxStacks: 2,
  apply(stats) {
    stats.emberCap += 1;
  },
};

export default card;
