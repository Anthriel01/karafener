/** Owner: engineer A. Behaviour selection and lamp responses. */
import type { AlertService } from '../contracts/services';
import type { System } from '../contracts/system';

export function createAiSystem(): System {
  return { id: 'ai', update: () => {} };
}

/** Skeleton: only the lamp's living keeper responds; no alarm ladder yet. */
export function createAlertService(): AlertService {
  return {
    lampResponders(world, lampId) {
      const keeperId = world.lamp(lampId)?.keeperId ?? null;
      const keeper = keeperId === null ? undefined : world.actor(keeperId);
      return { actorIds: keeper?.alive ? [keeper.id] : [], step: 1 };
    },
  };
}
