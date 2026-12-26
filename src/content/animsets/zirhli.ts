/** Zırhlı: heavy steps and a chop that takes its time. */
import guard from './guard';
import { gait, loop, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.zirhli!.scale;
const chop = swing('Melee_1H_Attack_Chop', { start: 0.05, end: 0.92, hold: 0.75, feet: 'plant' });

const set: CharacterAnimSet = {
  id: 'zirhli',
  actions: {
    ...guard.actions,
    idle: loop('Idle_B', { rate: 0.45 }),
    walk: gait('Walking_C', s),
    run: gait('Running_A', s),
    'heavy-chop': chop,
    'attack:arc': chop,
  },
};

export default set;
