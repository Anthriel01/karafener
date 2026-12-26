/**
 * The best any earlier try got against a room's boss: the health fraction left when the player died.
 * A real number only; winning removes it.
 */
import type { SimWorld } from '../contracts/world';
import { recordOf } from './record';

export function watchBossMark(world: SimWorld): void {
  const level = world.level.id;
  world.events.on('player:died', () => {
    const boss = world.actors.find((a) => a.isBoss && a.alive);
    if (!boss) return;
    const left = boss.hp / boss.maxHp;
    const record = recordOf(world);
    // An untouched boss leaves no mark.
    if (left < Math.min(1, record.bossBest[level] ?? 1)) record.bossBest[level] = left;
  });
  world.events.on('death', ({ actorId }) => {
    if (world.actor(actorId)?.isBoss) delete recordOf(world).bossBest[level];
  });
}
