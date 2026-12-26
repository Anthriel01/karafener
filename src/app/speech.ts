/** Watchmen's voices and the few words over their heads. */
import type { AudioEngine, SoundId } from '../audio';
import type { BarkVoice } from '../content/barks';
import { t } from '../content/strings';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import type { WorldView } from '../sim/contracts/view';
import type { SpeechBubble, Ui } from '../ui';
import { createBarkDirector } from './barks';
import { createProjector } from './projector';

/** Where words hang, metres above the feet. */
const HEAD_M = 2.15;
const BOSS_HEAD_M = 2.9;

const VOICES: Record<Exclude<BarkVoice, 'none'>, SoundId> = {
  mutter: 'voice-mutter',
  ask: 'voice-ask',
  tired: 'voice-tired',
  boss: 'boss-lost',
};

export interface SpeechDeps {
  audio: AudioEngine;
  ui: Ui;
  content: ContentIndex;
  screenToGround(x: number, y: number): { x: number; z: number };
  /** Size of the page; without it no words hang over actors. */
  viewport?(): { width: number; height: number };
}

export function createSpeech(deps: SpeechDeps) {
  const director = createBarkDirector();

  const projector = () => {
    if (!deps.viewport) return null;
    const { width, height } = deps.viewport();
    return createProjector(deps.screenToGround, width, height, deps.content.balance.presentation.cameraPitchDeg);
  };

  return {
    observe: (events: readonly SimEvent[], view: WorldView) => director.observe(events, view),
    reset: () => director.reset(),
    /** `words`: the player wants text, not only voices. */
    update(frameMs: number, view: WorldView, alpha: number, words: boolean): void {
      const { voices, lines } = director.update(frameMs, view);
      for (const cue of voices) {
        const actor = view.actors.find((a) => a.id === cue.actorId);
        if (actor) deps.audio.playAt(VOICES[cue.voice], actor.pos, view);
      }
      const project = words && lines.length ? projector() : null;
      const bubbles: SpeechBubble[] = [];
      for (const line of project ? lines : []) {
        const actor = view.actors.find((a) => a.id === line.actorId);
        if (!actor) continue;
        const pos = {
          x: actor.prevPos.x + (actor.pos.x - actor.prevPos.x) * alpha,
          z: actor.prevPos.z + (actor.pos.z - actor.prevPos.z) * alpha,
        };
        const rise = actor.height - view.player.height + (actor.isBoss ? BOSS_HEAD_M : HEAD_M);
        const at = project?.(pos, rise);
        if (at) bubbles.push({ id: line.actorId, text: t(line.key), ...at });
      }
      deps.ui.updateBarks?.(bubbles);
    },
  };
}
