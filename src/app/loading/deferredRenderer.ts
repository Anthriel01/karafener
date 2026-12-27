/**
 * Stands in for the renderer until the files it reads are in, so that it builds from what has already
 * arrived and a lost file can be asked for again first.
 */
import type { GameRenderer, RenderOptions } from '../../render';

export function deferRenderer(make: () => GameRenderer) {
  let real: GameRenderer | null = null;
  const options: Partial<RenderOptions> = {};
  let size: readonly [number, number] | null = null;
  return {
    start() {
      if (real) return;
      real = make();
      real.setOptions?.(options);
      if (size) real.resize(...size);
    },
    setDeathFade: (progress, killer) => real?.setDeathFade?.(progress, killer),
    setOptions(next) {
      Object.assign(options, next);
      real?.setOptions?.(next);
    },
    render: (view, alpha, frameMs) => real?.render(view, alpha, frameMs),
    handleEvents: (events, view) => real?.handleEvents(events, view),
    screenToGround: (x, y) => real?.screenToGround(x, y) ?? { x: 0, z: 0 },
    resize(width, height) {
      size = [width, height];
      real?.resize(width, height);
    },
    reset: () => real?.reset(),
    dispose: () => real?.dispose(),
  } satisfies GameRenderer & { start(): void };
}
