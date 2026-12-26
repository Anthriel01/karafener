/** Tiny DOM helpers; no framework. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/**
 * A painted illustration from assets/art. It may not exist yet: the element is removed when it fails
 * to load and the parent gets `no-art`, so layouts close up.
 */
export function art(className: string, src: string): HTMLImageElement {
  const img = el('img', className);
  img.alt = '';
  img.draggable = false;
  img.addEventListener('error', () => {
    img.parentElement?.classList.add('no-art');
    img.remove();
  });
  img.src = src;
  return img;
}

/** Writes only when the text changed, so per-frame updates cost nothing. */
export function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
