/** "Aynı Gece": today's room and its conditions, or the one line it ended with. */
import { t } from '../../content/strings';
import { art, button, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export function dailyScreen(model: ModelOf<'daily'>, callbacks: UiCallbacks): Screen {
  const nav = el('nav', 'menu');
  const lines = el('div', 'daily-lines');
  if (model.line === null) {
    lines.append(
      el('p', 'daily-room', model.room),
      ...model.shifts.map((id) => el('p', '', t(`shift.${id}`), el('span', 'quiet', t(`shift.${id}.text`)))),
    );
    nav.append(button('item', t('daily.start'), () => callbacks.onStartDaily()));
  } else {
    lines.append(el('p', 'daily-result', model.line));
    const copy = button('item', t('daily.copy'), () => {
      callbacks.onCopyDaily();
      copy.textContent = t('daily.copied');
    });
    nav.append(copy);
  }
  nav.append(button('item', t('menu.back'), () => callbacks.onBack()));
  const element = el(
    'section',
    'screen screen-daily',
    art('backdrop', 'art/title-key-art.webp'),
    el('div', 'page', el('h2', 'heading', t('menu.daily')), lines, nav),
  );
  return { element };
}
