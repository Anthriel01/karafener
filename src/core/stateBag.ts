/**
 * Typed per-object scratch storage. A module keeps its private per-world or per-actor state here
 * instead of adding fields to shared types (and instead of module-level variables, which would
 * break determinism across simulations).
 */
export interface StateKey<T> {
  readonly id: string;
  create(): T;
}

export const defineStateKey = <T>(id: string, create: () => T): StateKey<T> => ({ id, create });

export class StateBag {
  private readonly values = new Map<StateKey<unknown>, unknown>();

  /** Everything stored so far in key id order, for digests of the state. */
  entries(): { key: StateKey<unknown>; value: unknown }[] {
    return [...this.values]
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => (a.key.id < b.key.id ? -1 : a.key.id > b.key.id ? 1 : 0));
  }

  /** Returns the value for `key`, creating it on first access. */
  get<T>(key: StateKey<T>): T {
    let value = this.values.get(key);
    if (value === undefined) {
      value = key.create();
      this.values.set(key, value);
    }
    return value as T;
  }
}
