import { t } from '../../content/strings';
import { art, button, el } from '../dom';
import { lightDrain, type Drain } from '../drain';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

function warm(urls: readonly string[]): void {
  if (typeof Image === 'undefined') return;
  for (const url of urls) Object.assign(new Image(), { fetchPriority: 'low', src: url });
}

/** `plain()` tells whether flashing effects should be left out. */
export function titleScreen(model: ModelOf<'title'>, callbacks: UiCallbacks, plain: () => boolean): Screen {
  const painting = art('backdrop', 'art/title-key-art.webp');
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

  /** Menu rows that do not start a room. */
  const pages = () => [
    ...(model.daily ? [button('item', t('menu.daily'), () => callbacks.onDaily())] : []),
    button('item', t('menu.pages'), () => callbacks.onOpenPages()),
    button('item', t('menu.settings'), () => callbacks.onOpenSettings()),
  ];

  if (model.canContinue || model.finished) {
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
    // A finished story goes on as a new night; an unfinished one where it stopped.
    const first = model.finished
      ? button('item', t('menu.newNight'), () => leave(() => callbacks.onNewNight()))
      : button('item', t('menu.continue'), () => leave(() => callbacks.onContinue()));
    nav.append(first, fresh, ...pages());
  } else {
    // The opening comes next: fetch its pictures now, so they do not wait behind the first room.
    warm(['art/motion/story-1-poster.jpg', 'art/story-2.jpg', 'art/story-3.jpg']);
    const start = button('item', t('menu.start'), () => leave(() => callbacks.onNewGame()));
    nav.append(start, ...pages(), button('item', t('menu.credits'), () => callbacks.onOpenCredits()));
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
