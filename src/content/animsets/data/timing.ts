/**
 * Beat sheet of the core verb (render side), in ms from the release of Q. Under half a second:
 * inhale (the light dips) → ribbons flow into the lantern → darkness closes → hold → ring settles.
 */
export const ABSORB_BEATS = { inhale: 110, flow: 140, close: 90, hold: 60 } as const;

/** When the foot ring settles on its new band. */
export const ABSORB_SETTLE_MS = ABSORB_BEATS.inhale + ABSORB_BEATS.flow + ABSORB_BEATS.close + ABSORB_BEATS.hold;

/** The last light of a boss: stillness, three pulls of flame, then darkness. */
export const FINALE = { still: 280, pulls: 3, pullSpan: 450, dark: 320 } as const;
