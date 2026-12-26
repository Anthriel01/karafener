/**
 * Animation lab (dev server only): /src/render/lab/index.html
 * Query: ?manual stops the clock so tools can step it through `window.lab`.
 */
import * as THREE from 'three';
import { MOVES, Stage } from './stage';

const query = new URLSearchParams(window.location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const panel = document.querySelector<HTMLElement>('#panel')!;
const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
gl.shadowMap.enabled = true;
gl.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
const stage = new Stage(gl);
let speed = 1;
let current = 'hero';

const resize = (): void => {
  gl.setSize(window.innerWidth, window.innerHeight, false);
  stage.resize(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', resize);
resize();

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.textContent = label;
  element.addEventListener('click', onClick);
  panel.append(element);
  return element;
}

function slider(label: string, min: number, max: number, value: number, step: number, set: (v: number) => void): void {
  const wrap = document.createElement('label');
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min, max, step, value });
  const text = document.createElement('span');
  const sync = () => {
    set(Number(input.value));
    text.textContent = `${label} ${input.value}`;
  };
  input.addEventListener('input', sync);
  wrap.append(input, text);
  panel.append(wrap);
  sync();
}

function buildPanel(): void {
  panel.replaceChildren();
  for (const id of [...Object.keys(MOVES), 'all']) {
    button(id.toUpperCase(), () => {
      current = id;
      stage.show(id);
      buildPanel();
    }).setAttribute('aria-pressed', String(id === current));
  }
  const gap = document.createElement('label');
  panel.append(gap);
  for (const move of Object.keys(MOVES[current === 'all' ? 'hero' : current]!)) button(move, () => stage.show(current, move));
  slider('speed ×', 0, 1.5, speed, 0.05, (v) => (speed = v));
  slider('facing °', -180, 180, stage.facing, 5, (v) => (stage.facing = v));
  slider('embers', 0, 6, stage.embers, 1, (v) => (stage.embers = v));
}

await stage.load();
if (query.has('manual')) panel.classList.add('hidden');
else buildPanel();
stage.step(0);

let previous = performance.now();
const tick = (now: number): void => {
  stage.step(Math.min(50, now - previous) * speed);
  previous = now;
  requestAnimationFrame(tick);
};
if (!query.has('manual')) requestAnimationFrame(tick);

Object.assign(window, {
  lab: {
    show: (id: string, move?: string, zoom?: number) => stage.show(id, move, zoom),
    face: (degrees: number) => (stage.facing = degrees),
    tilt: (degrees: number) => (stage.pitch = degrees),
    /** Steps the clock in 1/60 s frames; renders each one. */
    advance(ms: number): void {
      for (let left = ms; left > 0.01; left -= 1000 / 60) stage.step(Math.min(left, 1000 / 60));
    },
    points: (id: string, names: string[]) => stage.points(id, names).map((p) => [p.x, p.y, p.z]),
    ready: true,
  },
});
