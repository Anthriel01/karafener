/** At most `maxAttackers` enemies attack; the others wait their turn (DESIGN §3). */
import { distance } from '../../core/math';
import type { ActorState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';
import { brainOf, squadKey } from './state';

const fights = (a: ActorState): boolean => a.alive && !a.isBoss && a.awareness === 'alerted' && a.def.attacks.length > 0;

const isStriking = (a: ActorState): boolean => !!a.action && a.def.attacks.includes(a.action.id);

export function assignTokens(world: SimWorld): void {
  const squad = world.state.get(squadKey);
  const max = world.balance.perception.maxAttackers;
  const fighters = world.actors.filter(fights);

  for (const id of squad.tokens) {
    const actor = world.actor(id);
    if (!actor || !fights(actor)) {
      // A swing already under way keeps its slot until it ends.
      if (actor?.alive && isStriking(actor)) continue;
      squad.tokens.delete(id);
    }
  }
  for (const actor of fighters) {
    const brain = brainOf(actor);
    const striking = isStriking(actor);
    // Hand the slot on after a swing, but only when somebody is waiting for it.
    if (brain.striking && !striking && squad.tokens.has(actor.id) && fighters.length > max) {
      squad.tokens.delete(actor.id);
      squad.restUntil.set(actor.id, world.tick + Math.round((world.balance.perception.ai.tokenRestMs * 60) / 1000));
    }
    brain.striking = striking;
  }
  const player = world.player.pos;
  const waiting = fighters
    .filter((a) => !squad.tokens.has(a.id) && (squad.restUntil.get(a.id) ?? 0) <= world.tick)
    .sort((a, b) => distance(a.pos, a.lastKnown ?? player) - distance(b.pos, b.lastKnown ?? player) || a.id - b.id);
  for (const actor of waiting) {
    if (squad.tokens.size >= max) break;
    squad.tokens.add(actor.id);
  }
}

export const hasToken = (world: SimWorld, actor: ActorState): boolean => world.state.get(squadKey).tokens.has(actor.id);
