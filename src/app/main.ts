/** Composition root: builds the concrete modules, wires them together and runs the frame loop. */
import { createAudio } from '../audio';
import { content } from '../content';
import { createInput } from '../input';
import { createRenderer } from '../render';
import { createUi } from '../ui';
import { Game } from './Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const uiRoot = document.querySelector<HTMLElement>('#ui');
if (!canvas || !uiRoot) throw new Error('index.html is missing #game or #ui');

// Development aids: ?level=<id>&seed=<n>
const query = new URLSearchParams(window.location.search);
const requested = query.get('level');
const startLevelId = requested && content.levels.has(requested) ? requested : content.startLevelId;
const seed = Number(query.get('seed') ?? 1) || 1;

const renderer = createRenderer(canvas, content);
const audio = createAudio();
const ui = createUi(uiRoot, {
  onStart: () => game.start(),
  onResume: () => game.resume(),
  onRestart: () => game.restart(),
  onTitle: () => game.toTitle(),
  onPickUpgrade: (id) => game.pickUpgrade(id),
});
const input = createInput({
  surface: canvas,
  screenToGround: (x, y) => renderer.screenToGround(x, y),
  cameraYawDeg: content.balance.presentation.cameraYawDeg,
  onPause: () => game.togglePause(),
  onBlur: () => game.pause(),
});
const game: Game = new Game({
  content,
  renderer,
  audio,
  ui,
  input,
  storage: () => window.localStorage,
  seed,
  startLevelId,
});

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

// Read-only handle for smoke tests and debugging.
if (import.meta.env.DEV) Object.assign(window, { karafener: game });
