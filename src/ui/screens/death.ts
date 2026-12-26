/** The death moment (DESIGN §11): one word in the dark. No art, no buttons, no second line. */
import { t } from '../../content/strings';
import { el } from '../dom';
import type { DeathFrame, UiCallbacks } from '../types';
import type { Screen } from './types';

export type DeathScreen = Screen & { update(frame: DeathFrame): void };

export function deathScreen(callbacks: UiCallbacks): DeathScreen {
  const black = el('div', 'death-black');
  const word = el('h2', 'death-word', t('death.title'));
  const element = el('section', 'screen-dead', black, word);
  element.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    callbacks.onSkipDeath();
  });
  return {
    element,
    onKey(event) {
      if (!event.repeat) callbacks.onSkipDeath();
      return true;
    },
    update(frame) {
      word.style.opacity = frame.word.toFixed(3);
      black.style.opacity = frame.black.toFixed(3);
    },
  };
}
