/** Which GLB, size and animset a render `model` key stands for. */
export interface CharacterModel {
  file: string;
  /** Model units to metres. */
  scale: number;
  animset: string;
  /** Swung weapon, for the swipe trail: span along the hand slot's +y (model units) and its colour. */
  blade?: { from: number; to: number; color: number };
  /** Arm choreography (render/anim/armMoves) played instead of the generic wind-up. */
  moves?: 'kandilci' | 'canci' | 'hayali' | 'cirak' | 'fenerci' | 'zirhli' | 'beast';
  /** What the arms hold out while standing and walking. */
  carry?: 'lamp' | 'rods' | 'sledge' | 'beast' | 'bell';
  /** Colour of an extra lit edge, for bodies that must read against an unlit floor. */
  edge?: number;
  /** Props kept out of sight except while one of these actions runs; `thrown` ones leave with the windup. */
  sheathed?: readonly { prop: string; until: readonly string[]; thrown?: boolean }[];
  /** Arms longer than the pack's, as a factor. */
  armScale?: number;
  /** A shadow-play figure: flat black with a lit edge of this colour. */
  shadow?: number;
  /** Trunk and arms move in held poses this many ms apart. */
  stepMs?: number;
  /** Permanent forward curve of the back, radians. */
  stoop?: number;
  /** Does not walk: no footwork (a body that floats or drags itself). */
  legless?: boolean;
  /** Carries the watchman's staff: beats it on patrol. */
  staff?: boolean;
  /** A watchman: armour keeps a glint so it reads in the dark. */
  watchman?: boolean;
}

export const HERO_MODEL: CharacterModel = { file: 'hero', scale: 0.78, animset: 'player', blade: { from: 0.3, to: 1.22, color: 0xe2dcc6 } };

const guard: CharacterModel = { file: 'bekci', scale: 0.82, animset: 'guard', watchman: true, staff: true, blade: { from: 0.55, to: 1.72, color: 0xc8a06a } };
const crossbow: CharacterModel = { file: 'arbaletci', scale: 0.78, animset: 'arbaletci', watchman: true };
const lampLighter: CharacterModel = { file: 'kandilci', scale: 1.12, animset: 'kandilci', stoop: 0.3, moves: 'kandilci', sheathed: [{ prop: 'thrown', until: ['kandilci-lantern'], thrown: true }, { prop: 'pot', until: ['kandilci-oil'], thrown: true }], blade: { from: 0.45, to: 1.45, color: 0xe0902e } };

const fenerci: CharacterModel = { file: 'fenerci', scale: 0.8, animset: 'fenerci', watchman: true, moves: 'fenerci', carry: 'lamp', armScale: 1.18, sheathed: [{ prop: 'dagger', until: ['weak-strike'] }], blade: { from: 0.3, to: 1.15, color: 0xc9c2ae } };
const zirhli: CharacterModel = { file: 'zirhli', scale: 0.94, animset: 'zirhli', watchman: true, moves: 'zirhli', blade: { from: 0.5, to: 1.3, color: 0xb9c0c2 } };
const cirak: CharacterModel = { file: 'cirak', scale: 0.64, animset: 'cirak', watchman: true, moves: 'cirak', carry: 'bell' };
const golge: CharacterModel = { file: 'golge', scale: 0.84, animset: 'golge', shadow: 0xd98a34, stepMs: 110, blade: { from: 0.3, to: 1.4, color: 0xe8a050 } };
const karakoncolos: CharacterModel = { file: 'karakoncolos', scale: 1.3, animset: 'beast', stoop: 1.2, armScale: 1.36, carry: 'beast', moves: 'beast', edge: 0x4a7f9c };
const canci: CharacterModel = { file: 'canci', scale: 1.24, animset: 'canci', moves: 'canci', carry: 'sledge', blade: { from: 0.9, to: 1.5, color: 0xc89a45 }, edge: 0x8a6a3c };
const hayali: CharacterModel = { file: 'hayali', scale: 1.24, animset: 'hayali', moves: 'hayali', carry: 'rods', armScale: 1.22, blade: { from: 0.6, to: 2.2, color: 0xd9a35c } };
/** The player's own shadow in Hayalî's hands. */
const stolenShadow: CharacterModel = { file: 'hero', scale: 0.78, animset: 'player', shadow: 0x79c9d6, stepMs: 90, blade: { from: 0.3, to: 1.22, color: 0x79c9d6 } };

/** Keys are EnemyDef.model values (and ids, as a fallback). */
export const CHARACTER_MODELS: Readonly<Record<string, CharacterModel>> = {
  hero: HERO_MODEL,
  guard,
  bekci: guard,
  crossbow,
  crossbowman: crossbow,
  arbaletci: crossbow,
  kandilci: lampLighter,
  fenerci,
  zirhli,
  cirak,
  golge,
  karakoncolos,
  canci,
  hayali,
  'calinmis-golge': stolenShadow,
};

export const characterModel = (key: string): CharacterModel => CHARACTER_MODELS[key] ?? guard;

/** An actor's body: a model under its own id wins over the `model` its def names (bosses with stand-ins). */
export const actorModel = (defId: string, model: string): CharacterModel => CHARACTER_MODELS[defId] ?? characterModel(model);
