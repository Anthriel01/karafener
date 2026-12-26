import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'kor-elek',
  ...upgradeStrings.korElek,
  maxStacks: 1,
  fromLevelId: 'tuz-rampa',
  apply(stats) {
    stats.handlampEmberBonus += 1;
  },
};

export default card;
