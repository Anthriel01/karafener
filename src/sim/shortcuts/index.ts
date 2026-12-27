/** Owner: engineer M. Opens a room's gate for whoever reaches its winch. */
import { rectContains } from '../../core/geometry';
import type { LevelDef } from '../contracts/level';
import { shortcutKey } from '../contracts/shortcuts';
import type { System } from '../contracts/system';

/** A room with a gate is played on its own copy: opening it must never touch the shared room. */
export function runRoom(def: LevelDef): LevelDef {
  return def.shortcuts?.length ? { ...def, blockers: [...def.blockers], room: def } : def;
}

export function createShortcutSystem(): System {
  return {
    id: 'shortcuts',
    update(world) {
      const { level, player } = world;
      if (!level.room || !player.alive) return;
      for (const { id, trigger, gate } of level.shortcuts ?? []) {
        const at = level.blockers.indexOf(gate);
        if (at < 0 || !rectContains(trigger, player.pos)) continue;
        level.blockers.splice(at, 1);
        world.state.get(shortcutKey).opened.push(id);
        world.services.light.reset?.();
        // The same as a torn screen to the route finder: build the grids again.
        world.services.nav.openScreen?.(id);
        const { x, z, w, d } = gate.rect;
        world.emit('shortcut:opened', { id, pos: { x: x + w / 2, z: z + d / 2 } });
      }
    },
  };
}
