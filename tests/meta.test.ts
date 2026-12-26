/** The layer around the rooms (V1-V3): the route, old saves, chests, Aynı Gece, shades, the pad. */
import { describe, expect, it } from 'vitest';
import { awardChest, chestPool, earn, newCollection, openChest, wear } from '../src/app/collection';
import { dailyPick, dateKey, todays } from '../src/app/daily';
import { createDeathScene } from '../src/app/deathScene';
import { pageAt } from '../src/app/menus';
import { lookModels } from '../src/app/models';
import { roomDone} from '../src/app/tally';
import { destination, roomToOpen, rooms } from '../src/app/route';
import { readSave } from '../src/app/save';
import { Session } from '../src/app/session';
import { createShadeRecorder, playback, SHADE_EVERY_TICKS, SHADE_SAMPLES, SHADE_TRIES, shadeFrames } from '../src/app/shades';
import { createVariants, DAY_YARD } from '../src/app/variants';
import { content } from '../src/content';
import { stations } from '../src/content/levels/siginak';
import { modifiersFor } from '../src/content/modifiers';
import { tMaybe } from '../src/content/strings';
import { heldButtons, menuPresses, PAD, padState, type PadSnapshot } from '../src/input/gamepad';
import { createProfile } from '../src/sim/progression';

const all = () => true;
const only = (...ids: string[]) => (id: string) => ids.includes(id);

describe('route', () => {
  it('follows a door, and the hideout leads where the story stands', () => {
    expect(destination('gumruk-sokak', 'gumruk-avlu', [], all)).toEqual({ kind: 'room', id: 'gumruk-avlu' });
    expect(destination('siginak', 'tuz-rampa', [], all)).toEqual({ kind: 'room', id: 'tuz-rampa' });
    expect(destination('siginak', 'tuz-rampa', ['kandilci', 'canci'], all)).toEqual({ kind: 'room', id: 'saray-bahce' });
    expect(destination('yaghane', 'end', ['kandilci'], all)).toEqual({ kind: 'room', id: 'siginak' });
  });

  it('ends only behind the last boss', () => {
    expect(destination('perde-sahnesi', 'end', [], all)).toEqual({ kind: 'ending' });
    expect(destination('yaghane', 'end', [], only('yaghane'))).toMatchObject({ kind: 'unbuilt' });
  });

  it('walks past rooms that are not built', () => {
    expect(destination('yaghane', 'end', [], only('yaghane', 'tuz-rampa'))).toEqual({ kind: 'room', id: 'tuz-rampa' });
    expect(roomToOpen('tuz-setler', [], only('gumruk-sokak', 'tuz-ambar'), 'gumruk-sokak')).toBe('tuz-ambar');
    expect(roomToOpen('saray-atolye', [], only('gumruk-sokak'), 'gumruk-sokak')).toBe('gumruk-sokak');
    expect(roomToOpen('no-such-room', [], only('gumruk-sokak'), 'gumruk-sokak')).toBe('gumruk-sokak');
    expect(rooms(all)).not.toContain('siginak');
    expect(new Set(rooms(all)).size).toBe(rooms(all).length);
  });
});

/** As written by v0: version 2 without any of the later fields. */
const v0 = (over: object, run: object = {}) =>
  JSON.stringify({
    version: 2,
    settings: { language: 'tr', barks: true, master: 0.5, music: 0.7, sfx: 0.9 },
    usedKeys: ['E'],
    run: {
      levelId: 'yaghane',
      profile: { ...createProfile(), level: 4, xp: 900, secrets: ['secret:yaghane:s1'], ...over },
      stats: { playMs: 1000, deaths: 2 },
      met: ['kandilci'],
      ...run,
    },
  });

describe('a v0 save', () => {
  it('opens whole, with the new fields empty', () => {
    const data = readSave(v0({}))!;
    expect(data.run).toMatchObject({ levelId: 'yaghane', shades: {}, beaten: [], shifts: [], met: ['kandilci'] });
    expect(data.run!.profile).toMatchObject({ level: 4, xp: 900 });
    expect(data.settings).toMatchObject({ master: 0.5, difficulty: 'gece' });
    expect(data.usedKeys).toEqual(['E']);
    expect(data.daily).toBeNull();
    // Names already found are on the wall.
    // And a boss already met keeps his name on the pages.
    expect(data.collection).toEqual({ ...newCollection(), names: ['s1'], met: ['kandilci'] });
  });

  it('counts a finished game as the Lamplighter put out, and goes on past him', () => {
    const text = v0({ completed: true });
    expect(readSave(text)!.run!.beaten).toEqual(['kandilci']);
    let stored = text;
    const session = new Session({
      content,
      storage: () => ({ getItem: () => stored, setItem: (_k, v) => void (stored = v) }),
      seed: 1,
      startLevelId: 'gumruk-sokak',
    });
    // Rooms behind the old ending exist now: the story is open again, at the hideout.
    expect(session.canContinue).toBe(content.levels.has('siginak'));
    if (session.canContinue) expect(session.savedRoom()).toBe('siginak');
  });
});

