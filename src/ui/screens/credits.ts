import { uiStrings } from '../../content/strings/ui';
import { button, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { Screen } from './types';

export function creditsScreen(callbacks: UiCallbacks): Screen {
  const { credits, menu } = uiStrings;
  const element = el(
    'section',
    'screen screen-credits',
    el(
      'div',
      'page',
      el('h2', 'heading', credits.title),
      ...credits.groups.map(([heading, lines]) =>
        el('div', 'credit-group', el('h3', 'subheading', heading), ...lines.map((line) => el('p', '', line))),
      ),
      el('nav', 'menu inline', button('item', menu.back, () => callbacks.onBack())),
    ),
  );
  return { element };
}
