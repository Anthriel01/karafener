import { t, type StringKey } from '../../content/strings';
import { button, el } from '../dom';
import { stampRow } from '../stamps';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

/** Order of the controls list; each is `controls.<id>` with its `controls.<id>.key`. */
const CONTROLS = ['move', 'sneak', 'attack', 'shoot', 'absorb', 'dash', 'mend', 'interact', 'cancel', 'pause'] as const;

export function pauseScreen(model: ModelOf<'paused'>, callbacks: UiCallbacks): Screen {
  const nav = el(
    'nav',
    'menu',
    button('item', t('menu.continue'), () => callbacks.onResume()),
    button('item', t('menu.restartRoom'), () => callbacks.onRestartRoom()),
    button('item', t('menu.settings'), () => callbacks.onOpenSettings()),
    button('item', t('menu.quit'), () => callbacks.onQuit()),
  );
  const keys = el('dl', 'ledger controls');
  for (const id of CONTROLS) {
    const key: StringKey = `controls.${id}`;
    keys.append(el('div', 'row', el('dt', '', t(key)), el('dd', '', t(`${key}.key` as StringKey))));
  }
  const owned = el(
    'ul',
    'owned',
    ...model.cards.map((card) => el('li', '', el('span', 'owned-name', card.name), el('span', 'quiet', card.text))),
  );

  // Full ink: what leaving now would stamp, or what is stamped already.
  const { offered, holding, stored } = model.seals;
  const element = el(
    'section',
    'screen screen-paused',
    el(
      'div',
      'page page-left',
      el('h2', 'heading', model.roomName),
      nav,
      stampRow(offered, [...holding, ...stored]),
    ),
    el('div', 'page page-right', keys, owned),
  );
  return { element };
}
