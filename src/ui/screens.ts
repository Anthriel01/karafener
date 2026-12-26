import { uiStrings } from '../content/strings/ui';
import type { ScreenName, UiCallbacks, UpgradeCard } from './types';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', 'btn', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** Builds the overlay for a screen, or null when the screen has none. */
export function createScreen(
  screen: ScreenName,
  callbacks: UiCallbacks,
  cards: readonly UpgradeCard[],
): HTMLElement | null {
  if (screen === 'playing') return null;
  const root = el('section', `screen screen-${screen}`);
  const add = (...nodes: HTMLElement[]) => root.append(...nodes);
  switch (screen) {
    case 'title':
      // Relative URL: the build is served from a sub-path.
      root.style.backgroundImage = 'url(art/title-key-art.jpg)';
      add(el('h1', 'title', uiStrings.gameTitle), el('p', 'tagline', uiStrings.tagline));
      add(button(uiStrings.start, () => callbacks.onStart()), el('p', 'controls', uiStrings.controls));
      break;
    case 'paused':
      add(el('h2', 'heading', uiStrings.paused), button(uiStrings.resume, () => callbacks.onResume()));
      add(button(uiStrings.backToTitle, () => callbacks.onTitle()), el('p', 'controls', uiStrings.controls));
      break;
    case 'dead':
      add(el('h2', 'heading', uiStrings.dead), button(uiStrings.restart, () => callbacks.onRestart()));
      break;
    case 'ending':
      add(el('h2', 'heading', uiStrings.ending), button(uiStrings.backToTitle, () => callbacks.onTitle()));
      break;
    case 'upgrade':
      add(el('h2', 'heading', uiStrings.chooseCard));
      for (const card of cards) {
        add(button(card.name, () => callbacks.onPickUpgrade(card.id)), el('p', 'card-text', card.text));
      }
      break;
  }
  return root;
}
