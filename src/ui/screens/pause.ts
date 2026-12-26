import { t, type StringKey } from '../../content/strings';
import { button, el } from '../dom';
import { stampRow } from '../stamps';
import type { InputDevice, UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

/** Order of the controls list; each is `controls.<id>` with its `.key` or `.pad` name. */
const CONTROLS = ['move', 'sneak', 'attack', 'shoot', 'absorb', 'dash', 'mend', 'interact', 'cancel', 'pause'] as const;

/** The keys as the player holds them; on a pad, aiming has its own row. */
function controlRows(device: InputDevice): HTMLElement[] {
  const ids = device === 'pad' ? (['move', 'aim', ...CONTROLS.slice(1)] as const) : CONTROLS;
  return ids.map((id) => {
    const key: StringKey = `controls.${id}`;
    const name = `${key}.${device === 'pad' ? 'pad' : 'key'}` as StringKey;
    return el('div', 'row', el('dt', '', t(key)), el('dd', '', t(name)));
  });
}

export function pauseScreen(model: ModelOf<'paused'>, callbacks: UiCallbacks): Screen {
  const nav = el(
    'nav',
    'menu',
    button('item', t('menu.continue'), () => callbacks.onResume()),
    button('item', t('menu.restartRoom'), () => callbacks.onRestartRoom()),
    model.hideout
      ? button('item', t('menu.hideout'), () => callbacks.onOpenHideout())
      : button('item', t('menu.pages'), () => callbacks.onOpenPages()),
    button('item', t('menu.settings'), () => callbacks.onOpenSettings()),
    button('item', t('menu.quit'), () => callbacks.onQuit()),
  );
  const keys = el('dl', 'ledger controls', ...controlRows(model.device ?? 'keys'));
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
