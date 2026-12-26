/**
 * The opening, the boss card and a district's picture (content/cinematics.ts). Pictures only, apart
 * from a name; and the shadows' return, which is played by the world behind a clear sheet.
 * Their files are requested when the screen is built, never before.
 */
import { BOSS_NAME_SIDE, OPENING, STILL_CARDS } from '../../content/cinematics';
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
  const still = STILL_CARDS.includes(model.id);
  const shot = still ? art('shot on', `art/motion/boss-${model.id}-poster.jpg`) : clip('shot on', `boss-${model.id}`, true);
  // The name sits in the painting's dark third.
  const name = el('h2', `card-name ${BOSS_NAME_SIDE[model.id] ?? 'left'}`, model.name);
  const screen = { ...cinematic(callbacks, shot, name), update() {} };
  screen.element.classList.add(`card-${model.id}`);
  return screen;
}

export function zoneScreen(model: ModelOf<'zone'>, callbacks: UiCallbacks): CinematicScreen {
  const shot = art('shot on', model.art);
  return { ...cinematic(callbacks, shot, el('h2', 'zone-name', model.name)), update() {} };
}

export function shadesScreen(callbacks: UiCallbacks): CinematicScreen {
  const screen = { ...cinematic(callbacks), update() {} };
  screen.element.classList.add('clear');
  return screen;
}
