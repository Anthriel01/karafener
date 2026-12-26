/** Owner: engineer B. Absorb (with preview), shadow step, arrow draw, mend, echoes. */
import type { System } from '../contracts/system';
import type { SimWorld } from '../contracts/world';
import { updateAbsorb } from './absorb';
import { updateDash } from './dash';
import { updateDraw } from './draw';
import { updateMend } from './mend';

/** "Tek Fitil" shrinks the lantern, whatever the cards say. */
function holdLantern({ player, modifiers }: SimWorld): void {
  player.emberCap = modifiers.emberCap ?? player.stats.emberCap;
  player.embers = Math.min(player.embers, player.emberCap);
}

export function createAbilitySystem(): System {
  return {
    id: 'abilities',
    init: holdLantern,
    update(world, cmd, dtMs) {
      holdLantern(world);
      if (!world.player.alive) {
        world.absorbPreview = null;
        return;
      }
      updateDash(world, cmd, dtMs);
      updateMend(world, cmd, dtMs);
      updateDraw(world, cmd, dtMs);
      updateAbsorb(world, cmd);
    },
  };
}
