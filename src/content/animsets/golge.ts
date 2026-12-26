/** Gölge: a flat puppet with a blade; its posing is stepped by the renderer. */
import guard from './guard';
import { gait, loop, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.golge!.scale;
const cut = swing('Melee_1H_Attack_Slice_Horizontal', { start: 0.05, end: 0.8, hold: 0.65, feet: 'plant' });

const set: CharacterAnimSet = {
  id: 'golge',
  actions: {
    ...guard.actions,
    idle: loop('Idle_A', { rate: 0.5 }),
    walk: gait('Walking_A', s),
    run: gait('Running_A', s),
    'guard-strike': cut,
    'attack:arc': cut,
  },
};

export default set;
