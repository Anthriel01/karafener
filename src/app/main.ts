/** Composition root: builds the concrete modules, wires them together and runs the frame loop. */
import { createAudio } from '../audio';
import { content } from '../content';
import { localeFor } from '../content/strings';
import { createInput } from '../input';
import { createRenderer } from '../render';
import { createUi } from '../ui';
import { Game } from './Game';
import { createGameLoading } from './loading';
import { deferRenderer } from './loading/deferredRenderer';
import { watchRenderer } from './loading/settle';
import { createStore } from './loading/store';
import { defaultSettings } from './save';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const uiRoot = document.querySelector<HTMLElement>('#ui');
if (!canvas || !uiRoot) throw new Error('index.html is missing #game or #ui');

// Development aids: ?level=<id>&seed=<n>
const query = new URLSearchParams(window.location.search);
const asked = query.get('level');
const startLevelId = asked && content.levels.has(asked) ? asked : content.startLevelId;
const askedSeed = Number(query.get('seed')) || 0;
const seed = askedSeed || 1;

// Every file is fetched in the background and kept here; nothing is ever handed to the player as a download.
const store = createStore();
const renderer = deferRenderer(() => createRenderer(canvas, content));
const audio = createAudio({
  cameraYawDeg: content.balance.presentation.cameraYawDeg,
  volumes: defaultSettings(),
  read: (url) => store.get(url),
});
// The UI only calls back after the game exists.
const ui = createUi(
  uiRoot,
  {
    onContinue: () => game.onContinue(),
    onNewGame: () => game.onNewGame(),
    onResume: () => game.onResume(),
    onRestartRoom: () => game.onRestartRoom(),
    onQuit: () => game.onQuit(),
    onPickUpgrade: (id) => game.onPickUpgrade(id),
    onSkipDeath: () => game.onSkipDeath(),
    onSkipCinematic: () => game.onSkipCinematic(),
    onOpenSettings: () => game.onOpenSettings(),
    onOpenCredits: () => game.onOpenCredits(),
    onBack: () => game.onBack(),
    onSettings: (patch) => game.onSettings(patch),
    onExportTelemetry: () => game.onExportTelemetry(),
    onSound: (id) => game.onSound(id),
    onOpenPages: () => game.onOpenPages(),
    onOpenHideout: () => game.onOpenHideout(),
    onWear: (slot, id) => game.onWear(slot, id),
    onOpenChest: () => game.onOpenChest(),
    onShift: (id, on) => game.onShift(id, on),
    onDaily: () => game.onDaily(),
    onStartDaily: () => game.onStartDaily(),
    onCopyDaily: () => game.onCopyDaily(),
    onNewNight: () => game.onNewNight(),
  },
  content,
  (url) => store.get(url),
);
const loading = createGameLoading({
  content,
  store,
  audio,
  ui,
  base: import.meta.env.BASE_URL,
  async build(files, report) {
    const watch = watchRenderer(files.filter((url) => url.endsWith('.glb')));
    renderer.start();
    await watch(report);
  },
});
const input = createInput({
  surface: canvas,
  screenToGround: (x, y) => renderer.screenToGround(x, y),
  cameraYawDeg: content.balance.presentation.cameraYawDeg,
  onPause: () => game.onEscape(),
  onBlur: () => game.pause(),
  playerPos: () => game.view.player.pos,
});
const game: Game = new Game({
  content,
  renderer,
  audio,
  ui,
  input,
  loading,
  storage: () => window.localStorage,
  seed,
  newSeed: () => askedSeed || crypto.getRandomValues(new Uint32Array(1))[0] || 1,
  startLevelId,
  preferCalm: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  locale: localeFor(navigator.language),
  viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
  applyDocument(settings) {
    document.documentElement.lang = settings.language;
    document.documentElement.dataset['reduceFlashes'] = String(settings.reduceFlashes);
    document.documentElement.dataset['screenShake'] = String(settings.screenShake);
  },
  copy(text) {
    void navigator.clipboard?.writeText(text).catch(() => {});
  },
  download(fileName, text) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
});

// Browsers only start audio from a gesture.
for (const type of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(type, () => audio.unlock(), { capture: true });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  game.suspend();
  audio.suspend();
});
window.addEventListener('pagehide', () => game.suspend());

const resize = () => renderer.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();

let previous = performance.now();
const tick = (now: number) => {
  game.frame(now - previous);
  previous = now;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);

// The title waits here for what "Start" and "Continue" lead into; the room behind it is the saved one.
const shown = game.view.level.id;
void loading.boot([...new Set([startLevelId, shown])], shown);

// Read-only handle for smoke tests and debugging.
if (import.meta.env.DEV) Object.assign(window, { karafener: game });
