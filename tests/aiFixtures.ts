/** Shared setup for the light, perception, nav and AI tests: tiny levels built inline. */
import { content } from '../src/content';
import {
  createProfile,
  createSimulation,
  emptyCommand,
  TICK_RATE,
  type PlayerCommand,
  type SimEvent,
} from '../src/sim';
import type { ContentIndex, EnemyDef } from '../src/sim/contracts/content';
import type { LevelDef } from '../src/sim/contracts/level';
import type { SimWorld } from '../src/sim/contracts/world';

export const NORTH = Math.PI; // facing -z
export const SOUTH = 0;
export const EAST = Math.PI / 2;
export const WEST = -Math.PI / 2;

export const level = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'fixture',
  name: 'fixture',
  size: { w: 24, d: 20 },
  theme: 'customs',
  floors: [{ asset: 'floor/stone', rect: { x: 0, z: 0, w: 40, d: 30 } }],
  blockers: [],
  props: [],
  lamps: [],
  spawns: [],
  playerStart: { pos: { x: 2, z: 18 }, facing: EAST },
  exits: [],
  checkpoints: [],
  ...patch,
});

export const lampAt = (id: string, x: number, z: number, keeper?: string) => ({
  id,
  type: 'street-lamp',
  pos: { x, z },
  ...(keeper ? { keeper } : {}),
});

export const guardAt = (id: string, x: number, z: number, facing: number, def = 'bekci') => ({
  id,
  def,
  pos: { x, z },
  facing,
});

/** A copy of the content whose guards only stand: perception without AI reactions. */
export const dummyContent = (): ContentIndex => ({
  ...content,
  actorDef: (id) => ({ ...(content.actorDef(id) as EnemyDef), behaviours: [], attacks: [] }),
});

export function setup(def: LevelDef, using: ContentIndex = content, seed = 1) {
  const sim = createSimulation({ level: def, seed, profile: createProfile(), content: using });
  const world = sim.view as unknown as SimWorld;
  const events: SimEvent[] = [];
  const step = (patch: Partial<PlayerCommand> = {}) => {
    const aim = { x: world.player.pos.x, z: world.player.pos.z };
    sim.step({ ...emptyCommand(), aim, ...patch });
    events.push(...sim.drainEvents());
  };
  const run = (seconds: number, patch: Partial<PlayerCommand> = {}) => {
    for (let t = 0; t < Math.round(seconds * TICK_RATE); t++) step(patch);
  };
  /** Steps until `done`; returns the seconds it took, or Infinity past the limit. */
  const until = (done: () => boolean, limit = 30, patch: Partial<PlayerCommand> = {}): number => {
    for (let t = 0; t < limit * TICK_RATE; t++) {
      if (done()) return t / TICK_RATE;
      step(patch);
    }
    return Infinity;
  };
  const of = <K extends SimEvent['type']>(type: K) =>
    events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type);
  return { sim, world, step, run, until, events, of };
}
