/**
 * A boss arena's memory: the path of the try under way, and, once the boss is out, the replay of all
 * of them (DESIGN §12). The app decides when to call; this keeps the clock of the scene.
 */
import { SHADE_BOSSES } from '../content/cinematics';
import { FINALE } from '../content/animsets/data/timing';
import { shadeStage, prepareShades } from '../render/vfx/shades';
import type { WorldView } from '../sim/contracts/view';
import { createShadeRecorder, playback, shadeFrames, type ShadeTrack } from './shades';

/** The boss's last fire is drunk and a breath taken before the arena goes dark. */
const AFTER_FINALE_MS = FINALE.still + FINALE.pullSpan + FINALE.dark + 500;
/** Darkness falls and lifts over this long. */
const FALL_MS = 800;
const LIFT_MS = 400;
/** A key held from the fight must not skip the scene. */
const SKIP_AFTER_MS = 600;

export interface ReplayStep {
  /** For the renderer's darkening, 0..1. */
  dark: number;
  /** The frame on which they reach the lantern. */
  drink: boolean;
  done: boolean;
}

export function createArena() {
  const recorder = createShadeRecorder();
  let tracks: ShadeTrack[] = [];
  let wait = -1;
  let ms = 0;
  /** The walk is under way inside the finale, on the stage itself. */
  let joined = false;

  const inArena = (view: WorldView) => view.actors.some((a) => a.isBoss && a.alive && SHADE_BOSSES.includes(a.defId));

  return {
    /** The replay is due: nothing else may take the screen first. */
    get waiting() {
      return wait >= 0;
    },
    get skippable() {
      return ms >= SKIP_AFTER_MS;
    },
    reset(): void {
      recorder.reset();
      wait = -1;
      ms = 0;
      joined = false;
      tracks = [];
      shadeStage.frames = [];
    },
    /** A room was entered: fetch what the walkers are made of while the fight is still ahead. */
    enter(view: WorldView): void {
      if (inArena(view)) prepareShades();
    },
    /** Once per sim tick. */
    sample(view: WorldView): void {
      if (view.player.alive && inArena(view)) recorder.sample(view.tick, view.player.pos);
    },
    /** A try ended in death: it joins the pile. */
    fell(pile: readonly ShadeTrack[] | undefined): ShadeTrack[] {
      return recorder.commit(pile ?? []);
    },
    /**
     * The walk starts now, as part of the scene on screen: no darkening, no screen of its own.
     * Returns the pile with this try on it.
     */
    join(pile: readonly ShadeTrack[] | undefined): ShadeTrack[] {
      tracks = recorder.commit(pile ?? []);
      joined = tracks.length > 0;
      ms = 0;
      return tracks;
    },
    get walking() {
      return joined && ms < playback.totalMs;
    },
    /** Once per frame; `true` on the frame the joined walk reaches the lantern. */
    walk(frameMs: number, view: WorldView): boolean {
      if (!joined || ms >= playback.totalMs) return false;
      const before = ms;
      ms += frameMs;
      shadeStage.frames = ms < playback.totalMs ? shadeFrames(tracks, ms, view.player.pos) : [];
      return before < playback.walkMs && ms >= playback.walkMs;
    },
    /** The boss went out. Returns the pile with this try on it, or `null` if this arena has no replay. */
    won(defId: string, pile: readonly ShadeTrack[] | undefined): ShadeTrack[] | null {
      if (!SHADE_BOSSES.includes(defId)) return null;
      if (joined) return tracks;
      tracks = recorder.commit(pile ?? []);
      wait = tracks.length > 0 ? AFTER_FINALE_MS : -1;
      return tracks;
    },
    /** While playing; `true` when the replay should take the screen now. */
    due(frameMs: number, hurry: boolean): boolean {
      if (wait < 0) return false;
      wait = hurry ? 0 : Math.max(0, wait - frameMs);
      if (wait > 0) return false;
      wait = -1;
      ms = 0;
      return true;
    },
    step(frameMs: number, view: WorldView): ReplayStep {
      const before = ms;
      ms += frameMs;
      shadeStage.frames = shadeFrames(tracks, ms, view.player.pos);
      const fall = Math.min(1, ms / FALL_MS);
      const lift = Math.min(1, Math.max(0, (playback.totalMs - ms) / LIFT_MS));
      return {
        dark: Math.min(fall, lift),
        drink: before < playback.walkMs && ms >= playback.walkMs,
        done: ms >= playback.totalMs,
      };
    },
    end(): void {
      tracks = [];
      ms = 0;
      shadeStage.frames = [];
    },
  };
}
