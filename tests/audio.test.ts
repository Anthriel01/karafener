import { existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { attackSound, resolveCues, surfaceAt } from '../src/audio/mapping';
import { bossBrink, DEATH_CUES, lastBreath, PEAKS } from '../src/audio/moments';
import { createMusicDirector, fadeSeconds, HOLD_MS, musicTarget } from '../src/audio/music';
import { LOOPS, SOUNDS } from '../src/audio/sounds';
import { spatialise } from '../src/audio/spatial';
import { content } from '../src/content';
import type { SimEvent } from '../src/sim/contracts/events';
import type { WorldView } from '../src/sim/contracts/view';

const actor = (awareness: 'unaware' | 'searching' | 'alerted', extra = {}) => ({
  alive: true,
  awareness,
  isBoss: false,
  ...extra,
});

describe('music', () => {
  it('picks the layer from the worst awareness', () => {
    expect(musicTarget('playing', [actor('unaware'), actor('searching')])).toBe('searching');
    expect(musicTarget('playing', [actor('searching'), actor('alerted')])).toBe('alerted');
    expect(musicTarget('playing', [actor('alerted', { alive: false })])).toBe('calm');
    expect(musicTarget('playing', [actor('alerted', { isBoss: true })])).toBe('boss');
    expect(musicTarget('dead', [])).toBe('silent');
    expect(musicTarget('ending', [])).toBe('ending');
  });

  it('jumps to the alarm and falls only after the tension has stayed down', () => {
    const director = createMusicDirector('calm');
    expect(director.update('alerted', 16)).toBe('alerted');
    const hold = HOLD_MS.alerted!;
    // Losing the player for a moment does not change the music.
    expect(director.update('calm', hold - 100)).toBe('alerted');
    expect(director.update('alerted', 16)).toBe('alerted');
    expect(director.update('calm', hold - 100)).toBe('alerted');
    // Wavering between two lower states still counts as "lower".
    expect(director.update('searching', 100)).toBe('searching');
    expect(director.update('calm', HOLD_MS.searching! - 1)).toBe('searching');
    expect(director.update('calm', 1)).toBe('calm');
  });

  it('lets the search creep in and the alarm hit at once', () => {
    expect(fadeSeconds('calm', 'searching')).toBeGreaterThanOrEqual(2);
    expect(fadeSeconds('calm', 'searching')).toBeLessThanOrEqual(3);
    expect(fadeSeconds('searching', 'alerted')).toBeLessThan(0.1);
  });

  it('ignores a one-tick flicker and switches to the boss at once', () => {
    const director = createMusicDirector('calm');
    director.update('searching', 16);
    expect(director.update('calm', 16)).toBe('calm');
    expect(director.update('searching', 16)).toBe('calm');
    expect(director.update('boss', 16)).toBe('boss');
    expect(director.update('silent', 16)).toBe('silent');
  });
});

describe('sound mapping', () => {
  const view = {
    player: { pos: { x: 1, z: 1 } },
    actors: [{ id: 2, pos: { x: 4, z: 1 }, isBoss: false }],
    level: {
      floors: [
        { asset: 'floor/stone', rect: { x: 0, z: 0, w: 10, d: 10 } },
        { asset: 'floor/wood-deck', rect: { x: 0, z: 0, w: 2, d: 2 } },
      ],
    },
  } as unknown as WorldView;
  const cues = (...events: object[]) => resolveCues(events as SimEvent[], view).map((c) => c.sound);

  it('follows surface, stance and who it happened to', () => {
    expect(surfaceAt(view, { x: 1, z: 1 })).toBe('wood');
    expect(surfaceAt(view, { x: 5, z: 5 })).toBe('stone');
    expect(cues({ type: 'footstep', actorId: 1, pos: { x: 5, z: 5 }, sneaking: false })).toEqual(['step-stone']);
    expect(cues({ type: 'footstep', actorId: 1, pos: { x: 5, z: 5 }, sneaking: true })).toEqual(['step-soft']);
    expect(cues({ type: 'hit', targetId: 1, sourceId: 2, pos: { x: 1, z: 1 } })).toEqual(['player-hurt']);
    expect(cues({ type: 'hit', targetId: 2, sourceId: 1, pos: { x: 4, z: 1 } })).toEqual(['hit', 'hurt']);
    expect(cues({ type: 'awareness:changed', actorId: 2, from: 'startled', to: 'alerted' })).toEqual([]);
    expect(cues({ type: 'awareness:changed', actorId: 2, from: 'searching', to: 'startled' })).toEqual(['alert']);
    expect(cues({ type: 'attack:started', actorId: 2, attackId: 'dagger-2' })).toEqual(['swing']);
    expect(cues({ type: 'attack:started', actorId: 2, attackId: 'takedown' })).toEqual([]);
  });

  it('covers every attack with a sound of its own or of its projectile', () => {
    const silent = content.attacks
      .all()
      .map((a) => a.id)
      .filter((id) => !attackSound(id));
    expect(silent.sort()).toEqual(['kandilci-lantern', 'takedown']);
  });

  it('never sounds one deed twice', () => {
    const pos = { x: 1, z: 1 };
    expect(cues({ type: 'echo:claimed', pos }, { type: 'ability:absorbed', kind: 'echo', pos })).toEqual(['echo']);
    expect(
      cues({ type: 'actor:extinguished', actorId: 2, pos }, { type: 'ability:absorbed', kind: 'actor', pos }),
    ).toEqual(['extinguish']);
    expect(cues({ type: 'arrow:fired', defId: 'kandilci-lantern', ownerId: 2, pos })).toEqual(['boss-throw']);
    expect(cues({ type: 'arrow:landed', defId: 'kandilci-lantern', pos })).toEqual(['boss-fire']);
    expect(cues({ type: 'boss:mechanic', actorId: 2, mechanicId: 'lose-sight-flail', stage: 'end' })).toEqual([]);
    expect(cues({ type: 'hit', targetId: 1, sourceId: 2, pos, heavy: true })).toEqual(['player-hurt', 'hit-heavy']);
    expect(cues({ type: 'noise', pos }, { type: 'xp:gained', amount: 1 })).toEqual([]);
  });

  it('places a sound relative to the listener', () => {
    const listener = { x: 0, z: 0 };
    expect(spatialise(listener, listener, 45)).toEqual({ gain: 1, pan: 0 });
    // Screen right is (+x, -z) at 45 degrees.
    expect(spatialise({ x: 4, z: -4 }, listener, 45).pan).toBeGreaterThan(0.5);
    expect(spatialise({ x: -4, z: 4 }, listener, 45).pan).toBeLessThan(-0.5);
    expect(spatialise({ x: 40, z: 0 }, listener, 45).gain).toBe(0);
  });
});

describe('staged moments', () => {
  it('goes silent for 160-280 ms before each peak', () => {
    for (const peak of Object.values(PEAKS)) {
      expect(peak.hushMs).toBeGreaterThanOrEqual(160);
      expect(peak.hushMs).toBeLessThanOrEqual(280);
      expect(SOUNDS[peak.sound]).toBeDefined();
    }
  });

  it('only ducks, briefly and lightly, for an ordinary lamp', () => {
    expect(SOUNDS.absorb.duckMs).toBeLessThan(500);
    for (const cue of DEATH_CUES) expect(SOUNDS[cue.sound]).toBeDefined();
  });

  it('knows the last breath and the boss on the brink', () => {
    expect(lastBreath({ alive: true, hp: 19 })).toBe(true);
    expect(lastBreath({ alive: true, hp: 20 })).toBe(false);
    expect(lastBreath({ alive: false, hp: 0 })).toBe(false);
    const boss = (hp: number, alive = true) => [{ isBoss: true, alive, hp, maxHp: 100 }] as unknown as WorldView['actors'];
    expect(bossBrink(boss(9))).toBe(true);
    expect(bossBrink(boss(10))).toBe(false);
    expect(bossBrink(boss(0, false))).toBe(false);
  });
});

describe('audio assets', () => {
  const dir = resolve(__dirname, '../assets/audio');

  it('has an ogg and an m4a for every entry of the bank', () => {
    const names = [...Object.values(SOUNDS).flatMap((s) => [...s.files]), ...Object.keys(LOOPS)];
    for (const name of names) {
      for (const ext of ['ogg', 'm4a']) expect(existsSync(`${dir}/${name}.${ext}`), `${name}.${ext}`).toBe(true);
    }
  });

  it('stays under 9 MB and is credited', () => {
    const bytes = readdirSync(dir).reduce((sum, file) => sum + statSync(`${dir}/${file}`).size, 0);
    expect(bytes).toBeLessThan(9 * 1024 * 1024);
    expect(existsSync(`${dir}/CREDITS.md`)).toBe(true);
  });
});
