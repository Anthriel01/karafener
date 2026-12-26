/** Owner: engineer C. Kandilci: the pole staff. Unknown attack ids fall back by attack shape. */
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.kandilci!.scale;
const sweep = swing('Melee_2H_Attack_Slice', { start: 0.05, hold: 0.7, end: 0.95 });
const slam = swing('Melee_2H_Attack_Chop', { start: 0.05, hold: 0.7, end: 0.95 });
const thrust = swing('Melee_2H_Attack_Stab', { start: 0.02, hold: 0.7, end: 0.8 });
const spin = swing('Melee_2H_Attack_Spin', { start: 0.02, hold: 0.75, end: 0.95 });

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
    'kandilci-oil': swing('Throw', { start: 0.05, hold: 0.55, fadeMs: 120 }),
    'kandilci-lantern': swing('Throw', { start: 0.05, hold: 0.75 }),
    /** Ember ring: a full turn with the pole. */
    'kandilci-ember': spin,
    /** Loses the trace and swings wide and slow where it last was. */
    'kandilci-blind': swing('Melee_2H_Attack_Slice', { start: 0.05, hold: 0.82, end: 0.95 }),
    /** The body holds the casting pose while the sim turns it: the beam leaves the chest. */
    'kandilci-scan': loop('Ranged_Magic_Spellcasting', { fadeMs: 260, rate: 1.3 }),
    'attack:arc': sweep,
    'attack:circle': spin,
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
