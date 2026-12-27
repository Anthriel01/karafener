/**
 * The wait for the files: the painted lantern comes out of the dark as they arrive, a thin line and
 * one line of text under it. On the title it stands where the menu will; over a room it dims it.
 */
import { t } from '../content/strings';
import { button, el, setText } from './dom';
import { paintedLantern } from './lantern';
import type { LoadingView } from './types';

export interface LoadingLayer {
  element: HTMLElement;
  /** The retry button while it is offered. */
  action(): HTMLElement | null;
  show(view: LoadingView | null, retry: () => void, overWorld: boolean): void;
}

export function createLoading(): LoadingLayer {
  let element: HTMLElement | null = null;
  let parts: { meter: HTMLElement; line: HTMLElement; text: HTMLElement; retry: HTMLButtonElement } | null = null;
  let again = () => {};
  const host = el('div', 'loading-host');

  const build = () => {
    const { element: lantern, painting, cut } = paintedLantern();
    lantern.style.clipPath = cut;
    const frame = el('div', 'loading-lantern', lantern);
    // Panes over a painting that is not there yet would be black holes.
    painting.addEventListener('load', () => frame.classList.add('painted'));
    const line = el('div', 'loading-line', el('i'));
    const meter = el('div', 'loading-meter', frame, line);
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', '100');
    const text = el('p', 'loading-text');
    text.setAttribute('aria-live', 'polite');
    const retry = button('item loading-retry', '', () => again());
    element = el('div', 'loading', meter, text, retry);
    parts = { meter, line, text, retry };
    host.append(element);
  };

  return {
    element: host,
    action: () => (parts && !parts.retry.hidden ? parts.retry : null),
    show(view, retry, overWorld) {
      again = retry;
      if (!view) {
        element?.remove();
        element = parts = null;
        return;
      }
      if (!element) build();
      const { meter, line, text, retry: action } = parts!;
      element!.classList.toggle('over-world', overWorld);
      element!.classList.toggle('failed', view.failed);
      element!.style.setProperty('--filled', String(view.percent / 100));
      meter.setAttribute('aria-valuenow', String(view.percent));
      const words = t(view.failed ? 'loading.failed' : `loading.${view.part}`);
      meter.setAttribute('aria-label', words);
      line.hidden = view.failed;
      setText(text, words);
      setText(action, t('loading.retry'));
      const offered = action.hidden && view.failed;
      action.hidden = !view.failed;
      if (offered) action.focus({ preventScroll: true });
    },
  };
}
