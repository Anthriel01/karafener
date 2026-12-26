/** Çırak: a boy with a bell; he hits with it when he has nothing else. */
import guard from './guard';
import { gait, loop, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.cirak!.scale;
const bash = swing('Melee_1H_Attack_Chop', { start: 0.1, end: 0.9, hold: 0.6, feet: 'plant' });

const set: CharacterAnimSet = {
  id: 'cirak',
  actions: {
    ...guard.actions,
    idle: loop('Idle_A', { rate: 0.9 }),
    walk: gait('Walking_A', s),
    run: gait('Running_B', s),
    'weak-strike': bash,
    'attack:arc': bash,
    ring: loop('Idle_A', { rate: 1.4 }),
  },
};

export default set;
