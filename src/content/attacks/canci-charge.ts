/** A rush at the last sound; `charge` resolves it. */
import type { AttackDef } from '../../sim/contracts/content';
import { balance } from '../balance';

const attack: AttackDef = {
  id: 'canci-charge',
  windupMs: 600,
  activeMs: 250,
  recoverMs: 800,
  damage: balance.late.canci.lightDamage,
  hitstopMs: 80,
  shape: { kind: 'line', length: 7, width: 1.4 },
  cooldownMs: 5000,
  minRange: 3.5,
  maxRange: 8,
  handledBy: 'charge',
  answer: 'sidestep',
};

export default attack;
