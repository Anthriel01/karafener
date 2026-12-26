import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'sicak-el',
  ...upgradeStrings.sicakEl,
  maxStacks: 1,
  apply(stats) {
    stats.mendHoldMs -= 400;
    stats.traits.push('quiet-mend');
  },
};

export default card;
