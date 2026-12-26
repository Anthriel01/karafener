/** Owner: engineer B. Attack timelines, hit resolution, blocking, takedowns, death. */
import type { System } from '../contracts/system';
import type { SimWorld } from '../contracts/world';
import { updateActor } from './actors';
import { applyDamage } from './damage';
import { updatePlayer } from './player';
import { react } from './reactions';
import { combatKey } from './state';

/** Other modules ask through events, so they never import combat. */
function listen(world: SimWorld): void {
  world.events.on('request:damage', (e) => {
    applyDamage(world, e);
  });
  world.events.on('request:stagger', (e) => {
    const actor = world.actor(e.targetId);
    if (actor?.alive) react(actor, 'stagger', e.ms);
  });
  world.events.on('request:exposure', (e) => {
    const state = world.actor(e.actorId)?.state.get(combatKey);
    if (!state) return;
    state.exposure = e.armed ? { multiplier: e.multiplier, gapMs: e.gapMs } : null;
    if (e.openMs !== undefined) state.armorGapMs = Math.max(state.armorGapMs, e.openMs);
  });
}

export function createCombatSystem(): System {
  return {
    id: 'combat',
    init: listen,
    update(world, cmd, dtMs) {
      updatePlayer(world, cmd, dtMs);
      for (const actor of world.actors) updateActor(world, actor, dtMs);
    },
  };
}
