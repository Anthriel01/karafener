/** Owner: engineer C. The hero: dagger right, lantern left, ember bow drawn from the back. */
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { HERO_MODEL } from './data/models';

const s = HERO_MODEL.scale;

const player: CharacterAnimSet = {
  id: 'player',
  actions: {
    idle: loop('Idle_A', { rate: 0.8 }),
    /** No crouch-idle clip exists: one frame of the crouch walk is held and breathed procedurally. */
    crouchIdle: once('Crouching', { start: 0.02, fadeMs: 180 }),
    sneak: gait('Sneaking', s),
    walk: gait('Walking_A', s),
    run: gait('Running_B', s),
    'dagger-1': swing('Melee_1H_Attack_Slice_Diagonal', { start: 0.2, end: 0.95 }),
    'dagger-2': swing('Melee_1H_Attack_Slice_Horizontal', { start: 0.05, end: 0.72, hold: 0.55 }),
    'dagger-3': swing('Melee_1H_Attack_Jump_Chop', { start: 0.08, end: 0.95, lift: 0.45, fadeMs: 70 }),
    // Low and still under the hands: the arms and legs are placed against the victim (takedownGrip).
    takedown: once('Sneaking', { start: 0.02, fadeMs: 40 }),
    draw: once('Ranged_Bow_Draw', { layer: 'upper', fadeMs: 110 }),
    aim: loop('Ranged_Bow_Aiming_Idle', { layer: 'upper', fadeMs: 90 }),
    release: once('Ranged_Bow_Release', { layer: 'upper', fadeMs: 40, rate: 2.2, end: 0.6 }),
    /** The lantern arm is raised procedurally; this only squares the shoulders. */
    absorb: once('Holding_A', { layer: 'upper', fadeMs: 160 }),
    mend: loop('Use_Item', { layer: 'upper', fadeMs: 140 }),
    /** Sim action `dash`; also used backwards. */
    dash: once('Dodge_Forward', { fadeMs: 45, end: 0.9 }),
    dashBack: once('Dodge_Backward', { fadeMs: 45, end: 0.9 }),
    hurt: once('Hit_A', { layer: 'upper', fadeMs: 50, rate: 1.6 }),
    death: once('Death_A', { fadeMs: 90 }),
  },
};

export default player;
