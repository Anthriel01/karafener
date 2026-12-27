/**
 * The opening, the boss card and a district's picture (content/cinematics.ts). Pictures only, apart
 * from a name; and the shadows' return, which is played by the world behind a clear sheet.
 * A clip is read as bytes and played from memory: its file has no video extension, so a download
 * manager leaves it alone.
 */
import { BOSS_NAME_SIDE, OPENING, STILL_CARDS } from '../../content/cinematics';
import { art, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export type CinematicScreen = Screen & { update(ms: number): void };

type Read = (url: string) => Promise<ArrayBuffer>;

export type ClipKind = 'webm' | 'mp4';
export const clipUrl = (name: string, kind: ClipKind): string => `art/motion/${name}.${kind[0]}.kfa`;
export const clipKind = (): ClipKind => (document.createElement('video').canPlayType('video/webm') ? 'webm' : 'mp4');

/** A silent clip over its poster; the poster stays when the clip cannot play. */
function clip(className: string, name: string, loop: boolean, read: Read) {
  const video = el('video', className);
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.loop = loop;
  video.poster = `art/motion/${name}-poster.jpg`;
  const kind = clipKind();
  let url = '';
  let gone = false;
  read(clipUrl(name, kind)).then(
    (bytes) => {
      if (gone) return;
      url = URL.createObjectURL(new Blob([bytes], { type: `video/${kind}` }));
      video.src = url;
    },
    () => {},
  );
  const dispose = () => {
    gone = true;
    if (url) URL.revokeObjectURL(url);
  };
  return { video, dispose };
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

export function openingScreen(callbacks: UiCallbacks, read: Read): CinematicScreen {
  const first = clip('shot', 'story-1', false, read);
  const shots = [first.video, art('shot', 'art/story-2.jpg'), art('shot', 'art/story-3.jpg')];
  return {
    ...cinematic(callbacks, ...shots),
    dispose: first.dispose,
    update(ms) {
      shots.forEach((shot, i) => shot.classList.toggle('on', ms >= (OPENING.shotsAtMs[i] ?? 0)));
    },
  };
}

export function bossCardScreen(model: ModelOf<'bossCard'>, callbacks: UiCallbacks, read: Read): CinematicScreen {
  const moving = STILL_CARDS.includes(model.id) ? null : clip('shot on', `boss-${model.id}`, true, read);
  const shot = moving?.video ?? art('shot on', `art/motion/boss-${model.id}-poster.jpg`);
  // The name sits in the painting's dark third.
  const name = el('h2', `card-name ${BOSS_NAME_SIDE[model.id] ?? 'left'}`, model.name);
  const screen = { ...cinematic(callbacks, shot, name), update() {}, dispose: () => moving?.dispose() };
  screen.element.classList.add(`card-${model.id}`);
  return screen;
}

export function zoneScreen(model: ModelOf<'zone'>, callbacks: UiCallbacks): CinematicScreen {
  const shot = art('shot on', model.art);
  return { ...cinematic(callbacks, shot, el('h2', 'zone-name', model.name)), update() {} };
}

/** The story's last painting, alone: no word over it. */
export function endingPictureScreen(callbacks: UiCallbacks): CinematicScreen {
  const screen = { ...cinematic(callbacks, art('shot on', 'art/ending.jpg')), update() {} };
  screen.element.classList.add('ending-picture');
  return screen;
}

export function shadesScreen(callbacks: UiCallbacks): CinematicScreen {
  const screen = { ...cinematic(callbacks), update() {} };
  screen.element.classList.add('clear');
  return screen;
}
