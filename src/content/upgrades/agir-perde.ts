import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'agir-perde',
  ...upgradeStrings.agirPerde,
  maxStacks: 1,
  fromLevelId: 'tuz-rampa',
  apply(stats) {
    stats.curtainNoiseMultiplier = 0;
  },
};

export default card;
