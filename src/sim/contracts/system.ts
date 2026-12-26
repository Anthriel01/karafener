import type { PlayerCommand } from './input';
import type { SimWorld } from './world';

export interface System {
  readonly id: string;
  /** Called once after the world is built; subscribe to events here. */
  init?(world: SimWorld): void;
  /** One fixed step. `dtMs` is the step length in milliseconds. */
  update(world: SimWorld, cmd: PlayerCommand, dtMs: number): void;
}
