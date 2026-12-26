/** Çancı: the sledge is choreographed (armMoves `canci`); the clips give the body under it. */
import guard from './guard';
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.canci!.scale;
const chop = swing('Melee_2H_Attack_Chop', { start: 0.05, end: 0.95, hold: 0.7, feet: 'plant' });
const slice = swing('Melee_2H_Attack_Slice', { start: 0.05, end: 0.95, hold: 0.7, feet: 'plant' });

const set: CharacterAnimSet = {
  id: 'canci',
  actions: {
    ...guard.actions,
    idle: loop('Idle_B', { rate: 0.4 }),
    walk: gait('Walking_C', s),
    run: gait('Running_A', s),
    'canci-sweep': slice,
    'canci-slam': chop,
    'canci-wave': slice,
    'canci-listen': loop('Idle_B', { rate: 0.1, fadeMs: 200 }),
    'canci-charge': once('Running_B', { fadeMs: 90, rate: 1.8 }),
    'canci-strike': chop,
    'canci-toll': chop,
    'attack:arc': slice,
    'attack:circle': chop,
    'attack:line': chop,
    startle: once('Hit_B', { layer: 'upper', fadeMs: 90, end: 0.5 }),
    stagger: once('Hit_B', { fadeMs: 90, rate: 0.35, end: 0.55, feet: 'plant' }),
    death: once('Death_B', { fadeMs: 180, rate: 0.7 }),
  },
};

export default set;
