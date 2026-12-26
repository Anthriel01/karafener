import { uiStrings } from '../../content/strings/ui';
import { art, button, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

/** A button held down in combat must not pick a card by accident. */
const ARM_MS = 350;

export function upgradeScreen(model: ModelOf<'upgrade'>, callbacks: UiCallbacks): Screen {
  const strings = uiStrings.upgrade;
  const openedAt = performance.now();
  let picked = false;
  const pick = (id: string) => {
    if (picked || performance.now() - openedAt < ARM_MS) return;
    picked = true;
    callbacks.onPickUpgrade(id);
  };

  const choices = el(
    'div',
    'choices',
    ...model.cards.map((card, i) => {
      const node = button('choice', '', () => pick(card.id));
      node.append(
        art('engraving', `art/cards/${card.id}.jpg`),
        el('span', 'choice-name', el('kbd', 'key', String(i + 1)), card.name),
        el('span', 'choice-text', card.text),
      );
      return node;
    }),
  );
  const element = el(
    'section',
    'screen screen-upgrade',
    el('p', 'quiet', strings.level(model.level)),
    el('h2', 'heading', strings.title),
    choices,
    el('p', 'quiet', strings.hint),
  );
  return {
    element,
    onKey(event) {
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
      const card = n ? model.cards[Number(n) - 1] : undefined;
      if (!card || event.repeat) return false;
      pick(card.id);
      return true;
    },
  };
}
