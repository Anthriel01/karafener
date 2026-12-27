import type { BossPhaseDef } from '../sim/contracts/content';
/**
 * The wordless pictures that hold the game for a moment: the opening of a new game, a boss's first
 * entrance, the first sight of a district. Which pictures and when; the app times them, the UI draws
 * them, any key ends them.
 */
export const OPENING = {
  totalMs: 9000,
  /** When the second and third picture start to fade in; the first is a clip that plays once. */
  shotsAtMs: [0, 3000, 6000],
} as const;

export const BOSS_CARD_MS = 2500;

/** The pictures the story shows, for fetching them ahead; clips are named without their ending. */
export const OPENING_PICTURES = {
  clips: ['story-1'],
  stills: ['art/motion/story-1-poster.jpg', 'art/story-2.jpg', 'art/story-3.jpg'],
  later: ['art/hideout.jpg', 'art/ending.jpg'],
};

/** Cards that are a painting only: there is no clip to ask for. */
export const STILL_CARDS: readonly string[] = ['hayali'];

/** Which third of a boss's card is dark enough for the name; default the left. */
export const BOSS_NAME_SIDE: Readonly<Record<string, 'left' | 'right'>> = { canci: 'right' };

export const ZONE_MS = 2500;

/** Shown when a door leads into the district's first room: a picture and its name, nothing else. */
export const ZONES: Readonly<Record<string, { id: string; art: string }>> = {
  siginak: { id: 'siginak', art: 'art/hideout.jpg' },
  'tuz-rampa': { id: 'tuzhane', art: 'art/zone-tuzhane.jpg' },
  'dokum-avlu': { id: 'dokumhane', art: 'art/zone-dokumhane.jpg' },
  'saray-bahce': { id: 'saray', art: 'art/zone-saray.jpg' },
};

/** Arenas where every earlier try walks again once the boss is out (DESIGN §12). */
export const SHADE_BOSSES: readonly string[] = ['kandilci', 'canci', 'hayali'];

/**
 * A "phase" that only holds the last point of life for the finale is not an act: no wick, no toll,
 * no word for it.
 */
export const isAct = (phase: Pick<BossPhaseDef, 'mechanics'>): boolean =>
  !phase.mechanics?.some((m) => m.id === 'finale');

/** The last scene, ms. */
export const FINALE_SCENE = {
  /** Stillness after which the one key is named. */
  hintAfterMs: 4000,
  /** Breath and cloth are all that is heard while it kneels. */
  breathEveryMs: 3400,
  clothEveryMs: 5200,
  /** Dark left standing after the last lamp and the last shade. */
  holdMs: 1500,
  /** The ending's picture alone, before the names of those who made it. */
  pictureMs: 5000,
  /** A key still held from the fight must not skip that picture. */
  pictureSkipAfterMs: 800,
} as const;

/** A full lantern's glass beats dully for this long, then holds still (DESIGN §12). */
export const LANTERN_PULSE = { beatMs: 1600, forMs: 20000 } as const;
