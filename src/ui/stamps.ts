/** The three shadow seals as ink stamps (assets/art/seals), with their names. */
import { t } from '../content/strings';
import type { SealId } from '../sim/contracts/seals';
import { art, el } from './dom';

export function stamp(id: SealId, earned: boolean): HTMLElement {
  return el('figure', earned ? 'stamp' : 'stamp blank', art('stamp-ink', `art/seals/${id}.png`), el('figcaption', '', t(`seal.${id}`)));
}

export const stampRow = (offered: readonly SealId[], earned: readonly SealId[]): HTMLElement =>
  el('div', 'stamp-row', ...offered.map((id) => stamp(id, earned.includes(id))));

const SHOW_MS = 2800;
const APART_MS = 220;

/** The moment at a room's exit: the stamps come down one after another over the next room. */
export function createExitStamps(onStamp: () => void) {
  const element = el('div', 'exit-stamps');
  element.hidden = true;
  let msLeft = 0;
  let pending: { node: HTMLElement; at: number }[] = [];
  let elapsed = 0;
  return {
    element,
    show(offered: readonly SealId[], earned: readonly SealId[]) {
      const nodes = offered.map((id) => stamp(id, earned.includes(id)));
      for (const node of nodes) node.classList.add('waiting');
      element.replaceChildren(el('div', 'stamp-row', ...nodes));
      pending = nodes.map((node, i) => ({ node, at: 150 + i * APART_MS }));
      elapsed = 0;
      msLeft = SHOW_MS;
    },
    /** Time only passes while the room is on screen (`visible`). */
    update(frameMs: number, visible: boolean) {
      element.hidden = !visible || msLeft <= 0;
      if (element.hidden) return;
      elapsed += frameMs;
      msLeft -= frameMs;
      for (const next of pending.filter((p) => p.at <= elapsed)) {
        next.node.classList.remove('waiting');
        if (!next.node.classList.contains('blank')) onStamp();
      }
      pending = pending.filter((p) => p.at > elapsed);
      element.classList.toggle('leaving', msLeft < 300);
    },
    clear() {
      msLeft = 0;
      pending = [];
      element.hidden = true;
    },
  };
}
