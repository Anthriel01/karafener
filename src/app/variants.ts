/**
 * Rooms that are not the same on every visit: the night yard with last evening's lamp moved, the
 * hideout's one door after the bells, the store once its shutter has been opened. Each variant is
 * built once, so a retry hands the renderer the room it already has.
 */
import { nightYardFor } from '../content/levels/gumruk-vardiya';
import { refugeFor } from '../content/levels/siginak';
import { storeFor } from '../content/levels/tuz-ambar';
import { sockets, type Shift } from '../content/levels-next/shifts';
import type { ContentIndex } from '../sim/contracts/content';
import type { LevelDef } from '../sim/contracts/level';

export interface VariantState {
  /** The lamp last swallowed in the yard on a finished visit. */
  yardLamp?: Shift;
  beaten: readonly string[];
  shortcuts: readonly string[];
}

/** The room whose swallowed lamp the night shift moves. */
export const DAY_YARD = 'gumruk-avlu';

export const isShift = (v: unknown): v is Shift => typeof v === 'string' && Object.hasOwn(sockets, v);

export function createVariants(content: ContentIndex) {
  const built = new Map<string, LevelDef>();
  const once = (key: string, make: () => LevelDef): LevelDef => {
    let level = built.get(key);
    if (!level) built.set(key, (level = make()));
    return level;
  };

  return (id: string, state: VariantState): LevelDef => {
    const plain = content.levels.get(id);
    switch (id) {
      case 'gumruk-vardiya':
        return state.yardLamp ? once(`${id}:${state.yardLamp}`, () => nightYardFor(state.yardLamp)) : plain;
      case 'siginak':
        return state.beaten.includes('canci') ? once(`${id}:bell`, () => refugeFor(true)) : plain;
      case 'tuz-ambar': {
        const store = storeFor(state.shortcuts);
        // Unchanged store: keep the registry's object.
        return store.blockers.length === plain.blockers.length ? plain : once(`${id}:open`, () => store);
      }
      default:
        return plain;
    }
  };
}
