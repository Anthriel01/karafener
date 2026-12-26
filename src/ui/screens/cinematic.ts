/**
 * The opening and the boss card (content/cinematics.ts). Pictures only, apart from the boss's name.
 * Their files are requested when the screen is built, never before.
 */
import { OPENING } from '../../content/cinematics';
import { art, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export type CinematicScreen = Screen & { update(ms: number): void };

/** A silent clip over its poster; the poster stays when the clip cannot play. */
function clip(className: string, name: string, loop: boolean): HTMLVideoElement {
  const video = el('video', className);
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.loop = loop;
  video.poster = `art/motion/${name}-poster.jpg`;
  for (const type of ['webm', 'mp4']) {
    const source = el('source');
    source.src = `art/motion/${name}.${type}`;
    source.type = `video/${type}`;
    video.append(source);
  }
  return video;
}

function cinematic(callbacks: UiCallbacks, ...children: HTMLElement[]) {
  const element = el('section', 'screen-cinematic', ...children);
  element.addEventListener('pointerdown', (event) => {
    // The click ends the picture and nothing else: no blade swings behind it.
    event.preventDefault();
    callbacks.onSkipCinematic();
  });
  const onKey = (event: KeyboardEvent) => {
    if (!event.repeat) callbacks.onSkipCinematic();
    return true;
  };
  return { element, onKey };
}

export function openingScreen(callbacks: UiCallbacks): CinematicScreen {
  const shots = [clip('shot', 'story-1', false), art('shot', 'art/story-2.jpg'), art('shot', 'art/story-3.jpg')];
  return {
    ...cinematic(callbacks, ...shots),
    update(ms) {
      shots.forEach((shot, i) => shot.classList.toggle('on', ms >= (OPENING.shotsAtMs[i] ?? 0)));
    },
  };
}

export function bossCardScreen(model: ModelOf<'bossCard'>, callbacks: UiCallbacks): CinematicScreen {
  const shot = clip('shot on', `boss-${model.id}`, true);
  return { ...cinematic(callbacks, shot, el('h2', 'card-name', model.name)), update() {} };
}
