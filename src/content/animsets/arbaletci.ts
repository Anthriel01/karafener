/** Owner: engineer C. Guild crossbowman: aim, loose, reload. */
import { gait, loop, once, swing, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.arbaletci!.scale;
const aimAndLoose = swing('Ranged_2H_Shoot', { start: 0, apex: 0, hold: 0.1, contact: 0.04, follow: 0.3, end: 1 });
/** The sim's cooldown after a bolt: the reload is what fills it. */
const RELOAD_MS = 1200;

const arbaletci: CharacterAnimSet = {
  id: 'arbaletci',
  actions: {
    idle: loop('Idle_A', { rate: 0.7 }),
    walk: gait('Walking_B', s),
    run: gait('Running_A', s),
    /** Both hands on the stock between shots: held one-handed it drags through the floor. */
    carry: loop('Melee_2H_Idle', { layer: 'upper', rate: 0.6 }),
    /** Weapon up while the sim aims; the shot's first frame is the loose. */
    aim: once('Ranged_2H_Aiming', { layer: 'upper', fadeMs: 160, rate: 1.6 }),
    'crossbow-shot': { ...aimAndLoose, then: 'reload', thenMs: RELOAD_MS },
    'attack:projectile': aimAndLoose,
    'attack:arc': swing('Melee_1H_Attack_Chop', { start: 0.1 }),
    reload: once('Ranged_2H_Reload', { layer: 'upper', fadeMs: 140 }),
    release: once('Ranged_2H_Shoot', { layer: 'upper', fadeMs: 40 }),
    startle: once('Hit_B', { layer: 'upper', fadeMs: 70, rate: 1.4, end: 0.6 }),
    shout: once('Skeletons_Taunt', { layer: 'upper', fadeMs: 120 }),
    relight: loop('Interact', { fadeMs: 200, rate: 0.8 }),
    hurt: once('Hit_A', { layer: 'upper', fadeMs: 45, rate: 1.5 }),
    stagger: once('Hit_B', { fadeMs: 80, rate: 0.9, end: 0.5 }),
    /** The stab is in: the back arches, then the body pitches forward, away from the blade. */
    'takedown-victim': once('Hit_B', { fadeMs: 40, end: 0.3 }),
    'takedown-death': once('Death_B', { fadeMs: 110, start: 0.52, rate: 1.25 }),
    death: once('Death_A', { fadeMs: 80 }),
  },
};

export default arbaletci;
