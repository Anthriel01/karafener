/** The death moment as the game runs it (DESIGN §11): shorter from the second fall in a room. */
import type { GameRenderer } from '../render';
import { emptyCommand } from '../sim/contracts/input';
import type { Simulation } from '../sim/contracts/simulation';
import type { EntityId, Vec2 } from '../sim/contracts/types';
import type { FixedLoop } from '../core/fixedLoop';
import type { Ui } from '../ui';
import { DEATH, deathStage } from './deathMoment';

export function createDeathScene() {
  let ms = 0;
  let speed = 1;
  let killer: { id: EntityId | null; pos: Vec2 } = { id: null, pos: { x: 0, z: 0 } };
  let room = '';
  /** Rooms the hero has already fallen in. */
  const fallenIn = new Set<string>();

  return {
    /** How much faster than the first time this one plays. */
    get speed() {
      return speed;
    },
    get skippable() {
      return ms >= DEATH.skipAfterMs;
    },
    begin(levelId: string, by: { id: EntityId | null; pos: Vec2 }): void {
      ms = 0;
      room = levelId;
      killer = by;
      speed = fallenIn.has(levelId) ? DEATH.totalMs / DEATH.againMs : 1;
    },
    end(): void {
      fallenIn.add(room);
    },
    /** One frame of it; `true` once it has played out. Returns the loop's alpha while the world crawls. */
    step(
      frameMs: number,
      deps: { sim: Simulation; loop: FixedLoop; renderer: GameRenderer; ui: Ui },
    ): { done: boolean; alpha: number | null } {
      const { sim, loop, renderer, ui } = deps;
      ms += frameMs;
      const at = ms * speed;
      if (at >= DEATH.totalMs) return { done: true, alpha: null };
      const stage = deathStage(at);
      let alpha: number | null = null;
      if (stage.simRate > 0) {
        const still = emptyCommand();
        alpha = loop.advance(frameMs * stage.simRate, () => {
          sim.step(still);
          renderer.handleEvents(sim.drainEvents(), sim.view);
        });
      }
      const pos = sim.view.actors.find((a) => a.id === killer.id)?.pos ?? killer.pos;
      renderer.setDeathFade?.(stage.dark, pos);
      ui.updateDeath?.({ word: stage.word, black: stage.black });
      return { done: false, alpha };
    },
  };
}
