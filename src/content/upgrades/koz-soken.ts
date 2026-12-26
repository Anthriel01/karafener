import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'koz-soken',
  ...upgradeStrings.kozSoken,
  maxStacks: 1,
  apply(stats) {
    stats.traits.push('ember-breaker');
  },
};

export default card;