describe('the wall of names', () => {
  it('has a name for every secret of the story', () => {
    const secrets = rooms((id) => content.levels.has(id)).flatMap((id) => content.levels.get(id).secrets ?? []);
    expect(secrets.filter((s) => !tMaybe(`name.${s.id}`)).map((s) => s.id)).toEqual([]);
  });
});

describe('the pages', () => {
  it('does not name a boss before he is met', () => {
    const c = newCollection();
    const deed = (id: string) => lookModels(c).find((l) => l.id === id)!.deed;
    expect(deed('cloak-kokboya')).toBe('');
    expect(deed('cloak-murekkep')).not.toBe('');
    c.met.push('canci');
    expect(deed('cloak-kokboya')).toContain('Çancı');
  });
});

describe('rooms that change', () => {
  const variant = createVariants(content);
  const plain = { beaten: [], shortcuts: [] };

  it('gives the plain room until something has happened, and each variant once', () => {
    for (const id of ['gumruk-vardiya', 'siginak', 'tuz-ambar', 'gumruk-avlu']) {
      expect(variant(id, plain)).toBe(content.levels.get(id));
    }
    const moved = variant('gumruk-vardiya', { ...plain, yardLamp: 'tarti' });
    expect(moved).not.toBe(content.levels.get('gumruk-vardiya'));
    expect(variant('gumruk-vardiya', { ...plain, yardLamp: 'tarti' })).toBe(moved);
    expect(variant('siginak', { ...plain, beaten: ['canci'] }).exits[0]!.to).toBe('saray-bahce');
    const open = variant('tuz-ambar', { ...plain, shortcuts: ['tuz-ambar/kepenk'] });
    expect(open.blockers!.length).toBeLessThan(content.levels.get('tuz-ambar').blockers!.length);
  });
});

describe('the hideout stations', () => {
  it('opens the page the hero stands at, and none in the middle of nowhere', () => {
    expect(pageAt(stations.names)).toBe('names');
    expect(pageAt(stations.wardrobe)).toBe('looks');
    expect(pageAt(stations.terms)).toBe('shifts');
    expect(pageAt({ x: -40, z: -40 })).toBeNull();
  });
});

describe('the yard lamp', () => {
  it('is remembered only when the yard is walked out of', () => {
    const save = readSave(v0({}), 'tr')!;
    const session = { save, daily: null, levelId: DAY_YARD, lastLamp: 'tarti', lit: true, shifts: [] };
    expect(save.run!.yardLamp).toBeUndefined();
    roomDone(session as unknown as Session, content);
    expect(save.run!.yardLamp).toBe('tarti');
    expect(readSave(JSON.stringify(save), 'tr')!.run!.yardLamp).toBe('tarti');
  });
});

describe('lantern chests', () => {
  it('gives each look once and each room one chest', () => {
    const c = newCollection();
    const size = chestPool(c).length;
    expect(size).toBeGreaterThan(0);
    expect(awardChest(c, 'a')).toBe(true);
    expect(awardChest(c, 'a')).toBe(false);
    for (let i = 0; i < size + 3; i++) awardChest(c, `room-${i}`);
    expect(c.chests).toBe(size);
    const got = new Set<string>();
    for (let i = 0; i < size; i++) got.add(openChest(c, 0.999)!);
    expect(got.size).toBe(size);
    expect(openChest(c, 0)).toBeNull();
    expect(chestPool(c)).toEqual([]);
  });

  it('wears only what is owned, in its own place', () => {
    const c = newCollection();
    wear(c, 'cloak', 'cloak-kirec');
    expect(c.equipped).toEqual({});
    expect(earn(c, { boss: 'hayali' })).toEqual(['cloak-kirec']);
    expect(earn(c, { boss: 'hayali' })).toEqual([]);
    wear(c, 'glass', 'cloak-kirec');
    expect(c.equipped).toEqual({});
    wear(c, 'cloak', 'cloak-kirec');
    expect(c.equipped).toEqual({ cloak: 'cloak-kirec' });
    wear(c, 'cloak', null);
    expect(c.equipped).toEqual({});
  });
});

describe('Aynı Gece', () => {
  it('is the same for everyone on a day and forgets yesterday', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const pick = dailyPick('2026-12-26', ids)!;
    expect(dailyPick('2026-12-26', ids)).toEqual(pick);
    expect(pick.shifts).toHaveLength(2);
    const days = Array.from({ length: 30 }, (_, i) => dailyPick(`2027-01-${i + 1}`, ids)!.levelId);
    expect(new Set(days).size).toBeGreaterThan(1);
    expect(dailyPick('2026-12-26', [])).toBeNull();
    expect(dateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
    const done = { date: '2026-12-25', playMs: 9, deaths: 1, line: 'x' };
    expect(todays(done, '2026-12-25')).toBe(done);
    expect(todays(done, '2026-12-26')).toMatchObject({ date: '2026-12-26', deaths: 0, line: null });
  });
});

