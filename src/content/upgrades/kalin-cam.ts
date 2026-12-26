import type { UpgradeDef } from '../../sim/contracts/content';
import { upgradeStrings } from '../strings/upgrades';

const card: UpgradeDef = {
  id: 'kalin-cam',
  ...upgradeStrings.kalinCam,
  maxStacks: 1,
  apply(stats) {
    stats.lanternRevealThreshold += 1;
  },
};

export default card;
