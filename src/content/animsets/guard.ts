/** Guild guard with the iron-shod staff (both hands to strike); also the fallback set for unknown enemies. */
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.guard!.scale;
/** A flat sweep: from the high camera the whole shaft is seen crossing the front. */
const sweep = swing('Melee_2H_Attack_Slice', { start: 0.05, end: 0.95, hold: 0.7, feet: 'plant' });

const guard: CharacterAnimSet = {
  id: 'guard',
  actions: {
    idle: loop('Idle_B', { rate: 0.7 }),
    walk: gait('Walking_B', s),
    run: gait('Running_A', s),
    'guard-strike': sweep,
    'attack:arc': sweep,
    'attack:circle': sweep,
    'attack:line': swing('Melee_2H_Attack_Stab', { start: 0.02, end: 0.8, feet: 'plant' }),
    'attack:projectile': swing('Throw', { start: 0.1, feet: 'plant' }),
    /** The staff across the body while an alerted guard in the light can still parry. */
    guardUp: loop('Melee_2H_Idle', { layer: 'upper', fadeMs: 180 }),
    block: once('Melee_Block_Hit', { layer: 'upper', fadeMs: 40, rate: 2 }),
    /** The staff tip reaches up to the lamp; the body leans into it. */
    relight: loop('Melee_2H_Idle', { layer: 'upper', fadeMs: 200, rate: 0.5 }),
    startle: once('Hit_B', { layer: 'upper', fadeMs: 70, rate: 1.4, end: 0.6 }),
    shout: once('Skeletons_Taunt', { layer: 'upper', fadeMs: 120 }),
    hurt: once('Hit_A', { layer: 'upper', fadeMs: 45, rate: 1.5 }),
    stagger: once('Hit_B', { fadeMs: 80, rate: 0.9, end: 0.5, feet: 'plant' }),
    /** The stab is in: the back arches, then the body pitches forward, away from the blade. */
    'takedown-victim': once('Hit_B', { fadeMs: 40, end: 0.3 }),
    'takedown-death': once('Death_B', { fadeMs: 110, start: 0.52, rate: 1.25 }),
    death: once('Death_A', { fadeMs: 80 }),
  },
};

export default guard;
