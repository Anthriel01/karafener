/** Dev-only proof viewer. Open viewer.html?env=gumruk-avlu&overview or omit overview for gameplay framing. */
import * as T from 'three';
import { content } from '../../content';
import { emptyCommand } from '../../sim/contracts/input';
import { createSimulation } from '../../sim/createSimulation';
import { createProfile } from '../../sim/progression';
import { IsoCamera } from '../camera';
import { CharacterLayer } from '../characters/CharacterLayer';
import { loadCharacterAssets } from '../characters/assets';
import { LightGrid } from '../light/lightGrid';
import { createPatcher } from '../light/patcher';
import { Atmosphere, NIGHT } from '../light/atmosphere';
import { buildEnvironment } from './index';

const query = new URLSearchParams(location.search);
const level = content.levels.get(query.get('env') ?? 'gumruk-sokak');
const simulation = createSimulation({ level, content, profile: createProfile(), seed: 19 });
const { view } = simulation;
const time = Number(query.get('ticks') ?? 0);
for (let i = 0; i < time; i++) {
  const cmd = emptyCommand();
  cmd.aim = level.lamps[0]?.pos ?? level.playerStart.pos;
  cmd.absorb = query.has('snuff') && i === 0;
  simulation.step(cmd);
  simulation.drainEvents();
}
document.body.dataset.flames = view.lamps.map(l => l.lit ? 'on' : l.relightProgress.toFixed(2)).join(' ');
const gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.setSize(innerWidth, innerHeight);
gl.shadowMap.enabled = true;
gl.shadowMap.type = T.PCFShadowMap;
document.body.appendChild(gl.domElement);
const scene = new T.Scene();
scene.background = NIGHT;
const grid = new LightGrid(content.balance.light);
grid.update(view.light, 200);
const patcher = createPatcher(grid.uniforms);
const atmosphere = new Atmosphere();
const overview = query.has('overview');
const focus = overview ? { x: level.size.w / 2, z: level.size.d / 2 } : level.playerStart.pos;
const camera = new IsoCamera({ ...content.balance.presentation, ...(overview ? {
  cameraViewHeight: (level.size.w + level.size.d) * 0.43 + 3,
} : {}) });
camera.resize(innerWidth, innerHeight);
camera.follow(focus, focus, overview ? 0.85 : 0, 200);
atmosphere.update(view, focus, 240);
const [env, actors] = await Promise.all([buildEnvironment(level, patcher), loadCharacterAssets()]);
scene.add(atmosphere.root, env.root);
env.update(view, 200 + 1000 * time / 60);
gl.render(scene, camera.camera);
document.body.dataset.calls = String(gl.info.render.calls);
document.body.dataset.triangles = String(gl.info.render.triangles);
const sets = new Map(content.animsets.all().map(set => [set.id, set]));
const characters = new CharacterLayer(content, actors, patcher, sets);
scene.add(characters.root);
characters.update(view, 1, 100);
gl.render(scene, camera.camera);
document.body.dataset.ready = 'true';
