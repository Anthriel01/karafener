import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'ip-ustasi',
  ...upgradeStrings.ipUstasi,
  maxStacks: 1,
  fromLevelId: 'gumruk-avlu',
  apply(stats) {
    stats.ropeNoiseMultiplier *= 0.5;
  },
};

export default card;
