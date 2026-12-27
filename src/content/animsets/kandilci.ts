/** Owner: engineer C. Kandilci: the pole staff. Unknown attack ids fall back by attack shape. */
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.kandilci!.scale;
// The pole itself is choreographed (render/anim/poleStrike); the clips give the body under it.
const sweep = swing('Melee_2H_Attack_Slice', { start: 0.05, hold: 0.7, end: 0.95, feet: 'plant' });
const slam = swing('Melee_2H_Attack_Chop', { start: 0.05, hold: 0.7, end: 0.95, feet: 'plant' });
const thrust = swing('Melee_2H_Attack_Stab', { start: 0.02, hold: 0.7, end: 0.8, feet: 'plant' });
const kandilci: CharacterAnimSet = {
  id: 'kandilci',
  actions: {
    idle: loop('Melee_2H_Idle', { rate: 0.6 }),
    walk: gait('Walking_C', s),
    run: gait('Walking_B', s),
    /** The pole stays in both hands on the move; a free swinging arm would drag its lantern. */
    carry: loop('Melee_2H_Idle', { layer: 'upper', rate: 0.6 }),
    'kandilci-sweep': sweep,
    'kandilci-thrust': thrust,
    /** Double lash: a quick flat cut, then the late overhead one. */
    'kandilci-whip-lead': sweep,
    'kandilci-whip': slam,
    /** Down on the haunches for the oil; upright for the lantern. The arms are choreographed. */
    'kandilci-oil': once('Crouching', { start: 0.02, fadeMs: 160 }),
    'kandilci-lantern': loop('Melee_2H_Idle', { fadeMs: 120, rate: 0.5 }),
    /** Ember ring: the butt of the pole driven into the floor. */
    'kandilci-ember': slam,
    /** Loses the trace and swings wide and slow where it last was. */
    'kandilci-blind': swing('Melee_2H_Attack_Slice', { start: 0.05, hold: 0.82, end: 0.95, feet: 'plant' }),
    /** The body holds the casting pose while the sim turns it: the beam leaves the chest. */
    'kandilci-scan': loop('Ranged_Magic_Spellcasting', { fadeMs: 260, rate: 1.3 }),
    'attack:arc': sweep,
    'attack:circle': slam,
    'attack:line': thrust,
    'attack:projectile': swing('Throw', { start: 0.05, hold: 0.75 }),
    /** Heating the pipe before relighting a lamp. */
    relight: loop('Ranged_Magic_Spellcasting', { fadeMs: 220, rate: 0.7 }),
    ignite: once('Ranged_Magic_Summon', { fadeMs: 160, rate: 2.4 }),
    startle: once('Hit_B', { layer: 'upper', fadeMs: 90, end: 0.5 }),
    shout: once('Skeletons_Taunt', { layer: 'upper', fadeMs: 140 }),
    stagger: once('Hit_B', { fadeMs: 90, rate: 0.6, end: 0.55 }),
    hurt: once('Hit_A', { layer: 'upper', fadeMs: 60, rate: 1.4 }),
    death: once('Death_B', { fadeMs: 160 }),
  },
};

export default kandilci;
