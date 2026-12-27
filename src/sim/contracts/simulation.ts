import type { ContentIndex } from './content';
import type { SimEvent } from './events';
import type { PlayerCommand } from './input';
import type { LevelDef } from './level';
import type { Modifiers } from './modifiers';
import type { PlayerProfile } from './profile';
import type { RoomSeals } from './seals';
import type { WorldView } from './view';

export interface Simulation {
  readonly view: WorldView;
  /** Exactly one tick. */
  step(cmd: PlayerCommand): void;
  /** Events since the previous drain. */
  drainEvents(): SimEvent[];
  applyUpgrade(id: string): void;
  /** Progress to persist (and to build the next Simulation from after death). */
  snapshotProfile(): PlayerProfile;
  /** Digest of the gameplay state; equal seeds and commands give equal hashes. */
  stateHash(): string;
  /** The shadow seals of this room, as they stand now. */
  roomSeals(): RoomSeals;
  /** Books the room and emits `room:exit` without the hero walking to the door (the finale). */
  leaveRoom(): void;
}

export interface SimulationOptions {
  level: LevelDef;
  seed: number;
  profile: PlayerProfile;
  content: ContentIndex;
  /** Difficulty and shift conditions; read live, never copied. Omitted: `NO_MODIFIERS`. */
  modifiers?: Readonly<Modifiers>;
}
