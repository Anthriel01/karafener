import { uiStrings } from '../../content/strings/ui';
import { button, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export function pauseScreen(model: ModelOf<'paused'>, callbacks: UiCallbacks): Screen {
  const { pause, menu, hud } = uiStrings;
  const nav = el(
    'nav',
    'menu',
    button('item', pause.resume, () => callbacks.onResume()),
    button('item', pause.restartRoom, () => callbacks.onRestartRoom()),
    button('item', menu.settings, () => callbacks.onOpenSettings()),
    button('item', pause.quit, () => callbacks.onQuit()),
  );
  const keys = el('dl', 'ledger controls');
  for (const [key, action] of uiStrings.controls) keys.append(el('div', 'row', el('dt', '', action), el('dd', '', key)));

  const owned = model.cards.length
    ? el('ul', 'owned', ...model.cards.map((name) => el('li', '', name)))
    : el('p', 'quiet', pause.noCards);

  const element = el(
    'section',
    'screen screen-paused',
    el(
      'div',
      'page page-left',
      el('h2', 'heading', pause.title),
      el('p', 'quiet', `${model.roomName} · ${hud.level(model.level)} · ${model.xp}/${model.xpToNext}`),
      nav,
    ),
    el(
      'div',
      'page page-right',
      el('h3', 'subheading', pause.controls),
      keys,
      el('h3', 'subheading', pause.cardsOwned),
      owned,
    ),
  );
  return { element };
}
