/** One-time XP by claim id, level ups and the card offer that comes with them. */
import { MAX_LEVEL } from '../contracts/profile';
import type { ActorState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';
import { recordOf } from './record';
import { xpToNext } from './xp';

/** A card that exists, is not at its stack limit and has what it builds on. */
export function canTake(world: SimWorld, id: string): boolean {
  const { upgrades } = world.player;
  if (!world.content.upgrades.has(id)) return false;
  const card = world.content.upgrades.get(id);
  return (
    upgrades.filter((owned) => owned === id).length < card.maxStacks &&
    (card.requires ?? []).every((needed) => upgrades.includes(needed))
  );
}

/** A card waits until the room its rule first shows in has been entered or crossed. */
function inPlay(world: SimWorld, id: string): boolean {
  const from = world.content.upgrades.get(id).fromLevelId;
  if (!from || world.level.id === from || recordOf(world).claimed.has(`room:${from}`)) return true;
  const { rooms } = world.balance.progression;
  const start = rooms.indexOf(from);
  return start >= 0 && rooms.indexOf(world.level.id) > start;
}

/**
 * Offers cards while the player is owed some (one per level above 1). Seeded by the run's rng.
 * True when a new offer was rolled.
 */
export function offerCards(world: SimWorld): boolean {
  const player = world.player;
  if (player.pendingUpgradeChoices.length > 0 || player.level - 1 <= player.upgrades.length) return false;
  const pool = world.content.upgrades
    .all()
    .map((card) => card.id)
    .filter((id) => canTake(world, id) && inPlay(world, id));
  const choices: string[] = [];
  while (choices.length < world.balance.progression.cardsPerLevel && pool.length > 0) {
    choices.push(...pool.splice(world.rng.int(pool.length), 1));
  }
  player.pendingUpgradeChoices = choices;
  return choices.length > 0;
}

function gain(world: SimWorld, amount: number): void {
  const player = world.player;
  player.xp += amount;
  while (player.xp >= player.xpToNext && player.xpToNext > 0 && player.level < MAX_LEVEL) {
    player.xp -= player.xpToNext;
    player.level += 1;
    player.xpToNext = xpToNext(player.level, world.balance.progression);
    // A level queued behind an open choice has no cards of its own yet.
    const rolled = offerCards(world);
    world.emit('level:up', { level: player.level, choices: rolled ? [...player.pendingUpgradeChoices] : [] });
  }
}

/**
 * What one of the room's own people is worth, taken down or slipped past. Those who come later (the
 * alarm's bearer, a boss's puppets) pay nothing, so no noise and no fight can be farmed.
 */
export function claimFoe(world: SimWorld, actor: ActorState): void {
  const { level } = world;
  if (!level.spawns.some((s) => s.id === actor.spawnId)) return;
  claim(world, `enemy:${level.id}:${actor.spawnId}`, actor.def.xp);
}

/** Pays `amount` once ever for this claim id. */
export function claim(world: SimWorld, claimId: string, amount: number): void {
  const record = recordOf(world);
  if (amount <= 0 || record.claimed.has(claimId)) return;
  record.claimed.add(claimId);
  gain(world, amount);
  world.emit('xp:gained', { amount, sourceId: claimId, total: world.player.xp });
}
