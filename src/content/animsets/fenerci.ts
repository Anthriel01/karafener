/** Fenerci: a light step, the lantern held out, a short blade. Arms: render/anim/armMoves. */
import guard from './guard';
import { gait, loop, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.fenerci!.scale;
const slash = swing('Melee_1H_Attack_Slice_Diagonal', { start: 0.2, end: 0.95, hold: 0.6, feet: 'plant' });

const set: CharacterAnimSet = {
  id: 'fenerci',
  actions: {
    ...guard.actions,
    idle: loop('Idle_A', { rate: 0.7 }),
    walk: gait('Walking_A', s),
    run: gait('Running_A', s),
    'weak-strike': slash,
    'attack:arc': slash,
    relight: loop('Idle_A', { layer: 'upper', fadeMs: 200 }),
  },
};

export default set;
