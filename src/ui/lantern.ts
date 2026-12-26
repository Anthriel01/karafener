/**
 * The lantern in the bottom-left corner: the painted lantern (assets/art/hud-lantern.jpg, on black,
 * screen-blended), its panes brightened by the light band the player stands in, and the embers inside.
 * Without the painting only the text readout remains (hud.ts).
 */
import type { PlayerView } from '../sim/contracts/view';
import { art, el } from './dom';

const SRC = 'art/hud-lantern.jpg';
const IMAGE = 768;
/** Part of the painting that holds the lantern (image pixels). */
const CROP = { x: 170, y: 55, w: 430, h: 650 };
/** The four glass panes between the bars: x, y, w, h in image pixels. */
const PANES = [
  [285, 327, 90, 121],
  [394, 327, 91, 121],
  [285, 463, 90, 115],
  [394, 463, 91, 115],
] as const;
/** Where embers lie, in the order they fill (centres, image pixels). */
const EMBERS = [
  [322, 548],
  [448, 550],
  [330, 424],
  [446, 420],
  [352, 550],
  [470, 424],
] as const;

/**
 * Outline of the lantern body in the painting (image pixels, without the ring). Screen blending alone
 * lets a busy scene shine through the dark metal, so solid soot lies underneath.
 */
const OUTLINE = [
  [176, 250], [352, 128], [420, 130], [588, 244], [584, 260], [560, 262], [560, 300], [574, 420],
  [578, 450], [562, 462], [560, 640], [572, 648], [570, 696], [196, 696], [196, 648], [208, 640],
  [206, 470], [188, 452], [190, 420], [206, 300], [206, 258], [178, 260],
] as const;

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

export interface Lantern {
  /** Soot backing and the blended painting, in paint order. */
  elements: HTMLElement[];
  update(player: PlayerView): void;
  /** A worn glass colour; the full (three ember) lantern stays saffron regardless. */
  setGlass(color: number | null): void;
}

export function createLantern(): Lantern {
  const element = el('div', 'lantern');
  const backing = el('div', 'lantern-back');
  backing.style.clipPath = `polygon(${OUTLINE.map(([x, y]) => `${pct((x - CROP.x) / CROP.w)} ${pct((y - CROP.y) / CROP.h)}`).join(', ')})`;
  const painting = art('lantern-art', SRC);
  painting.addEventListener('error', () => backing.remove());
  Object.assign(painting.style, {
    width: pct(IMAGE / CROP.w),
    left: pct(-CROP.x / CROP.w),
    top: pct(-CROP.y / CROP.h),
  });
  element.append(painting);

  for (const [x, y, w, h] of PANES) {
    const glass = art('lantern-glass', SRC);
    Object.assign(glass.style, { width: pct(IMAGE / w), left: pct(-x / w), top: pct(-y / h) });
    const pane = el('div', 'lantern-pane', glass);
    Object.assign(pane.style, {
      left: pct((x - CROP.x) / CROP.w),
      top: pct((y - CROP.y) / CROP.h),
      width: pct(w / CROP.w),
      height: pct(h / CROP.h),
    });
    element.append(pane);
  }

  const embers = EMBERS.map(([x, y]) => {
    const ember = el('i', 'ember');
    ember.style.left = pct((x - CROP.x) / CROP.w);
    ember.style.top = pct((y - CROP.y) / CROP.h);
    element.append(ember);
    return ember;
  });

  let last = '';
  return {
    elements: [backing, element],
    setGlass(color) {
      element.toggleAttribute('data-glass', color !== null);
      if (color !== null) element.style.setProperty('--glass', `#${color.toString(16).padStart(6, '0')}`);
    },
    update(player) {
      const state = `${player.band}|${player.embers}|${player.emberCap}|${player.lanternExposed}`;
      if (state === last) return;
      last = state;
      element.dataset['band'] = String(player.band);
      element.classList.toggle('exposed', player.lanternExposed);
      embers.forEach((ember, i) => {
        ember.hidden = i >= Math.min(player.emberCap, EMBERS.length);
        ember.classList.toggle('full', i < player.embers);
      });
    },
  };
}
