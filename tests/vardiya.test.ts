import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { previewContent, saltRooms } from '../src/content/levels-next/preview';
import { sockets, yardFor, type Shift } from '../src/content/levels-next/shifts';
import { shortcut, storeFor } from '../src/content/levels-next/tuz-ambar';
import ramp from '../src/content/levels-next/tuz-rampa';
import beds from '../src/content/levels-next/tuz-setler';
import { emptyCommand } from '../src/sim/contracts/input';
import type { LevelDef } from '../src/sim/contracts/level';
import type { SimWorld } from '../src/sim/contracts/world';
import { createSimulation } from '../src/sim/createSimulation';
import { createProfile } from '../src/sim/progression';
import { district } from '../src/content/environment/district';
import { hasLineOfSight } from '../src/sim/world/collision';
import { checkLevel } from '../tools/levelChecks';

const preview = previewContent(content);
const shifts = Object.keys(sockets) as Shift[];
const run = (level: LevelDef) => createSimulation({ level, seed: 19, profile: createProfile(), content: preview });

/** Movement only. Until enemy content lands, use the real handlamp grid at a provisional radius. */
function slipPast(level: LevelDef, path: [number, number][], delay = 0) {
  const sim = run(level);
  const { player, actors } = sim.view;
  const bearer = actors.find(a => a.defId === 'fenerci');
  const lamp = bearer && !content.enemies.has('fenerci') ? (sim.view as SimWorld).addLightPool({
    pos: bearer.pos, source: 'handlamp', ttlMs: 60000, radius: 3.7, intensity: 1,
  }) : undefined;
  let leg = 0;
  for (let t = 0; t < 1800; t++) {
    const cmd = emptyCommand();
    const [x, z] = path[leg]!;
    const dx = x - player.pos.x, dz = z - player.pos.z;
    const d = Math.hypot(dx, dz);
    cmd.aim = { x, z };
    cmd.sneak = true;
    if (d < 0.1 && leg < path.length - 1) leg++;
    else if (t >= delay && d > 0.01) cmd.move = { x: dx / d, z: dz / d };
    if (lamp && bearer) Object.assign(lamp.pos, bearer.pos);
    sim.step(cmd);
    if (sim.drainEvents().some(e => e.type === 'room:exit')) {
      expect(player.embers).toBe(0);
      expect(actors.every(a => a.alive)).toBe(true);
      return;
    }
  }
  throw new Error(level.id + ' stopped on leg ' + leg);
}

describe('Vardiya', () => {
  it('checks both store states and every socket, including keeper and secret access', () => {
    const levels = [...saltRooms, storeFor([shortcut.id]), ...shifts.map(yardFor)];
    for (const level of levels) expect(checkLevel(level, preview)).toEqual([]);
  });
  it('draws the keeper down, then back up to relight the east lamp', () => {
    const sim = run(ramp);
    const cmd = emptyCommand();
    cmd.aim = ramp.lamps[0]!.pos;
    sim.step({ ...cmd, absorb: true });
    expect(sim.view.absorbPreview).toMatchObject({ inRange: true, hasLineOfSight: true, lampId: 'mazgal' });
    sim.step(cmd);
    expect(sim.view.lamps[0]!.lit).toBe(false);
    let onApron = false;
    for (let i = 0; i < 1500 && !sim.view.lamps[0]!.lit; i++) {
      sim.step(cmd);
      if (sim.view.actors[0]!.height === 0) onApron = true;
    }
    expect(onApron).toBe(true);
    expect(sim.view.lamps[0]!.lit).toBe(true);
    expect(sim.view.actors[0]!.height).toBe(2);
  });
  it('keeps two approaches to each salt room clear without spending or fighting', () => {
    slipPast(ramp, [[15.45, 16.8], [7.5, 17.1], [7.25, 3.1], [5.6, 1]]);
    slipPast(ramp, [[15.5, 17.35], [1.65, 17.45], [1.45, 3.05], [5, 2.4], [5.38, 1]], 90);
    slipPast(beds, [[13.4, 17.95], [13.4, 9.6], [11.3, 8.95], [11.45, 1.68], [12.5, 1]]);
    slipPast(beds, [[3.1, 19.1], [3.45, 8.5], [4.8, 7.55], [4.85, 1.27], [12.5, 1]]);
    slipPast(storeFor([]), [[1.45, 16.6], [1.6, 11.9], [3.63, 11.1], [3.63, 5.5], [6.8, 5.4], [6.9, 2.23], [11.5, 2.15], [12, 1]]);
    slipPast(storeFor([]), [[19.82, 16.95], [20.22, 9.34], [12.3, 9.48], [12.2, 1]]);
  }, 20000);
  it('only opens the central shortcut from inside and keeps the original store closed', () => {
    const inside = { x: 12, z: 11.45 };
    expect(shortcut.reached(inside)).toBe(true);
    expect(shortcut.reached({ x: 12, z: 12.85 })).toBe(false);
    const open = storeFor([shortcut.id]);
    expect(hasLineOfSight(open, open.playerStart.pos, inside)).toBe(true);
    expect(hasLineOfSight(storeFor([]), open.playerStart.pos, inside)).toBe(false);
    slipPast(open, [[11.5, 9.8], [11.3, 1]], 210);
  });
  it.each(shifts)('moves only %s, preserving the XP identity and leaving a hook', shift => {
    const level = yardFor(shift);
    const base = yardFor();
    expect(level.id).toBe(base.id);
    expect(level.lamps.filter((l, i) => l !== base.lamps[i])).toEqual([
      { ...base.lamps.find(l => l.id === shift), pos: sockets[shift] },
    ]);
    expect(district(level).filter(p => p.asset === 'hook')).toHaveLength(1);
    expect(district(base).some(p => p.asset === 'hook')).toBe(false);
    slipPast(level, [[12.16, 9.6], [12, 1.1]], shift === 'tarti' ? 360 : 540);
    slipPast(level, [[4.65, 15], [4.65, 10.3], [3, 8.3], [3.5, 3], [7.75, 2.7], [12, 1]]);
    slipPast(level, [[19.75, 14.65], [20.7, 7], [19.6, 3], [12.75, 1]]);
  }, 15000);
});
