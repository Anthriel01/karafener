import { DIFFICULTY_IDS } from '../../content/modifiers';
import { LOCALE_NAMES, t, type StringKey } from '../../content/strings';
import { button, el } from '../dom';
import type { Settings, UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export function settingsScreen(model: ModelOf<'settings'>, callbacks: UiCallbacks): Screen {
  const current: Settings = { ...model.settings };
  const rows = el('div', 'ledger');
  const change = (patch: Partial<Settings>) => {
    Object.assign(current, patch);
    callbacks.onSettings(patch);
  };

  const slider = (key: 'master' | 'music' | 'sfx', label: string) => {
    const value = el('span', 'value', String(Math.round(current[key] * 100)));
    const input = el('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.value = String(Math.round(current[key] * 100));
    input.addEventListener('input', () => {
      value.textContent = input.value;
      change({ [key]: Number(input.value) / 100 });
    });
    // A tick at the new level, once per adjustment.
    input.addEventListener('change', () => callbacks.onSound('ui-move'));
    rows.append(el('label', 'row', el('span', 'label', label), input, value));
  };

  const toggle = (label: StringKey, text: () => string, flip: () => Partial<Settings>) => {
    const node = button('value toggle', text(), () => {
      callbacks.onSound('ui-confirm');
      change(flip());
      node.textContent = text();
    });
    node.setAttribute('aria-label', t(label));
    rows.append(el('div', 'row', el('span', 'label', t(label)), node));
  };
  const onOff = (key: 'screenShake' | 'reduceFlashes' | 'barks', label: StringKey) =>
    toggle(
      label,
      () => t(current[key] ? 'settings.on' : 'settings.off'),
      () => ({ [key]: !current[key] }),
    );

  toggle(
    'settings.language',
    () => LOCALE_NAMES[current.language],
    () => ({ language: current.language === 'tr' ? 'en' : 'tr' }),
  );
  toggle(
    'settings.difficulty',
    () => t(`difficulty.${current.difficulty}`),
    () => ({ difficulty: DIFFICULTY_IDS[(DIFFICULTY_IDS.indexOf(current.difficulty) + 1) % DIFFICULTY_IDS.length]! }),
  );
  slider('master', t('settings.master'));
  slider('music', t('settings.music'));
  slider('sfx', t('settings.sfx'));
  onOff('screenShake', 'settings.screenShake');
  onOff('reduceFlashes', 'settings.reduceFlashes');
  onOff('barks', 'settings.barks');
  toggle(
    'settings.sneakMode',
    () => t(current.sneakMode === 'hold' ? 'settings.sneakHold' : 'settings.sneakToggle'),
    () => ({ sneakMode: current.sneakMode === 'hold' ? 'toggle' : 'hold' }),
  );

  const element = el(
    'section',
    'screen screen-settings',
    el(
      'div',
      'page',
      rows,
      button('item', t('settings.export'), () => callbacks.onExportTelemetry()),
      el(
        'nav',
        'menu inline',
        button('item', t('menu.back'), () => callbacks.onBack()),
        button('item', t('menu.credits'), () => callbacks.onOpenCredits()),
      ),
    ),
  );
  return { element };
}