describe('difficulty and conditions', () => {
  it('becomes one set of rules', () => {
    expect(modifiersFor('gece', [])).toMatchObject({ damageTaken: 1, detectionTime: 1, emberCap: null });
    expect(modifiersFor('fisilti', ['tek-fitil', 'kor-fener'])).toMatchObject({
      damageTaken: 0.7,
      noRelight: true,
      emberCap: 2,
      noArrows: true,
    });
  });
});

describe('shades', () => {
  const walk = (recorder: ReturnType<typeof createShadeRecorder>, ticks: number) => {
    for (let tick = 0; tick < ticks; tick++) recorder.sample(tick, { x: (tick % 997) / 10, z: 20.123 });
  };

  it('keeps the last twelve tries, small enough to save', () => {
    const recorder = createShadeRecorder();
    let pile: number[][] = [];
    for (let i = 0; i < SHADE_TRIES + 3; i++) {
      walk(recorder, SHADE_EVERY_TICKS * (SHADE_SAMPLES + 50));
      pile = recorder.commit(pile);
    }
    expect(pile).toHaveLength(SHADE_TRIES);
    expect(pile[0]).toHaveLength(SHADE_SAMPLES * 2);
    expect(JSON.stringify(pile).length).toBeLessThan(150 * 1024);
    walk(recorder, SHADE_EVERY_TICKS * 3);
    expect(recorder.commit(pile)).toHaveLength(SHADE_TRIES);
  });

  it('walks them together and pulls them into the lantern', () => {
    const track = (x: number) => Array.from({ length: 40 }, (_, i) => (i % 2 ? 0 : x * 100 + i));
    const lantern = { x: 3, z: 4 };
    const start = shadeFrames([track(1), track(8)], 0, lantern);
    expect(start.map((f) => Math.round(f.x))).toEqual([1, 8]);
    const end = shadeFrames([track(1), track(8)], playback.totalMs, lantern);
    for (const f of end) expect(f).toMatchObject({ x: 3, z: 4, alpha: 0 });
  });
});

describe('falling again', () => {
  it('plays the second death of a room faster', () => {
    const death = createDeathScene();
    const by = { id: null, pos: { x: 0, z: 0 } };
    death.begin('yaghane', by);
    expect(death.speed).toBe(1);
    death.end();
    death.begin('yaghane', by);
    expect(death.speed).toBeGreaterThan(1.5);
    death.begin('tuz-rampa', by);
    expect(death.speed).toBe(1);
  });
});

describe('gamepad', () => {
  const pad = (buttons: number[], axes = [0, 0, 0, 0]): PadSnapshot => ({
    axes,
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })),
  });

  it('counts a press once and keeps a hold held', () => {
    const now = pad([PAD.x, PAD.a, PAD.lt, PAD.lb]);
    const first = padState(now, new Set(), { x: 0, z: 0 }, { x: 0, z: 1 }, 45);
    expect(first).toMatchObject({ attack: true, dash: true, sneakDown: true, absorb: true, shoot: false });
    const second = padState(now, heldButtons(now), { x: 0, z: 0 }, { x: 0, z: 1 }, 45);
    expect(second).toMatchObject({ attack: false, dash: false, sneakDown: true, absorb: true });
  });

  it('walks along the screen and aims where the right stick points', () => {
    const still = padState(pad([], [0.1, -0.1, 0, 0]), new Set(), { x: 5, z: 5 }, { x: 0, z: 1 }, 45);
    expect(still.move).toEqual({ x: 0, z: 0 });
    expect(still.aim).toEqual({ x: 5, z: 8 });
    // Stick up is screen up: (-x, -z) with the camera turned 45 degrees.
    const up = padState(pad([], [0, -1, 1, 0]), new Set(), { x: 5, z: 5 }, { x: 0, z: 1 }, 45);
    expect(up.move.x).toBeCloseTo(-Math.SQRT1_2);
    expect(up.move.z).toBeCloseTo(-Math.SQRT1_2);
    expect(Math.hypot(up.aim.x - 5, up.aim.z - 5)).toBeCloseTo(7);
  });

  it('drives menus by presses, not by holding', () => {
    const down = pad([PAD.down, PAD.a]);
    const first = menuPresses(down, new Set());
    expect(first.presses).toEqual(['down', 'confirm']);
    expect(menuPresses(down, first.now).presses).toEqual([]);
  });
});
