import { uiStrings } from '../../content/strings/ui';
import { art, button, el } from '../dom';
import { formatDuration } from '../hudModel';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export function endingScreen(model: ModelOf<'ending'>, callbacks: UiCallbacks): Screen {
  const { ending, menu } = uiStrings;
  const { stats } = model;
  const rows: [string, string][] = [
    [ending.time, formatDuration(stats.playMs)],
    [ending.deaths, String(stats.deaths)],
    [ending.lamps, String(stats.lampsSnuffed)],
    [ending.takedowns, String(stats.takedowns)],
    [ending.alarms, String(stats.alarms)],
    [ending.level, String(stats.level)],
  ];
  if (stats.cards.length) rows.push([ending.cards, stats.cards.join(', ')]);
  const ledger = el('dl', 'ledger', ...rows.map(([k, v]) => el('div', 'row', el('dt', '', k), el('dd', '', v))));

  const element = el(
    'section',
    'screen screen-ending',
    art('backdrop', 'art/ending.jpg'),
    el(
      'div',
      'ending-column',
      el('h2', 'title', ending.title),
      ledger,
      el(
        'nav',
        'menu inline',
        button('item', ending.quit, () => callbacks.onQuit()),
        button('item', menu.credits, () => callbacks.onOpenCredits()),
      ),
    ),
  );
  return { element };
}
