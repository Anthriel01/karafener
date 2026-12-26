/** Owner: engineer B. Absorb (with preview), shadow step, arrow draw, mend, echoes. */
import type { System } from '../contracts/system';
import { updateAbsorb } from './absorb';
import { updateDash } from './dash';
import { updateDraw } from './draw';
import { updateMend } from './mend';

export function createAbilitySystem(): System {
  return {
    id: 'abilities',
    update(world, cmd, dtMs) {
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
