/**
 * The last scene (V1-V3 §5: the last blow is not a dagger). The sim tells its beats; this keeps the
 * clock between them: the HUD stands down, the one key is named only to a hero who does not move, a
 * name glints over each lamp as it goes out, the shades of every try walk home with them, and then
 * the story closes. No word is written on the stage.
 */
import type { AudioEngine } from '../audio';
import { FINALE_SCENE } from '../content/cinematics';
import type { GameRenderer } from '../render';
import { FINALE_ECHO } from '../sim/bosses/mechanics/finale';
import type { ContentIndex } from '../sim/contracts/content';
import type { PlayerCommand } from '../sim/contracts/input';
import type { SimEvent } from '../sim/contracts/events';
import type { Vec2 } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import type { Ui } from '../ui';
import type { createArena } from './arena';
import { createProjector } from './projector';
import type { ShadeTrack } from './shades';

export interface FinaleDeps {
  ui: Ui;
  renderer: GameRenderer;
  audio: AudioEngine;
  arena: ReturnType<typeof createArena>;
  /** Where on the page a name lit over `pos` belongs; `null` without a page. */
  over(pos: Readonly<Vec2>): { x: number; y: number } | null;
}

/** Height of a lamp's flame over the floor, metres: where its name glints. */
const LAMP_M = 2.1;

export function overLamps(page: {
  renderer: GameRenderer;
  viewport?(): { width: number; height: number };
  content: ContentIndex;
}): FinaleDeps['over'] {
  return (pos) => {
    if (!page.viewport) return null;
    const { width, height } = page.viewport();
    const pitch = page.content.balance.presentation.cameraPitchDeg;
    return createProjector((x, y) => page.renderer.screenToGround(x, y), width, height, pitch)(pos, LAMP_M);
  };
}

export type FinaleBeat = Extract<SimEvent, { type: 'boss:finale' }>;

/** The finale's lock on the last wick arrives as one more phase: nothing shows or says it. */
export function withoutLock(events: SimEvent[]): SimEvent[] {
  const kneels = events.some((e) => e.type === 'boss:finale' && e.stage === 'kneel');
  return kneels ? events.filter((e) => e.type !== 'boss:phase') : events;
}

export function createFinale(deps: FinaleDeps) {
  let at: 'off' | 'kneeling' | 'falling' | 'dark' = 'off';
  let idleMs = 0;
  let named = false;
  let darkMs = 0;

  /** `pile`: the run's shades of this arena; returns it with this try added, when it changes. */
  function beat(event: FinaleBeat, pile: readonly ShadeTrack[] | undefined): ShadeTrack[] | null {
    switch (event.stage) {
      case 'kneel':
        at = 'kneeling';
        deps.ui.setFinale?.(true);
        deps.ui.setAction?.(null);
        break;
      case 'absorbed':
        at = 'falling';
        deps.ui.setAction?.(null);
        return deps.arena.join(pile);
      case 'lamp-out': {
        const spot = deps.over(event.pos);
        if (spot) deps.ui.glint?.(spot.x, spot.y);
        break;
      }
      case 'done':
        at = 'dark';
        break;
    }
    return null;
  }

  return {
    get active() {
      return at !== 'off';
    },
    reset(): void {
      if (at !== 'off') {
        deps.ui.setFinale?.(false);
        deps.ui.setAction?.(null);
      }
      at = 'off';
      idleMs = darkMs = 0;
      named = false;
    },
    beat,
    /** A tick's events; the run's shades of this arena gain this try when it swallows its shadow. */
    hear(events: readonly SimEvent[], piles: Record<string, ShadeTrack[]> | undefined, levelId: string): void {
      for (const event of events) {
        if (event.type !== 'boss:finale') continue;
        const pile = beat(event, piles?.[levelId]);
        if (pile && piles) piles[levelId] = pile;
      }
    },
    /** Kneeling, Q takes the shadow wherever the pointer is: nothing else is asked of the player. */
    aim(cmd: PlayerCommand, view: WorldView): PlayerCommand {
      if (at !== 'kneeling' || !cmd.absorb) return cmd;
      const shadow = view.echoes.find((e) => e.id === FINALE_ECHO);
      return shadow ? { ...cmd, aim: { x: shadow.pos.x, z: shadow.pos.z } } : cmd;
    },
    /** Once per sim tick. */
    listen(cmd: Readonly<PlayerCommand>, tickMs: number): void {
      if (at !== 'kneeling' || named) return;
      idleMs = cmd.absorb || cmd.move.x !== 0 || cmd.move.z !== 0 ? 0 : idleMs + tickMs;
      if (idleMs < FINALE_SCENE.hintAfterMs) return;
      named = true;
      // The key alone: no label.
      deps.ui.setAction?.({ key: 'Q', label: '' });
    },
    /** Once per frame. `true` once: the lamps are out, the shades are home, the dark has stood. */
    closes(frameMs: number, view: WorldView): boolean {
      if (at === 'off') return false;
      if (deps.arena.walk(frameMs, view)) {
        const pos = view.player.pos;
        deps.renderer.handleEvents([{ type: 'ability:absorbed', kind: 'echo', pos, emberGain: 0, tick: view.tick }], view);
        deps.audio.play('echo');
      }
      if (at !== 'dark' || deps.arena.walking) return false;
      darkMs += frameMs;
      if (darkMs < FINALE_SCENE.holdMs) return false;
      at = 'off';
      return true;
    },
  };
}
