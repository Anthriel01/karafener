/** Menus on a gamepad: the arrows move the focus or a slider, A presses what has it. */
import type { PadAction, UiCallbacks } from './types';

export function padMenu(action: PadAction, items: readonly HTMLElement[], callbacks: UiCallbacks): void {
  if (items.length === 0) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  const current = items[at];
  if (action === 'confirm') {
    if (current) current.click();
    else items[0]!.focus({ focusVisible: true } as FocusOptions);
    return;
  }
  if (action === 'back') return;
  if ((action === 'left' || action === 'right') && current instanceof HTMLInputElement && current.type === 'range') {
    if (action === 'left') current.stepDown();
    else current.stepUp();
    current.dispatchEvent(new Event('input'));
    current.dispatchEvent(new Event('change'));
    return;
  }
  const step = action === 'up' || action === 'left' ? -1 : 1;
  const next = at < 0 ? items[0]! : items[(at + step + items.length) % items.length]!;
  next.focus({ focusVisible: true } as FocusOptions);
  next.scrollIntoView({ block: 'nearest' });
  callbacks.onSound('ui-move');
}
