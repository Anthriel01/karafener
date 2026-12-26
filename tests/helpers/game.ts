/** A headless Game with inert outer layers, for app-level tests. */
import { Game, type GameDeps } from '../../src/app/Game';
import { content } from '../../src/content';
import { emptyCommand } from '../../src/sim/contracts/input';
import type { ScreenModel } from '../../src/ui';

export function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    storage: () => ({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    }),
  };
}

export function makeGame(
  stored: Record<string, string> = {},
  startLevelId = 'gumruk-sokak',
  patch: Partial<GameDeps> = {},
) {
  const { map, storage } = memory(stored);
  const shown: ScreenModel[] = [];
  const log: string[] = [];
  const deps: GameDeps = {
    content,
    storage,
    seed: 1,
    startLevelId,
    download: () => {},
    renderer: {
      render: () => {},
      handleEvents: () => {},
      screenToGround: () => ({ x: 0, z: 0 }),
      resize: () => {},
      reset: () => void log.push('renderer:reset'),
      dispose: () => {},
    },
    audio: {
      unlock: () => {},
      handleEvents: () => {},
      update: () => {},
      play: () => {},
      playAt: () => {},
      peak: () => {},
      die: () => {},
      revive: () => {},
      setVolumes: () => {},
      suspend: () => {},
      dispose: () => {},
    },
    ui: {
      show: (model) => void shown.push(model),
      updateHud: () => {},
      handleEvents: () => {},
      enterRoom: (name) => void log.push(`room:${name}`),
      dispose: () => {},
    },
    input: {
      sample: emptyCommand,
      setEnabled: () => {},
      setSneakToggle: () => {},
      reset: () => void log.push('input:reset'),
      dispose: () => {},
    },
    ...patch,
  };
  return { game: new Game(deps), deps, map, storage, shown, log };
}
