import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'keten-taban',
  ...upgradeStrings.ketenTaban,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('keten-taban');
  },
};

export default card;
