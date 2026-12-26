/**
 * Headless run of every level. Placeholder: a seeded wandering bot only; the skill-level and
 * exploit bots of ARCHITECTURE.md are not written yet.
 */
import { createRng } from '../src/core/rng';
import { content } from '../src/content';
import { createProfile, createSimulation, emptyCommand, TICK_RATE } from '../src/sim';

const SECONDS = 60;
const seed = Number(process.argv.at(-1)) || 1;

for (const level of content.levels.all()) {
  const sim = createSimulation({ level, seed, profile: createProfile(), content });
  const rng = createRng(seed);
  const cmd = emptyCommand();
  const started = performance.now();
  for (let tick = 0; tick < SECONDS * TICK_RATE; tick++) {
    if (tick % TICK_RATE === 0) {
      cmd.move = { x: rng.range(-1, 1), z: rng.range(-1, 1) };
      cmd.aim = { x: rng.range(0, level.size.w), z: rng.range(0, level.size.d) };
      cmd.sneak = rng.next() < 0.3;
    }
    sim.step(cmd);
    sim.drainEvents();
  }
  const ms = ((performance.now() - started) / (SECONDS * TICK_RATE)).toFixed(4);
  const p = sim.view.player.pos;
  console.log(`${level.id}: ${SECONDS}s, ${ms} ms/tick, end ${p.x.toFixed(2)},${p.z.toFixed(2)}, hash ${sim.stateHash()}`);
}
console.log('Note: balance bots are not implemented yet (see DESIGN §6).');
