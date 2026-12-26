import { uiStrings } from '../../content/strings/ui';
import { button, el } from '../dom';
import type { Settings, UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

export function settingsScreen(model: ModelOf<'settings'>, callbacks: UiCallbacks): Screen {
  const strings = uiStrings.settings;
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

  const toggle = (label: string, text: () => string, flip: () => Partial<Settings>) => {
    const node = button('value toggle', text(), () => {
      change(flip());
      node.textContent = text();
      callbacks.onSound('ui-confirm');
    });
    node.setAttribute('aria-label', label);
    rows.append(el('div', 'row', el('span', 'label', label), node));
  };

  slider('master', strings.master);
  slider('music', strings.music);
  slider('sfx', strings.sfx);
  toggle(
    strings.screenShake,
    () => (current.screenShake ? strings.on : strings.off),
    () => ({ screenShake: !current.screenShake }),
  );
  toggle(
    strings.reduceFlashes,
    () => (current.reduceFlashes ? strings.on : strings.off),
    () => ({ reduceFlashes: !current.reduceFlashes }),
  );
  toggle(
    strings.sneakMode,
    () => (current.sneakMode === 'hold' ? strings.sneakHold : strings.sneakToggle),
    () => ({ sneakMode: current.sneakMode === 'hold' ? 'toggle' : 'hold' }),
  );

  const element = el(
    'section',
    'screen screen-settings',
    el(
      'div',
      'page',
      el('h2', 'heading', strings.title),
      rows,
      button('item', strings.export, () => callbacks.onExportTelemetry()),
      el('p', 'quiet', strings.exportNote),
      el(
        'nav',
        'menu inline',
        button('item', uiStrings.menu.back, () => callbacks.onBack()),
        button('item', uiStrings.menu.credits, () => callbacks.onOpenCredits()),
      ),
    ),
  );
  return { element };
}
