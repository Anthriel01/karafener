/** Owner: engineer D. Event → sound mapping. Skeleton: silent, but unlocks the AudioContext on a gesture. */
import type { SimEvent } from '../sim/contracts/events';
import type { WorldView } from '../sim/contracts/view';

export interface AudioEngine {
  /** Call from a user gesture (browser autoplay rule). */
  unlock(): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

export function createAudio(): AudioEngine {
  let context: AudioContext | null = null;
  let muted = false;
  return {
    unlock() {
      if (muted || typeof AudioContext === 'undefined') return;
      context ??= new AudioContext();
      void context.resume();
    },
    handleEvents: () => {},
    setMuted(value) {
      muted = value;
      if (value) void context?.suspend();
    },
    dispose() {
      void context?.close();
      context = null;
    },
  };
}
