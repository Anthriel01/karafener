/**
 * What the player chose to make harder or easier: difficulty and the shift conditions (DESIGN §10,
 * V1-V3 §2-3). The app owns one object and may change it between two ticks (difficulty can be
 * changed at any moment), so the sim reads it when it needs it and never keeps a copy.
 */
export interface Modifiers {
  /** Multiplies the damage the player takes. */
  damageTaken: number;
  /** Multiplies the time an enemy needs to notice the player. */
  detectionTime: number;
  /** "Tek Fitil": a swallowed lamp is never relit. */
  noRelight: boolean;
  /** "Tek Fitil": the ember cap; `null` keeps the player's own. */
  emberCap: number | null;
  /** "Kör Fener": the bow does nothing. */
  noArrows: boolean;
  /** "Uyanık Gece": every watchman starts the room uneasy. */
  startUneasy: boolean;
}

export const NO_MODIFIERS: Readonly<Modifiers> = {
  damageTaken: 1,
  detectionTime: 1,
  noRelight: false,
  emberCap: null,
  noArrows: false,
  startUneasy: false,
};
