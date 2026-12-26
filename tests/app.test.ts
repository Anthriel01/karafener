import { describe, expect, it } from 'vitest';
import { loadSave, newSave, parseSave, writeSave } from '../src/app/save';
import { createScreenMachine } from '../src/app/screenMachine';

describe('save', () => {
  it('falls back to a fresh save for anything unreadable', () => {
    for (const bad of [null, '', '{', '[]', '{"version":99}', '{"version":1,"profile":{"level":"x"}}']) {
      expect(parseSave(bad)).toEqual(newSave());
    }
    expect(
      loadSave(() => {
        throw new Error('blocked');
      }),
    ).toEqual(newSave());
  });
  it('round-trips through storage', () => {
    const map = new Map<string, string>();
    const storage = () => ({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    });
    const data = newSave();
    data.profile.xp = 120;
    writeSave(storage, data);
    expect(loadSave(storage).profile.xp).toBe(120);
  });
});

describe('screen machine', () => {
  it('allows only listed transitions', () => {
    const entered: string[] = [];
    const screens = createScreenMachine((next) => entered.push(next));
    expect(screens.go('paused')).toBe(false);
    expect(screens.go('playing')).toBe(true);
    expect(screens.go('dead')).toBe(true);
    expect(screens.go('paused')).toBe(false);
    expect(screens.current).toBe('dead');
    expect(entered).toEqual(['playing', 'dead']);
  });
});
