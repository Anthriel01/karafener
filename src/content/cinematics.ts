/**
 * The two wordless pictures that hold the game for a moment: the opening of a new game and a boss's
 * first entrance. Which pictures and when; the app times them, the UI draws them, any key ends them.
 */
export const OPENING = {
  totalMs: 9000,
  /** When the second and third picture start to fade in; the first is a clip that plays once. */
  shotsAtMs: [0, 3000, 6000],
} as const;

export const BOSS_CARD_MS = 2500;
