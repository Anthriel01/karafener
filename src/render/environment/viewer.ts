/** Dev-only proof viewer. Open viewer.html?env=gumruk-avlu&overview or omit overview for gameplay framing. */
import * as T from 'three';
import { content as base } from '../../content';
import { previewContent } from '../../content/levels-next/preview';
import { sockets, yardFor, type Shift } from '../../content/levels-next/shifts';
import { shortcut, storeFor } from '../../content/levels-next/tuz-ambar';
import { heightAt } from '../../sim/world/terrain';
import { computeLayer } from '../../sim/light/lamps';
import { emptyCommand } from '../../sim/contracts/input';
import { createSimulation } from '../../sim/createSimulation';
import { createProfile } from '../../sim/progression';
import { IsoCamera } from '../camera';
import { createLanternProp } from '../characters/lantern';
import { CharacterLayer } from '../characters/CharacterLayer';
import { loadCharacterAssets } from '../characters/assets';
import { LightGrid } from '../light/lightGrid';
import { createPatcher } from '../light/patcher';
import { Atmosphere, NIGHT } from '../light/atmosphere';
import { buildEnvironment } from './index';

// ?env=tuz-rampa&snuff&ticks=300 | ?env=tuz-ambar&open | ?env=gumruk-avlu&shift=balya
const query = new URLSearchParams(location.search);
const content = previewContent(base);
const id = query.get('env') ?? 'gumruk-sokak';
const shift = query.get('shift');
const room = id === 'gumruk-avlu' && shift && Object.hasOwn(sockets, shift) ? yardFor(shift as Shift)
  : id === 'tuz-ambar' && query.has('open') ? storeFor([shortcut.id]) : content.levels.get(id);
const level = query.has('x') && query.has('z') ? {
  ...room, playerStart: { ...room.playerStart, pos: { x: Number(query.get('x')), z: Number(query.get('z')) } },
} : room;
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
// Provisional hand-lantern footprint in this snapshot only. Do not mutate the sim's field.
const carrier = view.actors.find(a => a.defId === 'fenerci');
if (carrier && !base.enemies.has('fenerci')) {
  const layer = computeLayer(level, view.light, carrier.pos, 3.7, 1, content.balance.light.falloffCore);
  const intensity = view.light.intensity.slice();
  layer.cells.forEach((i, j) => { intensity[i] = intensity[i]! + layer.values[j]!; });
  grid.update({ ...view.light, intensity, bandAt: p => view.light.bandAt(p) }, 200);
  document.body.dataset.preview = 'handlamp';
} else grid.update(view.light, 200);
const patcher = createPatcher(grid.uniforms);
const atmosphere = new Atmosphere();
const overview = query.has('overview');
const focus = overview ? { x: level.size.w / 2, z: level.size.d / 2 } : level.playerStart.pos;
const camera = new IsoCamera({ ...content.balance.presentation, ...(overview ? {
  cameraViewHeight: (level.size.w + level.size.d) * 0.43 + 3,
} : {}) });
camera.resize(innerWidth, innerHeight);
camera.follow(focus, focus, overview ? 0.85 : heightAt(level, focus), 200);
atmosphere.update(view, focus, 240);
for (const light of atmosphere.root.children) {
  if (light instanceof T.PointLight && light.intensity) light.position.y += heightAt(level, light.position);
}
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
if (carrier && !base.enemies.has('fenerci')) {
  const prop = createLanternProp(actors.lantern, patcher);
  const guard = characters.viewOf(carrier.id)!;
  guard.showProp('shield', false);
  guard.bone('handslotl').getWorldPosition(prop.position);
  prop.position.y -= 0.28;
  scene.add(prop);
}
gl.render(scene, camera.camera);
document.body.dataset.withActors = String(gl.info.render.calls);
document.body.dataset.ready = 'true';
