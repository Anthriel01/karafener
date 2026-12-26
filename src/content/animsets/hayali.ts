/** Hayalî: two rods, choreographed (armMoves `hayali`); the clips give the body under them. */
import guard from './guard';
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.hayali!.scale;
const cast = swing('Melee_2H_Attack_Slice', { start: 0.05, end: 0.95, hold: 0.7, feet: 'plant' });

const set: CharacterAnimSet = {
  id: 'hayali',
  actions: {
    ...guard.actions,
    idle: loop('Idle_A', { rate: 0.45 }),
    walk: gait('Walking_C', s),
    run: gait('Walking_B', s),
    'hayali-thrust': swing('Melee_2H_Attack_Stab', { start: 0.02, end: 0.8, hold: 0.7, feet: 'plant' }),
    'hayali-sweep': cast,
    'hayali-puppets': cast,
    'hayali-swallow': cast,
    'hayali-swap': cast,
    'attack:arc': cast,
    'attack:circle': cast,
    'attack:line': cast,
    stagger: once('Hit_B', { fadeMs: 90, rate: 0.4, end: 0.55, feet: 'plant' }),
    death: once('Death_A', { fadeMs: 200, rate: 0.55 }),
  },
};

export default set;
