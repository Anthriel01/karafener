import { t, type StringKey } from '../../content/strings';
import { art, button, el } from '../dom';
import { formatDuration } from '../hudModel';
import { stampRow } from '../stamps';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export function endingScreen(model: ModelOf<'ending'>, callbacks: UiCallbacks): Screen {
  const { stats } = model;
  const rows: [StringKey, string][] = [
    ['ending.time', formatDuration(stats.playMs)],
    ['ending.deaths', String(stats.deaths)],
    ['ending.lamps', String(stats.lampsSnuffed)],
    ['ending.takedowns', String(stats.takedowns)],
    ['ending.alarms', String(stats.alarms)],
    ['ending.level', String(stats.level)],
  ];
  const ledger = el('dl', 'ledger', ...rows.map(([k, v]) => el('div', 'row', el('dt', '', t(k)), el('dd', '', v))));
  const rooms = el(
    'div',
    'room-seals',
    ...model.rooms.map((room) => el('div', 'room-seal', el('p', '', room.name), stampRow(room.offered, room.earned))),
  );

  const element = el(
    'section',
    'screen screen-ending',
    art('backdrop', 'art/ending.jpg'),
    el('div', 'seal-column', rooms),
    el(
      'div',
      'ending-column',
      ledger,
      el(
        'nav',
        'menu inline',
        ...(model.newNight ? [button('item', t('menu.newNight'), () => callbacks.onNewNight())] : []),
        button('item', t('menu.quit'), () => callbacks.onQuit()),
        button('item', t('menu.credits'), () => callbacks.onOpenCredits()),
      ),
    ),
  );
  return { element };
}
