import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'yankili-ok',
  ...upgradeStrings.yankiliOk,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('echo-arrow');
  },
};

export default card;
