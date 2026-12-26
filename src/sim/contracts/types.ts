/** Shared primitives. Units everywhere in the sim: metres, milliseconds and ticks (never seconds). */
export type { Vec2, Rect } from '../../core/math';

/** 0 = dark, 1 = twilight, 2 = lit. */
export type LightBand = 0 | 1 | 2;

/** Id of a live entity (player, actor, projectile, light pool). The player is always `PLAYER_ID`. */
export type EntityId = number;

export const PLAYER_ID: EntityId = 1;
export const TICK_RATE = 60;
/** Fixed step length in milliseconds; this is the `dtMs` every system receives. */
export const TICK_MS = 1000 / TICK_RATE;
