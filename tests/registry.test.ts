import { describe, expect, it } from 'vitest';
import { Registry, registryFromModules } from '../src/core/registry';

describe('Registry', () => {
  it('rejects duplicate ids', () => {
    const registry = new Registry<{ id: string }>('enemy');
    registry.register({ id: 'a' });
    expect(() => registry.register({ id: 'a' })).toThrow('Duplicate enemy id "a"');
  });
  it('explains unknown ids and lists sorted items', () => {
    const registry = new Registry<{ id: string }>('enemy');
    registry.register({ id: 'b' });
    registry.register({ id: 'a' });
    expect(() => registry.get('zz')).toThrow('Unknown enemy id "zz". Known ids: a, b');
    expect(registry.all().map((i) => i.id)).toEqual(['a', 'b']);
  });
  it('builds from modules and requires a default export', () => {
    expect(registryFromModules('x', { './a.ts': { default: { id: 'a' } } }).has('a')).toBe(true);
    expect(() => registryFromModules('x', { './bad.ts': {} })).toThrow('./bad.ts');
  });
});
