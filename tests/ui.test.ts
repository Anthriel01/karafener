import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { uiStrings } from '../src/content/strings/ui';
import { crackPaths, formatDuration, threatSummary, wickFills } from '../src/ui/hudModel';
import { deathCause } from '../src/ui/screens/death';

describe('hud model', () => {
  it('summarises the worst awareness and counts who shares it', () => {
    const a = (awareness: 'suspicious' | 'alerted' | 'startled' | 'uneasy', alive = true) => ({ awareness, alive });
    expect(threatSummary([a('uneasy'), a('alerted', false)])).toEqual({ level: 'none', count: 0 });
    expect(threatSummary([a('suspicious'), a('alerted'), a('startled')])).toEqual({ level: 'alerted', count: 2 });
  });

  it('burns the boss wicks one phase at a time', () => {
    const thresholds = [1, 0.66, 0.3];
    expect(wickFills(1, thresholds)).toEqual([1, 1, 1]);
    const [first, second, third] = wickFills(0.48, thresholds);
    expect([first, third]).toEqual([0, 1]);
    expect(second).toBeCloseTo(0.5);
    expect(wickFills(0, thresholds)).toEqual([0, 0, 0]);
  });

  it('cracks the health line only past the current health', () => {
    expect(crackPaths(1, 200, 14)).toEqual({ whole: 'M0 7H200', broken: '' });
    const half = crackPaths(0.5, 200, 14);
    expect(half.whole).toBe('M0 7H100');
    expect(half.broken.startsWith('M100 7')).toBe(true);
    expect(crackPaths(0, 200, 14).whole).toBe('');
  });

  it('formats times', () => {
    expect(formatDuration(65_400)).toBe('1:05');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });
});

describe('texts', () => {
  it('names a cause of death by attack, then killer', () => {
    expect(deathCause({ attackId: 'guard-strike', killerDefId: 'kandilci' })).toBe(
      uiStrings.deathByAttack['guard-strike'],
    );
    expect(deathCause({ attackId: 'new-attack', killerDefId: 'bekci' })).toBe(uiStrings.deathByKiller['bekci']);
    expect(deathCause({ attackId: null, killerDefId: null })).toBe(uiStrings.death.unknown);
  });

  it('has a death line for every enemy attack', () => {
    const attacks = [...content.enemies.all(), ...content.bosses.all()].flatMap((def) => def.attacks);
    expect(attacks.filter((id) => !uiStrings.deathByAttack[id])).toEqual([]);
  });

  it('has words for every level hint', () => {
    const hints = content.levels.all().flatMap((level) => level.hints ?? []);
    expect(hints.filter((h) => !h.text && !uiStrings.hud.hintByKey[h.key])).toEqual([]);
  });

  it('uses no exclamation marks', () => {
    const texts: string[] = [];
    const walk = (value: unknown): void => {
      if (typeof value === 'string') texts.push(value);
      else if (typeof value === 'function') texts.push(String((value as (...n: number[]) => string)(3, 3)));
      else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    walk(uiStrings);
    expect(texts.filter((t) => t.includes('!'))).toEqual([]);
  });
});
