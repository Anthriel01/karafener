/** At most `maxAttackers` enemies attack; the others wait their turn (DESIGN §3). */
import { distance } from '../../core/math';
import { sensesKey } from '../contracts/senses';
import type { ActorState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';
import { brainOf, squadKey } from './state';

/** Somebody away for a flame has no hand to strike with: the turn goes to another. */
const fights = (a: ActorState): boolean =>
  a.alive && !a.dissolved && !a.isBoss && a.awareness === 'alerted' && a.def.attacks.length > 0 && brainOf(a).behaviour !== 'relamp';

const isStriking = (a: ActorState): boolean => !!a.action && a.def.attacks.includes(a.action.id);

const sees = (a: ActorState): boolean => a.state.get(sensesKey).sees;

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
    .sort(
      (a, b) =>
        Number(sees(b)) - Number(sees(a)) ||
        distance(a.pos, a.lastKnown ?? player) - distance(b.pos, b.lastKnown ?? player) ||
        a.id - b.id,
    );
  // A guard who can see the player takes the turn of one who cannot and is not swinging.
  const blind = fighters.filter((a) => squad.tokens.has(a.id) && !sees(a) && !isStriking(a));
  for (const actor of waiting) {
    if (squad.tokens.size >= max) {
      const loser = sees(actor) ? blind.pop() : undefined;
      if (!loser) break;
      squad.tokens.delete(loser.id);
    }
    squad.tokens.add(actor.id);
  }
}

export const hasToken = (world: SimWorld, actor: ActorState): boolean => world.state.get(squadKey).tokens.has(actor.id);
