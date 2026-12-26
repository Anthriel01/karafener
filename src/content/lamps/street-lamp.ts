import type { LampDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const streetLamp: LampDef = {
  id: 'street-lamp',
  ...balance.lamp,
  intensity: 1,
  model: 'street-lamp',
};

export default streetLamp;
