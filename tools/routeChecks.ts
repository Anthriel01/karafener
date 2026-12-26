/** npm exec -- vite-node tools/routeChecks.ts
 * Two real traversals per ordinary room, including the closed shutter and each possible return visit.
 * No attacks, inventory, abilities, dashes, forged events or edited actor state.
 */
import { content } from '../src/content';
import { nightYardFor } from '../src/content/levels/gumruk-vardiya';
import { sockets, type Shift } from '../src/content/levels-next/shifts';
import { createSimulation } from '../src/sim/createSimulation';
import { createProfile } from '../src/sim/progression';
import { emptyCommand } from '../src/sim/contracts/input';
import type { LevelDef } from '../src/sim/contracts/level';
import { checkLevel } from './levelChecks';

type Path = [number, number][];
const routes: Record<string, [Path, Path]> = {
  'gumruk-sokak': [
    [[6.2, 9.6], [4.02, 9.35], [4.05, 4.1], [4.16, 2.2], [5.9, 1]],
    [[7.7, 9.25], [7.7, 4], [6.2, 1]],
  ],
  'gumruk-avlu': [
    [[4.65, 15], [4.65, 10.3], [3, 8.3], [3.5, 3], [7.75, 2.7], [12, 1]],
    [[19.75, 14.65], [20.7, 7], [19.6, 3], [12.75, 1]],
  ],
  'gumruk-esik': [
    [[9.5, 10.4], [4.45, 9.9], [4.45, 2.8], [9.85, 1]],
    [[10.8, 15.55], [14.4, 15.55], [14.45, 5.65], [13.55, 2.5], [10.4, 1]],
  ],
  'tuz-rampa': [
    [[15.45, 16.8], [7.5, 17.1], [7.25, 3.1], [5.6, 1]],
    [[15.5, 17.35], [1.65, 17.45], [1.45, 3.05], [5, 2.4], [5.38, 1]],
  ],
  'tuz-setler': [
    [[13.4, 17.95], [13.4, 9.6], [11.3, 8.95], [11.45, 1.68], [12.5, 1]],
    [[3.1, 19.1], [3.45, 8.5], [4.8, 7.55], [4.85, 1.27], [12.5, 1]],
  ],
  'tuz-ambar': [
    [[1.45, 16.6], [1.6, 11.9], [3.63, 11.1], [3.63, 5.5], [6.8, 5.4], [6.9, 2.23], [11.5, 2.15], [12, 1]],
    [[19.82, 16.95], [20.22, 9.34], [12.3, 9.48], [12.2, 1]],
  ],
  'dokum-avlu': [
    [[7.25, 16.95], [6.1, 14.7], [3.4, 13.5], [3.2, 4.1], [9.5, 3.7], [14, 1]],
    [[12.9, 14.65], [12.8, 6.4], [14, 1]],
  ],
  'dokum-oluk': [
    [[6.2, 13.6], [6.35, 4.4], [9.7, 2.6], [17.7, 1]],
    [[6.65, 15.2], [20.65, 14.85], [20.65, 5.7], [18, 1]],
  ],
  'dokum-potahane': [
    [[8.25, 19.15], [8.05, 13.4], [8, 8.3], [9.95, 8], [9.6, 1]],
    [[16.1, 17.95], [20.65, 17.4], [20.45, 8.65], [16.85, 8.1], [16.8, 2.75], [9, 2.75], [9, 1]],
  ],
  'saray-bahce': [
    [[9.5, 14.45], [6.55, 14.45], [5.05, 13.6], [5.05, 9.1], [4.15, 8.8], [4.15, 2.55], [14.95, 2.35], [15, 1]],
    [[9.65, 17.65], [16.7, 17.55], [20.2, 14.7], [20.3, 7.25], [22.25, 7.3], [22.25, 3.85], [15.15, 3.7], [15, 1]],
  ],
  'saray-atolye': [
    [[6.2, 17.5], [5.85, 11], [3.45, 10.65], [3.35, 3.4], [9.65, 2.45], [10, 1]],
    [[16.2, 16.45], [19.9, 16.45], [20.2, 2.25], [10.4, 2.45], [10.1, 1]],
  ],
};

function walk(level: LevelDef, path: Path, wait: number, sneak: boolean) {
  const sim = createSimulation({ content, level, profile: createProfile(), seed: 19 });
  const { player, actors } = sim.view;
  let leg = 0;
  for (let tick = 0; tick < 2400 && player.alive; tick++) {
    const [x, z] = path[leg]!;
    const dx = x - player.pos.x, dz = z - player.pos.z;
    const d = Math.hypot(dx, dz);
    const cmd = emptyCommand();
    cmd.aim = { x, z };
    cmd.sneak = sneak;
    if (d < 0.1 && leg + 1 < path.length) leg++;
    else if (tick >= wait && d > 0.01) cmd.move = { x: dx / d, z: dz / d };
    sim.step(cmd);
    if (sim.drainEvents().some(e => e.type === 'room:exit') && player.alive &&
      player.embers === 0 && actors.every(a => a.alive)) return player.hp;
  }
  return 0;
}

const check = (level: LevelDef, pair: [Path, Path], label = level.id) => {
  const problems = checkLevel(level, content);
  if (problems.length) throw new Error(problems.join(', '));
  const best = pair.map(path => {
    let bestRun = { hp: 0, wait: 0, sneak: true };
    for (const sneak of [true, false]) {
      for (const wait of [0, 90, 180, 270, 360, 450, 540]) {
        const hp = walk(level, path, wait, sneak);
        if (hp > bestRun.hp) bestRun = { hp, wait, sneak };
        if (hp === 100) return bestRun;
      }
    }
    if (bestRun.hp) return bestRun;
    process.exitCode = 1;
    return 'blocked';
  });
  console.log(label, best);
};
for (const [id, pair] of Object.entries(routes)) check(content.levels.get(id), pair);
for (const shift of [undefined, ...Object.keys(sockets) as Shift[]]) {
  check(nightYardFor(shift), routes['gumruk-avlu']!, 'gumruk-vardiya/' + (shift ?? 'none'));
}
