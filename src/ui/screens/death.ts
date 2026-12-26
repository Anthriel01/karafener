import { uiStrings } from '../../content/strings/ui';
import { art, el } from '../dom';
import type { DeathInfo, UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

/** Keys already going down when the blow landed do not skip the screen. */
const ARM_MS = 250;

export function deathCause({ attackId, killerDefId }: DeathInfo): string {
  return (
    (attackId ? uiStrings.deathByAttack[attackId] : undefined) ??
    (killerDefId ? uiStrings.deathByKiller[killerDefId] : undefined) ??
    uiStrings.death.unknown
  );
}

export function deathScreen(model: ModelOf<'dead'>, callbacks: UiCallbacks): Screen {
  const strings = uiStrings.death;
  const openedAt = performance.now();
  const skip = () => {
    if (performance.now() - openedAt < ARM_MS) return;
    callbacks.onSkipDeath();
  };
  // The fuse burns down exactly as long as the screen stays.
  const fuse = el('i');
  fuse.style.animationDuration = `${model.autoMs}ms`;
  const element = el(
    'section',
    'screen screen-dead',
    art('backdrop', 'art/death.jpg'),
    el(
      'div',
      'death-text',
      el('h2', 'title', strings.title),
      el('p', 'cause', deathCause(model.death)),
      el('div', 'fuse', fuse),
      el('p', 'quiet', strings.skip),
    ),
  );
  element.addEventListener('pointerdown', skip);
  return {
    element,
    onKey(event) {
      if (!event.repeat) skip();
      return true;
    },
  };
}
