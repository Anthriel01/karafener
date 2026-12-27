/** The last scene's clock and what stands aside for it (V1-V3 §5). */
import { describe, expect, it } from 'vitest';
import { createArena } from '../src/app/arena';
import { createFinale } from '../src/app/finale';
import { screenModel, type ModelContext } from '../src/app/screenModel';
import { resolveCues } from '../src/audio/mapping';
import { content } from '../src/content';
import { FINALE_SCENE, isAct, SHADE_BOSSES } from '../src/content/cinematics';
import type { SimEvent } from '../src/sim/contracts/events';
import { emptyCommand } from '../src/sim/contracts/input';
import type { WorldView } from '../src/sim/contracts/view';
import type { SimWorld } from '../src/sim/contracts/world';
import { createSimulation } from '../src/sim/createSimulation';
import { createProfile } from '../src/sim/progression';

const view = { player: { pos: { x: 0, z: 0 } }, tick: 0 } as unknown as WorldView;
const pos = { x: 1, z: 2 };
const beat = (stage: 'kneel' | 'absorbed' | 'lamp-out' | 'done') =>
  ({ type: 'boss:finale' as const, actorId: 2, stage, pos, tick: 0 });

function scene() {
  const keys: (string | null)[] = [];
  const hud: boolean[] = [];
  const glints: [number, number][] = [];
  let walking = 0;
  const finale = createFinale({
    ui: {
      setFinale: (on: boolean) => void hud.push(on),
      setAction: (a: { key: string } | null) => void keys.push(a?.key ?? null),
      glint: (x: number, y: number) => void glints.push([x, y]),
    } as never,
    renderer: { handleEvents: () => {} } as never,
    audio: { play: () => {} } as never,
    arena: {
      join: () => ((walking = 2), []),
      walk: () => (walking > 0 && walking--, false),
      get walking() {
        return walking > 0;
      },
    } as never,
    over: () => ({ x: 10, y: 20 }),
  });
  return { finale, keys, hud, glints };
}

describe('the finale', () => {
  it('names the key only to a hero who has stood still for four seconds', () => {
    const { finale, keys, hud } = scene();
    finale.beat(beat('kneel'), undefined);
    expect(finale.active).toBe(true);
    expect(hud).toEqual([true]);
    finale.listen(emptyCommand(), FINALE_SCENE.hintAfterMs - 100);
    finale.listen({ ...emptyCommand(), move: { x: 1, z: 0 } }, 100);
    finale.listen(emptyCommand(), FINALE_SCENE.hintAfterMs - 100);
    expect(keys).toEqual([null]);
    finale.listen(emptyCommand(), 200);
    finale.listen(emptyCommand(), FINALE_SCENE.hintAfterMs);
    expect(keys).toEqual([null, 'Q']);
  });

  it('takes the shadow with Q wherever the pointer is', () => {
    const { finale } = scene();
    const lit = { ...view, echoes: [{ id: 'finale:shadow', pos: { x: 3, z: 4 } }] } as unknown as WorldView;
    const q = { ...emptyCommand(), absorb: true, aim: { x: 9, z: 9 } };
    expect(finale.aim(q, lit)).toBe(q);
    finale.beat(beat('kneel'), undefined);
    expect(finale.aim(q, lit).aim).toEqual({ x: 3, z: 4 });
    expect(finale.aim({ ...q, absorb: false }, lit).aim).toEqual({ x: 9, z: 9 });
  });

  it('lights a name over each lamp and closes once, after the shades are home and the dark has stood', () => {
    const { finale, glints } = scene();
    finale.beat(beat('kneel'), undefined);
    finale.beat(beat('absorbed'), undefined);
    finale.beat(beat('lamp-out'), undefined);
    finale.beat(beat('done'), undefined);
    expect(glints).toEqual([[10, 20]]);
    // Two frames of walking do not count towards the dark.
    expect(finale.closes(FINALE_SCENE.holdMs, view)).toBe(false);
    expect(finale.closes(100, view)).toBe(false);
    expect(finale.closes(FINALE_SCENE.holdMs, view)).toBe(true);
    expect(finale.closes(FINALE_SCENE.holdMs, view)).toBe(false);
    expect(finale.active).toBe(false);
  });

  it('gives the HUD back when a new night starts in the middle of it', () => {
    const { finale, hud } = scene();
    finale.beat(beat('kneel'), undefined);
    finale.reset();
    expect(hud).toEqual([true, false]);
  });

  it('takes the shades of the run along without a screen of their own', () => {
    const arena = createArena();
    expect(arena.join(undefined)).toEqual([]);
    expect(arena.won('hayali', [])).toEqual([]);
    expect(arena.due(10_000, false)).toBe(false);
  });

  it('ends the room without a walk to its door, once', () => {
    const sim = createSimulation({ level: content.levels.get('perde-sahnesi'), seed: 1, profile: createProfile(), content });
    sim.drainEvents();
    // The door still waits for the boss.
    sim.leaveRoom();
    expect(sim.drainEvents()).toEqual([]);
    for (const actor of (sim.view as SimWorld).actors) if (actor.isBoss) actor.alive = false;
    sim.leaveRoom();
    sim.leaveRoom();
    expect(sim.drainEvents().filter((e) => e.type === 'room:exit')).toMatchObject([{ to: 'end' }]);
  });

  it('counts three acts for Hayalî, not the lock on the last wick', () => {
    expect(content.bosses.get('hayali').phases.filter(isAct)).toHaveLength(3);
    for (const id of SHADE_BOSSES) expect(content.bosses.has(id), id).toBe(true);
  });

  it('is heard only as lamps going out', () => {
    const cues = (stage: Parameters<typeof beat>[0]) => resolveCues([beat(stage)] as SimEvent[], view).map((c) => c.sound);
    expect(cues('kneel')).toEqual([]);
    expect(cues('absorbed')).toEqual([]);
    expect(cues('lamp-out')).toEqual(['lamp-out']);
    expect(cues('done')).toEqual([]);
  });

  it('shows the last painting alone before its words', () => {
    const context = {
      content,
      startLevelId: 'gumruk-sokak',
      session: { save: { run: null, collection: { shiftMarks: {} } } },
      view: { player: { level: 1 } },
      menus: {},
    } as unknown as ModelContext;
    const run = (picture: boolean) => screenModel('ending', { ...context, picture });
    expect(run(true)).toMatchObject({ screen: 'ending', picture: true });
    expect(run(false)).not.toHaveProperty('picture');
  });
});
