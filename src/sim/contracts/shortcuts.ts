/**
 * Shortcuts: a shutter opened from the inside stays open. `sim/shortcuts` owns the state; progression
 * books it in the profile, and the app saves on the event.
 */
import { defineStateKey } from '../../core/stateBag';
import type { Vec2 } from '../../core/math';

declare module './events' {
  interface SimEventMap {
    'shortcut:opened': { id: string; pos: Vec2 };
  }
}

export const shortcutKey = defineStateKey('shortcuts', () => ({ opened: [] as string[] }));
