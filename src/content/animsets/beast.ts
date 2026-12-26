/** Karakoncolos: hunched, long-armed, dragging. The arms are procedural (armMoves `beast`). */
import guard from './guard';
import { gait, loop, once, type CharacterAnimSet } from './data/define';
import { CHARACTER_MODELS } from './data/models';

const s = CHARACTER_MODELS.karakoncolos!.scale;

const set: CharacterAnimSet = {
  id: 'beast',
  actions: {
    ...guard.actions,
    idle: loop('Idle_B', { rate: 0.5 }),
    walk: gait('Walking_C', s),
    run: gait('Walking_B', s),
    swipe: once('Melee_2H_Attack_Slice', { layer: 'upper', fadeMs: 60, rate: 1.5, start: 0.2 }),
  },
};

export default set;
