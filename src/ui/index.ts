/** Owner: engineer D. Plain DOM: HUD plus one overlay screen at a time. */
import './styles.css';
import { createHud } from './hud';
import { createScreen } from './screens';
import type { Ui, UiCallbacks } from './types';

export type { ScreenName, Ui, UiCallbacks, UpgradeCard } from './types';

export function createUi(root: HTMLElement, callbacks: UiCallbacks): Ui {
  const hud = createHud();
  let overlay: HTMLElement | null = null;
  root.append(hud.element);
  return {
    showScreen(screen, cards = []) {
      overlay?.remove();
      overlay = createScreen(screen, callbacks, cards);
      if (overlay) root.append(overlay);
      hud.element.hidden = screen === 'title' || screen === 'ending';
    },
    updateHud: (view) => hud.update(view.player),
    handleEvents: () => {},
  };
}
