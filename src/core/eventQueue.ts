/** Typed event queue. `M` maps event name → payload; every event also carries `type` and `tick`. */
export type TaggedEvent<M extends object> = {
  [K in keyof M]: { type: K; tick: number } & M[K];
}[keyof M];

export type EventOf<M extends object, K extends keyof M> = { type: K; tick: number } & M[K];

type Handler = (event: never) => void;

export class EventQueue<M extends object> {
  private pending: TaggedEvent<M>[] = [];
  private readonly handlers = new Map<keyof M, Handler[]>();

  /** Queues the event and calls subscribers synchronously, in subscription order. */
  emit<K extends keyof M>(type: K, payload: M[K], tick: number): void {
    const event = { ...(payload as object), type, tick } as EventOf<M, K>;
    this.pending.push(event as unknown as TaggedEvent<M>);
    for (const handler of this.handlers.get(type) ?? []) (handler as (e: EventOf<M, K>) => void)(event);
  }

  /** Subscribes to one event type; returns an unsubscribe function. */
  on<K extends keyof M>(type: K, handler: (event: EventOf<M, K>) => void): () => void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as Handler);
    this.handlers.set(type, list);
    return () => {
      const i = list.indexOf(handler as Handler);
      if (i >= 0) list.splice(i, 1);
    };
  }

  /** Returns and clears everything emitted since the previous drain. */
  drain(): TaggedEvent<M>[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }
}
