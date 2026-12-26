/** Owner: engineer D. Turns events and the world view into sound and music. */
import { LANTERN_PULSE } from '../content/cinematics';
import type { SimEvent } from '../sim/contracts/events';
import type { Vec2 } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import { createEngine, type Volumes } from './engine';
import { resolveCues } from './mapping';
import { bossBrink, DEATH_CUES, lastBreath, NEAR_MISS, PEAKS, SINK_S, type PeakId } from './moments';
import { createMusicDirector, fadeSeconds, musicTarget, type AudioMode } from './music';
import { LOOPS, type LoopId, type SoundId } from './sounds';
import { fireLevel, spatialise, type Reach } from './spatial';
import { loopsNear, themeFor } from './themes';

export type { Volumes } from './engine';
export type { PeakId } from './moments';
export type { AudioMode } from './music';
export type { SoundId } from './sounds';

export interface AudioEngine {
  /** Call from a user gesture (browser autoplay rule). */
  unlock(): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
  /** Once per rendered frame: music layers, ambience and sounds that follow state, not events. */
  update(view: WorldView, mode: AudioMode, frameMs: number): void;
  /** Menu sounds. */
  play(sound: SoundId): void;
  /** A sound from a place in the world. */
  playAt(sound: SoundId, pos: Readonly<Vec2>, view: WorldView): void;
  /** A held breath of silence, then the peak. */
  peak(id: PeakId): void;
  /** The death moment begins; `speed` > 1 plays it faster (a repeat in the same room). */
  die(speed?: number): void;
  /** Control is back after it (also when it was skipped). */
  revive(): void;
  setVolumes(volumes: Volumes): void;
  /** Tab hidden: stop the clock of the audio device. */
  suspend(): void;
  dispose(): void;
}

const HEARTBEAT_MS = 1500;
const MURMUR_MS = 3800;
/** Music level behind menus. */
const BED: Partial<Record<AudioMode, number>> = { paused: 0.35, upgrade: 0.5 };

export function createAudio(options: { cameraYawDeg: number; volumes: Volumes }): AudioEngine {
  const engine = createEngine(options.volumes);
  const director = createMusicDirector();
  let heartbeatMs = 0;
  let murmurMs = 0;
  let drawing = false;
  let warmed = false;
  /** The room whose music, and whose neighbours', has been asked for. */
  let near = '';
  /** How long the lantern has been full. */
  let fullMs = 0;

  const playAt = (sound: SoundId, at: Readonly<Vec2>, view: WorldView, reach?: Readonly<Reach>) => {
    const { gain, pan } = spatialise(at, view.player.pos, options.cameraYawDeg, reach);
    engine.play(sound, { gain, pan });
  };

  const peak = (id: PeakId) => {
    const { hushMs, sound } = PEAKS[id];
    engine.hush(hushMs / 1000);
    engine.play(sound, { delay: hushMs / 1000 });
  };

  return {
    unlock: () => engine.unlock(),
    handleEvents(events, view) {
      for (const cue of resolveCues(events, view)) {
        if (cue.at) playAt(cue.sound, cue.at, view, cue.reach);
        else engine.play(cue.sound);
      }
      const isBoss = (id: number) => view.actors.some((a) => a.id === id && a.isBoss);
      for (const event of events) {
        if (event.type === 'secret:found') peak('secret');
        else if (event.type === 'death' && isBoss(event.actorId)) peak('boss-final');
        else if (event.type === 'actor:extinguished' && isBoss(event.actorId)) peak('boss-absorb');
        else if (event.type === 'suspicion:near-miss') {
          engine.dip(NEAR_MISS.muffleHz, NEAR_MISS.muffleS);
          engine.play('heartbeat', { delay: NEAR_MISS.heartbeatS, cue: true });
          engine.play('breath', { delay: NEAR_MISS.breathS, cue: true, gain: 0.8 });
        }
      }
    },
    update(view, mode, frameMs) {
      if (!engine.context) return;
      engine.setBed(BED[mode] ?? 1);
      // Only the title's two loops are fetched up front; a district comes as the player nears it.
      if (mode === 'playing') {
        if (!warmed) {
          warmed = true;
          engine.preloadLate();
        }
        const next = view.level.exits.map((exit) => exit.to);
        const key = [view.level.id, ...next].join(' ');
        if (key !== near) {
          near = key;
          engine.preload(loopsNear(view.level.id, next));
        }
      }
      // The title plays the story's first theme, wherever the saved run stands.
      const theme = themeFor(mode === 'title' ? '' : view.level.id);
      // The death moment leaves the layers where they are: the music comes back from there.
      if (mode !== 'dead') {
        const from = director.state;
        const state = director.update(musicTarget(mode, view.actors), frameMs);
        const fade = fadeSeconds(from, state);
        const mix = state === 'ending' ? { 'music-ending': 1 } : (theme.music[state] ?? {});
        for (const loop of Object.keys(LOOPS) as LoopId[]) {
          if (loop.startsWith('music')) engine.setLoop(loop, mix[loop as keyof typeof mix] ?? 0, fade);
        }
      }
      const air = mode === 'ending' ? (['amb-harbour', 0.4] as const) : theme.air;
      for (const loop of Object.keys(LOOPS) as LoopId[]) {
        if (loop.startsWith('amb') && loop !== 'amb-fire') engine.setLoop(loop, loop === air[0] ? air[1] : 0);
      }

      const live = mode === 'playing';
      engine.setLoop('amb-fire', live ? fireLevel(view.lamps, view.player.pos, options.cameraYawDeg) : 0);
      engine.tension(live && lastBreath(view.player), live && bossBrink(view.actors));

      // Drawing the bow has no event: watch the draw strength leave zero.
      if (live && !drawing && view.player.drawFraction > 0) engine.play('bow-draw');
      drawing = view.player.drawFraction > 0;

      // An empty lantern, or nearly gone: a low pulse.
      const faint = lastBreath(view.player);
      heartbeatMs = live && view.player.alive && (view.player.embers === 0 || faint) ? heartbeatMs + frameMs : 0;
      if (heartbeatMs >= (faint ? HEARTBEAT_MS * 0.6 : HEARTBEAT_MS)) {
        heartbeatMs = 0;
        engine.play('heartbeat', { cue: true });
      }

      // A full lantern's glass beats, fading, then holds still (in step with the HUD).
      const was = fullMs;
      fullMs = live && view.player.lanternExposed ? fullMs + frameMs : 0;
      const beat = (ms: number) => Math.ceil(ms / LANTERN_PULSE.beatMs);
      if (fullMs > 0 && fullMs < LANTERN_PULSE.forMs && beat(fullMs) > beat(was)) {
        engine.play('lantern-pulse', { gain: 1 - 0.7 * (fullMs / LANTERN_PULSE.forMs) });
      }

      // Searching guards mutter to themselves.
      murmurMs = live ? murmurMs + frameMs : 0;
      if (murmurMs >= MURMUR_MS) {
        murmurMs = 0;
        const searching = view.actors.find((a) => a.alive && a.awareness === 'searching');
        if (searching) playAt('murmur', searching.pos, view);
      }
      engine.tick();
    },
    play: (sound) => engine.play(sound),
    playAt,
    peak,
    die(speed = 1) {
      engine.sink(SINK_S / speed);
      for (const cue of DEATH_CUES) engine.play(cue.sound, { delay: cue.at / speed, gain: cue.gain ?? 1, cue: true });
    },
    revive: () => engine.surface(),
    setVolumes: (volumes) => engine.setVolumes(volumes),
    suspend: () => engine.suspend(),
    dispose: () => engine.close(),
  };
}
