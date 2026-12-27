/**
 * Composition root of the sim: the one place that knows the system order and wires the services.
 * Order matters: abilities/ai/bosses/combat set intents and motion, then movement, then the world
 * reacts (projectiles, light), then perception judges the result, then progression books it.
 */
import { createAbilitySystem } from './abilities';
import { createAiSystem, createAlertService, createShadeSystem } from './ai';
import { createBossSystem } from './bosses';
import { createCombatSystem } from './combat';
import { emptyCommand } from './contracts/input';
import type { SimServices } from './contracts/services';
import type { Simulation, SimulationOptions } from './contracts/simulation';
import type { System } from './contracts/system';
import { TICK_MS } from './contracts/types';
import { createFrameSystem } from './frame';
import { createLawSystem } from './law';
import { createLightService, createLightSystem } from './light';
import { createMovementSystem } from './movement';
import { createNavService } from './nav';
import { createPerceptionSystem } from './perception';
import { createProgressionService, createProgressionSystem, roomSeals } from './progression';
import { leaveNow } from './progression/places';
import { createProjectileSystem } from './projectiles';
import { createScreenSystem } from './screens';
import { createShortcutSystem, runRoom } from './shortcuts';
import { createSoundSystem } from './sound';
import { createTensionSystem } from './tension';
import { createZemheriSystem } from './zemheri';
import { hashWorld } from './world/hash';
import { World } from './world/World';

export function createSystems(): System[] {
  return [
    createFrameSystem(),
    createAbilitySystem(),
    createAiSystem(),
    createBossSystem(),
    createCombatSystem(),
    createMovementSystem(),
    createProjectileSystem(),
    createSoundSystem(),
    createZemheriSystem(),
    createScreenSystem(),
    createShortcutSystem(),
    createLightSystem(),
    createShadeSystem(),
    createLawSystem(),
    createPerceptionSystem(),
    createTensionSystem(),
    createProgressionSystem(),
  ];
}

export function createSimulation(options: SimulationOptions): Simulation {
  const { content } = options;
  const level = runRoom(options.level);
  const services: SimServices = {
    light: createLightService(level, content.balance),
    nav: createNavService(level),
    alert: createAlertService(),
    progression: createProgressionService(),
  };
  const world = new World({ ...options, level }, services);
  const systems = createSystems();
  for (const system of systems) system.init?.(world);
  // Bodies stand in their light before the first tick, too.
  createLightSystem().update(world, emptyCommand(), 0);
  createShadeSystem().update(world, emptyCommand(), 0);

  return {
    view: world,
    step(cmd) {
      for (const system of systems) system.update(world, cmd, TICK_MS);
      world.tick++;
    },
    drainEvents: () => world.events.drain(),
    applyUpgrade: (id) => services.progression.applyUpgrade(world, id),
    snapshotProfile: () => services.progression.snapshotProfile(world),
    stateHash: () => hashWorld(world),
    roomSeals: () => roomSeals(world),
    leaveRoom: () => leaveNow(world),
  };
}
