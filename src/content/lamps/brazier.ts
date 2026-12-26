import type { LampDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const brazier: LampDef = {
  id: 'brazier',
  ...balance.lamp,
  radius: 6.5, // provisional
  intensity: 1,
  embers: 2,
  model: 'brazier',
};

export default brazier;
