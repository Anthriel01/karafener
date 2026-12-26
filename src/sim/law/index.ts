/**
 * The lantern law. Until the night bell, a man walking with a full lantern, who has neither swallowed
 * nor struck of late, is taken for a lamplighter by watchmen who see him from afar. Perception reads
 * `world.curfew`; this module only keeps it true.
 */
import { defineStateKey } from '../../core/stateBag';
import type { System } from '../contracts/system';
import { PLAYER_ID, TICK_MS } from '../contracts/types';
import type { SimWorld } from '../contracts/world';

declare module '../contracts/events' {
  interface SimEventMap {
    /** The night bell: two warning strokes, then the `final` one. `msToBell` is 0 on the last. */
    'curfew:bell': { final: boolean; msToBell: number };
  }
}

const lawKey = defineStateKey('law', () => ({ hostileMs: -1e9, strokes: 0 }));

/** When the strokes fall, as ms after the start; those already past at the start never sound. */
function strokes(world: SimWorld, bellAtMs: number): number[] {
  return [...world.balance.perception.curfew.warnMs.map((ms) => bellAtMs - ms), bellAtMs].filter(
    (at) => at >= 0 && bellAtMs > 0,
  );
}

function ring(world: SimWorld, bellAtMs: number, nowMs: number): void {
  const state = world.state.get(lawKey);
  const times = strokes(world, bellAtMs);
  const at = times[state.strokes];
  if (at === undefined || nowMs < at - 1e-6) return;
  state.strokes++;
  world.emit('curfew:bell', { final: at === bellAtMs, msToBell: bellAtMs - at });
}

/** Walking, lantern full, hands quiet. */
function passes(world: SimWorld, nowMs: number): boolean {
  const { player } = world;
  const rules = world.balance.perception.curfew;
  return (
    player.alive &&
    player.embers >= rules.minEmbers &&
    player.action?.id !== 'draw' &&
    Math.hypot(player.velocity.x, player.velocity.z) <= rules.walkSpeed &&
    nowMs - world.state.get(lawKey).hostileMs >= rules.quietMs
  );
}

function refresh(world: SimWorld): void {
  const curfew = world.level.curfew;
  if (!curfew) return;
  const nowMs = world.tick * TICK_MS;
  const rung = nowMs >= curfew.bellAtMs - 1e-6;
  world.curfew = {
    bellAtMs: curfew.bellAtMs,
    msToBell: Math.max(0, curfew.bellAtMs - nowMs),
    rung,
    passing: !rung && passes(world, nowMs),
  };
}

function listen(world: SimWorld): void {
  const hostile = () => {
    world.state.get(lawKey).hostileMs = world.tick * TICK_MS;
  };
  world.events.on('attack:started', (e) => e.actorId === PLAYER_ID && hostile());
  world.events.on('arrow:fired', (e) => e.ownerId === PLAYER_ID && hostile());
  world.events.on('ability:absorbed', hostile);
  refresh(world);
}

export function createLawSystem(): System {
  return {
    id: 'law',
    init: listen,
    update(world) {
      const curfew = world.level.curfew;
      if (curfew) ring(world, curfew.bellAtMs, world.tick * TICK_MS);
      refresh(world);
    },
  };
}
