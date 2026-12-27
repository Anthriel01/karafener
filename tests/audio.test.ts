import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isLoop, soundFiles, soundUrl } from '../src/audio/files';
import { attackSound, resolveCues, surfaceAt } from '../src/audio/mapping';
import { bossBrink, DEATH_CUES, lastBreath, PEAKS } from '../src/audio/moments';
import { BOSS_HOLD_MS, createMusicDirector, fadeSeconds, HOLD_MS, musicTarget } from '../src/audio/music';
import { readPack } from '../src/audio/pack';
import { IN_STEP, LOOPS, SOUNDS } from '../src/audio/sounds';
import { spatialise } from '../src/audio/spatial';
import { loopsNear, themeFor } from '../src/audio/themes';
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

describe('district music', () => {
  it('gives each district its own pair, and the hideout none', () => {
    expect(themeFor('gumruk-avlu').music.alerted).toEqual({ 'music-alerted': 1 });
    expect(themeFor('gumruk-vardiya').music.calm).toEqual({ 'music-calm': 1 });
    expect(themeFor('tuz-ambar').music.alerted).toEqual({ 'music-tuz-tense': 1 });
    expect(themeFor('dokum-oluk').music.calm).toEqual({ 'music-dokum': 1 });
    expect(themeFor('siginak').music).toEqual({});
    expect(themeFor('siginak').air[1]).toBeLessThan(0.3);
    // The palace layers are laid over each other, not swapped.
    expect(themeFor('saray-bahce').music.alerted).toEqual({ 'music-saray': 1, 'music-saray-tense': 1 });
    for (const id of Object.keys(themeFor('saray-bahce').music.alerted!)) expect(IN_STEP[id as 'music-saray']).toBeGreaterThan(0);
  });

  it('lets the later bosses listen before they fight, and leaves Kandilci as he was', () => {
    expect(themeFor('canhane').music.bossCalm).toEqual({ 'music-canci': 1 });
    expect(themeFor('canhane').music.boss).toEqual({ 'music-canci-fight': 1 });
    expect(themeFor('perde-sahnesi').music.boss).toEqual({ 'music-hayali-fight': 1 });
    expect(themeFor('yaghane').music.bossCalm).toEqual(themeFor('yaghane').music.boss);
    const boss = (awareness: 'unaware' | 'alerted', hp: number) => [actor(awareness, { isBoss: true, hp, maxHp: 10 })];
    expect(musicTarget('playing', boss('unaware', 10))).toBe('bossCalm');
    expect(musicTarget('playing', boss('unaware', 9))).toBe('boss');
    const director = createMusicDirector('boss');
    expect(director.update('bossCalm', BOSS_HOLD_MS - 1)).toBe('boss');
    expect(director.update('bossCalm', 1)).toBe('bossCalm');
    expect(director.update('boss', 16)).toBe('boss');
  });

  it('fetches a district only as the hero comes to it', () => {
    // A new game asks for nothing beyond the customs quarter.
    expect(loopsNear('gumruk-sokak', ['gumruk-avlu']).sort()).toEqual(
      ['amb-harbour', 'music-alerted', 'music-calm', 'music-searching'].sort(),
    );
    expect(loopsNear('gumruk-esik', ['yaghane'])).toContain('music-boss');
    expect(loopsNear('siginak', ['tuz-rampa'])).toContain('music-tuz');
    expect(loopsNear('siginak', ['tuz-rampa'])).not.toContain('music-dokum');
    expect(loopsNear('dokum-potahane', ['canhane'])).toContain('music-canci-fight');
    expect(loopsNear('perde-sahnesi', ['end'])).not.toContain('music-alerted');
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
    // Their own events carry the sound; `canci-listen` is silence on purpose.
    expect(silent.sort()).toEqual([
      'canci-charge', 'canci-listen', 'canci-toll', 'canci-wave', 'hayali-swap', 'kandilci-lantern', 'takedown',
    ]);
  });

  it('voices the new things of v0.1–v3', () => {
    const pos = { x: 4, z: 1 };
    const zirhli = { ...view, actors: [{ id: 2, defId: 'zirhli', pos, isBoss: false }] } as unknown as WorldView;
    expect(resolveCues([{ type: 'footstep', actorId: 2, pos, sneaking: false }] as SimEvent[], zirhli).map((c) => c.sound)).toEqual([
      'armour-step',
    ]);
    expect(cues({ type: 'staff:strike', actorId: 2, pos })).toEqual(['staff']);
    expect(cues({ type: 'lamp:cut', pos }, { type: 'screen:torn', pos }, { type: 'armour:deflect', pos })).toEqual([
      'lamp-cut', 'screen-torn', 'deflect',
    ]);
    expect(cues({ type: 'curfew:bell', final: false }, { type: 'curfew:bell', final: true })).toEqual([
      'curfew', 'curfew-final',
    ]);
    expect(cues({ type: 'sound', pos }, { type: 'sound', pos, via: 'p1' })).toEqual(['pipe']);
    expect(resolveCues([{ type: 'shortcut:opened', id: 'k', pos }] as SimEvent[], view)).toEqual([{ sound: 'shutter', at: pos }]);
    expect(cues({ type: 'zemheri:chill', on: true }, { type: 'zemheri:chill', on: false })).toEqual(['zemheri-chill']);
    const bells = { ...view, level: { bells: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] } } as unknown as WorldView;
    const rung = ['a', 'b', 'c'].map((bellId) => ({ type: 'bell:rung', bellId, pos })) as SimEvent[];
    expect(resolveCues(rung, bells).map((c) => c.sound)).toEqual(['bell-low', 'bell-mid', 'bell-high']);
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
  const names = [...new Set([...Object.values(SOUNDS).flatMap((s) => [...s.files]), ...Object.keys(LOOPS)])];
  const codecs = ['ogg', 'm4a'] as const;
  const packOf = (path: string) => {
    const bytes = readFileSync(path);
    return readPack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  };
  const shipped = (codec: 'ogg' | 'm4a') => dirname(resolve(dir, '..', soundUrl('music-calm', codec)));

  it('has every entry of the bank in both codecs: a short one in the pack, a loop in its own file', () => {
    for (const codec of codecs) {
      const pack = packOf(resolve(dir, '..', soundUrl('dash', codec)));
      for (const name of names) {
        if (isLoop(name)) expect(existsSync(resolve(dir, '..', soundUrl(name, codec))), name).toBe(true);
        else expect(pack.get(name)?.byteLength, `${codec} ${name}`).toBeGreaterThan(200);
      }
      // What the pack holds starts like the codec says.
      const head = Buffer.from(pack.get('dash')!.subarray(0, 8)).toString('latin1');
      expect(codec === 'ogg' ? head.startsWith('OggS') : head.endsWith('ftyp')).toBe(true);
      // Nothing is shipped twice or that the bank does not ask for.
      const short = names.filter((n) => !isLoop(n)).sort();
      expect([...pack.keys()].sort()).toEqual(short);
      expect(readdirSync(shipped(codec)).sort()).toEqual(['sfx.kfa', ...names.filter(isLoop).map((n) => `${n}.kfa`)].sort());
    }
  });

  it('keeps each loop under 600 KB and the whole bank under 9 MB, and is credited', () => {
    for (const codec of codecs) {
      for (const loop of Object.keys(LOOPS)) {
        expect(statSync(resolve(dir, '..', soundUrl(loop, codec))).size, `${codec} ${loop}`).toBeLessThan(600 * 1024);
      }
      // A player only ever downloads one of the two formats.
      const bytes = readdirSync(shipped(codec)).reduce((sum, f) => sum + statSync(`${shipped(codec)}/${f}`).size, 0);
      expect(bytes).toBeLessThan(9 * 1024 * 1024);
    }
    expect(existsSync(`${dir}/CREDITS.md`)).toBe(true);
  });

  it('gives a sound out of the pack as bytes of its own, and says so when it is not there', async () => {
    const asked: string[] = [];
    const read = async (url: string) => {
      asked.push(url);
      const bytes = readFileSync(resolve(dir, '..', url));
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    };
    const encoded = soundFiles(read);
    const [first, again] = [await encoded('dash', 'ogg'), await encoded('dash', 'ogg')];
    expect(first).not.toBe(again);
    expect(new Uint8Array(first)).toEqual(new Uint8Array(again));
    await encoded('mend', 'ogg');
    expect(asked).toEqual(['audio/v/sfx.kfa']);
    await expect(encoded('no-such', 'ogg')).rejects.toThrow();
    await encoded('amb-fire', 'm4a');
    expect(asked.at(-1)).toBe('audio/a/amb-fire.kfa');
  });
});
