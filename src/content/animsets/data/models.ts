/** Which GLB, size and animset a render `model` key stands for. */
export interface CharacterModel {
  file: string;
  /** Model units to metres. */
  scale: number;
  animset: string;
  /** Swung weapon, for the swipe trail: span along the hand slot's +y (model units) and its colour. */
  blade?: { from: number; to: number; color: number };
  /** Permanent forward curve of the back, radians. */
  stoop?: number;
  /** A watchman: armour keeps a glint so it reads in the dark. */
  watchman?: boolean;
}

export const HERO_MODEL: CharacterModel = { file: 'hero', scale: 0.78, animset: 'player', blade: { from: 0.25, to: 1.0, color: 0xc9c2ae } };

const guard: CharacterModel = { file: 'bekci', scale: 0.82, animset: 'guard', watchman: true, blade: { from: 0.35, to: 1.5, color: 0xc8783c } };
const crossbow: CharacterModel = { file: 'arbaletci', scale: 0.78, animset: 'arbaletci', watchman: true };
const lampLighter: CharacterModel = { file: 'kandilci', scale: 1.12, animset: 'kandilci', stoop: 0.3, blade: { from: 0.45, to: 1.45, color: 0xe0902e } };

/** Keys are EnemyDef.model values (and ids, as a fallback). */
export const CHARACTER_MODELS: Readonly<Record<string, CharacterModel>> = {
  hero: HERO_MODEL,
  guard,
  bekci: guard,
  crossbow,
  crossbowman: crossbow,
  arbaletci: crossbow,
  kandilci: lampLighter,
};

export const characterModel = (key: string): CharacterModel => CHARACTER_MODELS[key] ?? guard;
