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

const clip = (points: readonly (readonly [number, number])[]): string =>
  `polygon(${points.map(([x, y]) => `${pct((x - CROP.x) / CROP.w)} ${pct((y - CROP.y) / CROP.h)}`).join(', ')})`;

/**
 * The whole painted shape, ring and all: cuts the black ground away where the lantern cannot be
 * screen-blended (the loading screen is a layer of its own).
 */
const SILHOUETTE = [
  [395, 61], [411, 69], [424, 87], [463, 91], [525, 120], [549, 148], [554, 163], [550, 183], [568, 194],
  [573, 215], [595, 251], [591, 260], [559, 262], [559, 290], [571, 313], [569, 414], [579, 437], [569, 459],
  [567, 573], [555, 586], [555, 601], [574, 652], [571, 699], [196, 699], [191, 689], [190, 653], [210, 592],
  [196, 561], [196, 450], [189, 447], [185, 436], [195, 417], [195, 307], [212, 266], [206, 261], [173, 259],
  [169, 249], [178, 236], [178, 227], [197, 214], [194, 213], [204, 189], [238, 176], [333, 124], [354, 122],
  [348, 108], [349, 87], [361, 69], [377, 61],
] as const;

export interface Lantern {
  /** Soot backing and the blended painting, in paint order. */
  elements: HTMLElement[];
  update(player: PlayerView): void;
  /** A worn glass colour; the full (three ember) lantern stays saffron regardless. */
  setGlass(color: number | null): void;
}

/** The painted lantern with its panes, and the soot that lies under it. */
export function paintedLantern(): { backing: HTMLElement; element: HTMLElement; painting: HTMLImageElement; cut: string } {
  const element = el('div', 'lantern');
  const backing = el('div', 'lantern-back');
  backing.style.clipPath = clip(OUTLINE);
  const painting = art('lantern-art', SRC);
  // The loading screen is waiting on this picture too: ahead of the rest.
  painting.fetchPriority = 'high';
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
  return { backing, element, painting, cut: clip(SILHOUETTE) };
}

export function createLantern(): Lantern {
  const { backing, element } = paintedLantern();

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
