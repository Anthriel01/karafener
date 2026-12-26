import type { LampDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const wallLamp: LampDef = {
  id: 'wall-lamp',
  ...balance.lamp,
  radius: 4, // provisional
  intensity: 1,
  model: 'wall-lamp',
};

export default wallLamp;
