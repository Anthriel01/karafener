/** Id-keyed lookup of definitions. New content registers itself; nothing switches on ids. */
export interface Lookup<T extends { id: string }> {
  get(id: string): T;
  has(id: string): boolean;
  /** All items sorted by id, so iteration order is deterministic. */
  all(): readonly T[];
}

export class Registry<T extends { id: string }> implements Lookup<T> {
  private readonly items = new Map<string, T>();

  /** @param kind human-readable name used in error messages, e.g. "enemy". */
  constructor(readonly kind: string) {}

  register(item: T): void {
    if (this.items.has(item.id)) throw new Error(`Duplicate ${this.kind} id "${item.id}"`);
    this.items.set(item.id, item);
  }

  get(id: string): T {
    const item = this.items.get(id);
    if (item === undefined) {
      const known = this.all().map((i) => i.id).join(', ') || '(none)';
      throw new Error(`Unknown ${this.kind} id "${id}". Known ids: ${known}`);
    }
    return item;
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  all(): readonly T[] {
    return [...this.items.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
}

/**
 * Builds a registry from `import.meta.glob(..., { eager: true })` output. Every matched file must
 * `export default` one definition.
 */
export function registryFromModules<T extends { id: string }>(
  kind: string,
  modules: Record<string, unknown>,
): Registry<T> {
  const registry = new Registry<T>(kind);
  for (const path of Object.keys(modules).sort()) {
    const def = (modules[path] as { default?: T }).default;
    if (!def || typeof def.id !== 'string') throw new Error(`${path}: missing default export with an "id"`);
    registry.register(def);
  }
  return registry;
}
