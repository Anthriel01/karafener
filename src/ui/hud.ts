import { uiStrings } from '../content/strings/ui';
import type { PlayerView } from '../sim/contracts/view';

export interface Hud {
  element: HTMLElement;
  update(player: PlayerView): void;
}

export function createHud(): Hud {
  const element = document.createElement('div');
  element.className = 'hud';
  let last = '';
  return {
    element,
    update(p) {
      const { hud } = uiStrings;
      const text = [
        `${hud.hp} ${Math.ceil(p.hp)}/${p.maxHp}`,
        `${hud.stamina} ${Math.floor(p.stamina)}`,
        `${hud.embers} ${p.embers}/${p.emberCap}`,
        `${hud.level} ${p.level}`,
        p.sneaking ? hud.sneaking : '',
      ]
        .filter(Boolean)
        .join('  ·  ');
      // Only touch the DOM when something changed.
      if (text !== last) element.textContent = last = text;
    },
  };
}
