/** Owner: engineer D. Turns events and the world view into sound and music. */
import type { SimEvent } from '../sim/contracts/events';
import type { WorldView } from '../sim/contracts/view';
import { createEngine, type Volumes } from './engine';
import { resolveCues } from './mapping';
import { createMusicDirector, musicTarget, type AudioMode, type MusicState } from './music';
import type { LoopId, SoundId } from './sounds';
import { spatialise } from './spatial';

export type { Volumes } from './engine';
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
  setVolumes(volumes: Volumes): void;
  /** Tab hidden: stop the clock of the audio device. */
  suspend(): void;
  dispose(): void;
}

const MUSIC_LOOPS: Partial<Record<MusicState, LoopId>> = {
  calm: 'music-calm',
  searching: 'music-searching',
  alerted: 'music-alerted',
  boss: 'music-boss',
  ending: 'music-ending',
};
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

  const emit = (sound: SoundId, at: { x: number; z: number } | null, view: WorldView) => {
    if (!at) return engine.play(sound);
    const { gain, pan } = spatialise(at, view.player.pos, options.cameraYawDeg);
    engine.play(sound, gain, pan);
  };

  return {
    unlock: () => engine.unlock(),
    handleEvents(events, view) {
      for (const cue of resolveCues(events, view)) emit(cue.sound, cue.at, view);
    },
    update(view, mode, frameMs) {
      if (!engine.context) return;
      engine.setBed(BED[mode] ?? 1);
      const state = director.update(musicTarget(mode, view.actors), frameMs);
      for (const [name, loop] of Object.entries(MUSIC_LOOPS)) engine.setLoop(loop, name === state ? 1 : 0);
      engine.setLoop('amb-harbour', mode === 'ending' ? 0.4 : mode === 'dead' ? 0.3 : 1);

      const live = mode === 'playing';
      const relighting = live && view.lamps.find((l) => l.relightProgress > 0);
      engine.setLoop('amb-fire', relighting ? spatialise(relighting.pos, view.player.pos, options.cameraYawDeg).gain : 0);

      // Drawing the bow has no event: watch the draw strength leave zero.
      if (live && !drawing && view.player.drawFraction > 0) engine.play('bow-draw');
      drawing = view.player.drawFraction > 0;

      // An empty lantern: a low pulse.
      heartbeatMs = live && view.player.alive && view.player.embers === 0 ? heartbeatMs + frameMs : 0;
      if (heartbeatMs >= HEARTBEAT_MS) {
        heartbeatMs = 0;
        engine.play('heartbeat');
      }

      // Searching guards mutter to themselves.
      murmurMs = live ? murmurMs + frameMs : 0;
      if (murmurMs >= MURMUR_MS) {
        murmurMs = 0;
        const searching = view.actors.find((a) => a.alive && a.awareness === 'searching');
        if (searching) emit('murmur', searching.pos, view);
      }
      engine.tick();
    },
    play: (sound) => engine.play(sound),
    setVolumes: (volumes) => engine.setVolumes(volumes),
    suspend: () => engine.suspend(),
    dispose: () => engine.close(),
  };
}
