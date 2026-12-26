/** Words over watchmen's heads: DOM text at screen points the app projected from the world. */
import { el, setText } from './dom';
import type { SpeechBubble } from './types';

const EDGE = 8;

export interface BarkLayer {
  element: HTMLElement;
  /** `blocked` are areas the words must not cover (the HUD). */
  update(bubbles: readonly SpeechBubble[], blocked: () => readonly DOMRect[]): void;
}

export function createBarkLayer(): BarkLayer {
  const element = el('div', 'barks');
  const nodes = new Map<number, HTMLElement>();
  return {
    element,
    update(bubbles, blocked) {
      for (const [id, node] of nodes) {
        if (bubbles.some((b) => b.id === id)) continue;
        node.remove();
        nodes.delete(id);
      }
      if (!bubbles.length) return;
      const areas = blocked();
      const width = window.innerWidth;
      const height = window.innerHeight;
      for (const bubble of bubbles) {
        let node = nodes.get(bubble.id);
        if (!node) {
          node = el('p', 'bark');
          nodes.set(bubble.id, node);
          element.append(node);
        }
        setText(node, bubble.text);
        const w = node.offsetWidth;
        const h = node.offsetHeight;
        // Centred on the head, kept on the page.
        const left = Math.min(width - w - EDGE, Math.max(EDGE, bubble.x - w / 2));
        const top = bubble.y - h;
        const seen = bubble.x >= 0 && bubble.x <= width && top >= EDGE && bubble.y <= height;
        const covers = areas.some((r) => left < r.right && left + w > r.left && top < r.bottom && top + h > r.top);
        node.style.visibility = seen && !covers ? 'visible' : 'hidden';
        node.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
      }
    },
  };
}
