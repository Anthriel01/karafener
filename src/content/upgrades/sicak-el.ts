import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'sicak-el',
  ...upgradeStrings.sicakEl,
  maxStacks: 1,
  apply(stats) {
    // A third off the hold, whatever it is tuned to.
    stats.mendHoldMs = Math.round((stats.mendHoldMs * 2) / 3);
    stats.traits.push('quiet-mend');
  },
};

export default card;
