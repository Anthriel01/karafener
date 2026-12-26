import { t } from '../../content/strings';
import { art, button, el } from '../dom';
import { lightDrain, type Drain } from '../drain';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

/** `plain()` tells whether flashing effects should be left out. */
export function titleScreen(model: ModelOf<'title'>, callbacks: UiCallbacks, plain: () => boolean): Screen {
  const painting = art('backdrop', 'art/title-key-art.jpg');
  const nav = el('nav', 'menu');
  const element = el(
    'section',
    'screen screen-title',
    painting,
    el('div', 'title-column', el('h1', 'title', t('game.title')), nav),
  );
  let drain: Drain | null = null;

  const leave = (go: () => void) => {
    if (drain) return drain.skip();
    drain = lightDrain(element, painting, plain());
    void drain.done.then(go);
  };

  if (model.canContinue) {
    // A new game throws the ledger away, so it asks once.
    let armed = false;
    const fresh = button('item', t('menu.newGame'), () => {
      if (armed) return leave(() => callbacks.onNewGame());
      armed = true;
      fresh.textContent = t('menu.confirmNewGame');
      fresh.classList.add('armed');
    });
    fresh.addEventListener('blur', () => {
      armed = false;
      fresh.textContent = t('menu.newGame');
      fresh.classList.remove('armed');
    });
    nav.append(
      button('item', t('menu.continue'), () => leave(() => callbacks.onContinue())),
      fresh,
      button('item', t('menu.settings'), () => callbacks.onOpenSettings()),
    );
  } else {
    nav.append(
      button('item', t('menu.start'), () => leave(() => callbacks.onNewGame())),
      button('item', t('menu.settings'), () => callbacks.onOpenSettings()),
      button('item', t('menu.credits'), () => callbacks.onOpenCredits()),
    );
  }
  // A click or key during the transition skips it.
  element.addEventListener('pointerdown', () => drain?.skip());

  return {
    element,
    onKey() {
      if (!drain) return false;
      drain.skip();
      return true;
    },
  };
}
