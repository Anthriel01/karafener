/** One-time XP by claim id, level ups and the card offer that comes with them. */
import type { SimWorld } from '../contracts/world';
import { recordOf } from './record';
import { xpToNext } from './xp';

/** Offers cards while the player is owed some (one per level above 1). Seeded by the run's rng. */
export function offerCards(world: SimWorld): void {
  const player = world.player;
  if (player.pendingUpgradeChoices.length > 0 || player.level - 1 <= player.upgrades.length) return;
  const pool = world.content.upgrades
    .all()
    .filter(
      (card) =>
        player.upgrades.filter((id) => id === card.id).length < card.maxStacks &&
        (card.requires ?? []).every((id) => player.upgrades.includes(id)),
    )
    .map((card) => card.id);
  const choices: string[] = [];
  while (choices.length < world.balance.progression.cardsPerLevel && pool.length > 0) {
    choices.push(...pool.splice(world.rng.int(pool.length), 1));
  }
  player.pendingUpgradeChoices = choices;
}

function gain(world: SimWorld, amount: number): void {
  const player = world.player;
  player.xp += amount;
  while (player.xp >= player.xpToNext) {
    player.xp -= player.xpToNext;
    player.level += 1;
    player.xpToNext = xpToNext(player.level, world.balance.progression);
    offerCards(world);
    world.emit('level:up', { level: player.level, choices: [...player.pendingUpgradeChoices] });
  }
}

/** Pays `amount` once ever for this claim id. */
export function claim(world: SimWorld, claimId: string, amount: number): void {
  const record = recordOf(world);
  if (amount <= 0 || record.claimed.has(claimId)) return;
  record.claimed.add(claimId);
  gain(world, amount);
  world.emit('xp:gained', { amount, sourceId: claimId, total: world.player.xp });
}
