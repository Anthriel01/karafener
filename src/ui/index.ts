/** Owner: engineer D. Plain DOM: HUD, the layers over the world, and one overlay screen at a time. */
import './styles/base.css';
import './styles/screens.css';
import './styles/loading.css';
import './styles/hud.css';
import './styles/moments.css';
import './styles/ledger.css';
import type { ContentIndex } from '../sim/contracts/content';
import { createBarkLayer } from './barks';
import { createHud } from './hud';
import { createLoading } from './loading';
import { bossCardScreen, endingPictureScreen, openingScreen, shadesScreen, zoneScreen, type CinematicScreen } from './screens/cinematic';
import { creditsScreen } from './screens/credits';
import { dailyScreen } from './screens/daily';
import { deathScreen, type DeathScreen } from './screens/death';
import { endingScreen } from './screens/ending';
import { hideoutScreen } from './screens/hideout';
import { pauseScreen } from './screens/pause';
import { settingsScreen } from './screens/settings';
import { titleScreen } from './screens/title';
import type { Screen } from './screens/types';
import { upgradeScreen } from './screens/upgrade';
import { createExitStamps } from './stamps';
import { padMenu } from './padMenu';
import type { ScreenModel, Ui, UiCallbacks } from './types';

export type * from './types';
export { clipKind, clipUrl } from './screens/cinematic';

const PREVIOUS_KEYS = new Set(['ArrowUp', 'KeyW']);
const NEXT_KEYS = new Set(['ArrowDown', 'KeyS']);

/** A file's bytes; the app hands in the one that keeps what arrived. */
type Read = (url: string) => Promise<ArrayBuffer>;

const readFile: Read = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
};

export function createUi(root: HTMLElement, callbacks: UiCallbacks, content: ContentIndex, read = readFile): Ui {
  const hud = createHud(content);
  const barks = createBarkLayer();
  const stamps = createExitStamps(() => callbacks.onSound('ui-confirm'));
  const loading = createLoading();
  const abort = new AbortController();
  let screen: Screen | null = null;
  let death: DeathScreen | null = null;
  let cinematic: CinematicScreen | null = null;
  let name: ScreenModel['screen'] | null = null;
  root.append(barks.element, ...hud.elements, stamps.element, loading.element);

  const plain = () => document.documentElement.dataset['reduceFlashes'] === 'true';

  function build(model: ScreenModel): Screen | null {
    switch (model.screen) {
      case 'title':
        return titleScreen(model, callbacks, plain);
      case 'opening':
        return (cinematic = openingScreen(callbacks, read));
      case 'bossCard':
        return (cinematic = bossCardScreen(model, callbacks, read));
      case 'zone':
        return (cinematic = zoneScreen(model, callbacks));
      case 'shades':
        return (cinematic = shadesScreen(callbacks));
      case 'hideout':
        return hideoutScreen(model, callbacks);
      case 'daily':
        return dailyScreen(model, callbacks);
      case 'paused':
        return pauseScreen(model, callbacks);
      case 'settings':
        return settingsScreen(model, callbacks);
      case 'credits':
        return creditsScreen(callbacks);
      case 'upgrade':
        return upgradeScreen(model, callbacks);
      case 'dead':
        return (death = deathScreen(callbacks));
      case 'ending':
        return model.picture ? (cinematic = endingPictureScreen(callbacks)) : endingScreen(model, callbacks);
      case 'playing':
        return null;
    }
  }

  /** Menu buttons of the current screen, in reading order. */
  const items = () => {
    const retry = loading.action();
    if (retry) return [retry];
    return [...(screen?.element.querySelectorAll<HTMLElement>('.item, .choice, .toggle, .look, input') ?? [])];
  };

  window.addEventListener(
    'keydown',
    (event) => {
      if (!screen || event.ctrlKey || event.metaKey || event.altKey || /^F\d+$/.test(event.code)) return;
      if (screen.onKey?.(event)) {
        event.preventDefault();
        return;
      }
      const step = PREVIOUS_KEYS.has(event.code) ? -1 : NEXT_KEYS.has(event.code) ? 1 : 0;
      if (step === 0) return;
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next = list[(at + step + list.length) % list.length] ?? list[0];
      event.preventDefault();
      next?.focus({ focusVisible: true } as FocusOptions);
      callbacks.onSound('ui-move');
    },
    { signal: abort.signal },
  );
  root.addEventListener(
    'click',
    (event) => {
      const target = (event.target as Element).closest('button');
      if (target && !target.classList.contains('toggle')) callbacks.onSound('ui-confirm');
    },
    { signal: abort.signal },
  );

  const veil = (className: string) => {
    const node = document.createElement('div');
    node.className = className;
    node.addEventListener('animationend', () => node.remove());
    root.append(node);
    return node;
  };

  return {
    show(model) {
      const from = name;
      name = model.screen;
      // A rebuilt screen (language change) keeps the focused row.
      const focused = from === model.screen ? items().indexOf(document.activeElement as HTMLElement) : -1;
      screen?.dispose?.();
      screen?.element.remove();
      death = null;
      cinematic = null;
      screen = build(model);
      if (screen) {
        root.append(screen.element);
        // Keyboard users land on the first action; death and upgrade keys work without focus.
        if (model.screen !== 'dead' && model.screen !== 'upgrade' && !cinematic) {
          items()[Math.max(0, focused)]?.focus({ preventScroll: true });
        }
      } else if (from === 'title' || from === 'opening' || from === 'bossCard' || from === 'zone') {
        // Come out of the dark instead of cutting to the room.
        veil('veil');
      } else if (from === 'dead') {
        // The lantern's low flame opens the dark from the middle, where the hero stands.
        veil('veil lantern-veil');
      }
      if (model.screen === 'title' || model.screen === 'ending') stamps.clear();
      hud.setMode(model.screen === 'playing' || model.screen === 'upgrade' ? 'on' : model.screen === 'dead' ? 'dying' : 'off');
      barks.update([], () => []);
    },
    updateHud(view, frameMs) {
      hud.update(view, frameMs);
      stamps.update(frameMs, name === 'playing');
    },
    handleEvents(events) {
      for (const event of events) {
        if (event.type === 'room:sealed') stamps.show(event.offered, event.earned);
      }
    },
    enterRoom: (roomName, info) => hud.enterRoom(roomName, info),
    updateDeath(frame) {
      death?.update(frame);
      hud.fadeOut(frame.black);
    },
    updateCinematic: (ms) => cinematic?.update(ms),
    updateBarks: (bubbles) => barks.update(bubbles, () => hud.rects()),
    setDevice: (device) => hud.setDevice(device),
    setAction: (action) => hud.setAction(action),
    setGlass: (color) => hud.setGlass(color),
    setFinale: (on) => hud.setFinale(on),
    glint(x, y) {
      const node = veil('name-glint');
      node.style.left = `${Math.round(x)}px`;
      node.style.top = `${Math.round(y)}px`;
    },
    pad(action) {
      if (screen) padMenu(action, items(), callbacks);
    },
    hold(held) {
      root.toggleAttribute('data-held', held);
      // The menu could not take the focus while it was held.
      if (!held && name === 'title' && !screen?.element.contains(document.activeElement)) {
        items()[0]?.focus({ preventScroll: true });
      }
    },
    loading(view, retry) {
      loading.show(view, retry, name !== 'title');
    },
    dispose() {
      abort.abort();
      screen?.element.remove();
      for (const element of [barks.element, stamps.element, loading.element, ...hud.elements]) element.remove();
    },
  };
}
