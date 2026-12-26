/** Owner: engineer D. Plain DOM: HUD plus one overlay screen at a time. */
import './styles/base.css';
import './styles/screens.css';
import './styles/hud.css';
import type { ContentIndex } from '../sim/contracts/content';
import { createHud } from './hud';
import { creditsScreen } from './screens/credits';
import { deathScreen } from './screens/death';
import { endingScreen } from './screens/ending';
import { pauseScreen } from './screens/pause';
import { settingsScreen } from './screens/settings';
import { titleScreen } from './screens/title';
import type { Screen } from './screens/types';
import { upgradeScreen } from './screens/upgrade';
import type { ScreenModel, Ui, UiCallbacks } from './types';

export type * from './types';

const PREVIOUS_KEYS = new Set(['ArrowUp', 'KeyW']);
const NEXT_KEYS = new Set(['ArrowDown', 'KeyS']);

export function createUi(root: HTMLElement, callbacks: UiCallbacks, content: ContentIndex): Ui {
  const hud = createHud(content);
  const abort = new AbortController();
  let screen: Screen | null = null;
  let name: ScreenModel['screen'] | null = null;
  root.append(...hud.elements);
  hud.setVisible(false);

  const plain = () => document.documentElement.dataset['reduceFlashes'] === 'true';

  function build(model: ScreenModel): Screen | null {
    switch (model.screen) {
      case 'title':
        return titleScreen(model, callbacks, plain);
      case 'paused':
        return pauseScreen(model, callbacks);
      case 'settings':
        return settingsScreen(model, callbacks);
      case 'credits':
        return creditsScreen(callbacks);
      case 'upgrade':
        return upgradeScreen(model, callbacks);
      case 'dead':
        return deathScreen(model, callbacks);
      case 'ending':
        return endingScreen(model, callbacks);
      case 'playing':
        return null;
    }
  }

  /** Menu buttons of the current screen, in reading order. */
  const items = () => [...(screen?.element.querySelectorAll<HTMLElement>('.item, .choice, .toggle, input') ?? [])];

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

  return {
    show(model) {
      const from = name;
      name = model.screen;
      screen?.dispose?.();
      screen?.element.remove();
      screen = build(model);
      if (screen) {
        root.append(screen.element);
        // Keyboard users land on the first action; death and upgrade keys work without focus.
        if (model.screen !== 'dead' && model.screen !== 'upgrade') items()[0]?.focus({ preventScroll: true });
      } else if (from === 'title' || from === 'dead') {
        // Come out of the dark instead of cutting to the room.
        const veil = document.createElement('div');
        veil.className = 'veil';
        veil.addEventListener('animationend', () => veil.remove());
        root.append(veil);
      }
      hud.setVisible(model.screen === 'playing' || model.screen === 'upgrade');
    },
    updateHud: (view, frameMs) => hud.update(view, frameMs),
    handleEvents: (events, view) => hud.handleEvents(events, view),
    enterRoom: (roomName) => hud.enterRoom(roomName),
    dispose() {
      abort.abort();
      screen?.element.remove();
      for (const element of hud.elements) element.remove();
    },
  };
}
