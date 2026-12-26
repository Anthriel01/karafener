import { describe, expect, it } from 'vitest';
import { createBarkDirector } from '../src/app/barks';
import { BARK_RULES } from '../src/content/barks';
import type { SimEvent } from '../src/sim/contracts/events';
import type { WorldView } from '../src/sim/contracts/view';

const actor = (id: number, awareness = 'unaware') => ({
  id,
  awareness,
  alive: true,
  isBoss: false,
  pos: { x: id, z: 0 },
});

const view = { actors: [actor(2), actor(3), actor(4)], detection: null } as unknown as WorldView;
const events = (...list: object[]) => list as SimEvent[];
const lamp = (actorId: number, lampId = 'l1') => ({ type: 'lamp:noticed', actorId, lampId });
/** A shout from someone who is not alarmed: a found body, urgent enough to skip the gaps. */
const body = (actorId: number) => ({ type: 'alarm:shout', actorId });

describe('barks', () => {
  it('lets the voice come first and the words follow, then go', () => {
    const director = createBarkDirector(() => 0);
    director.observe(events(lamp(2)), view);
    const first = director.update(16, view);
    expect(first.voices).toEqual([{ voice: 'ask', actorId: 2 }]);
    expect(first.lines).toEqual([]);
    expect(director.update(BARK_RULES.voiceLeadMs, view).lines).toMatchObject([{ actorId: 2, context: 'lampOut' }]);
    expect(director.update(BARK_RULES.showMs, view).lines).toEqual([]);
  });

  it('speaks rarely: a second remark soon after is only a sound', () => {
    const director = createBarkDirector(() => 0);
    director.observe(events(lamp(2)), view);
    director.update(BARK_RULES.voiceLeadMs, view);
    director.observe(events(lamp(3)), view);
    const next = director.update(BARK_RULES.voiceLeadMs, view);
    expect(next.voices).toEqual([{ voice: 'ask', actorId: 3 }]);
    expect(next.lines.map((l) => l.actorId)).toEqual([2]);
  });

  it('never repeats a line twice in a row', () => {
    const director = createBarkDirector(() => 0);
    const keys: string[] = [];
    for (let i = 0; i < 5; i++) {
      director.observe(events(body(2)), view);
      keys.push(director.update(BARK_RULES.voiceLeadMs, view).lines[0]!.key);
      director.update(BARK_RULES.showMs, view);
    }
    expect(keys.every((key, i) => i === 0 || key !== keys[i - 1])).toBe(true);
  });

  it('shows at most two at a time and one per actor', () => {
    const director = createBarkDirector(() => 0);
    director.observe(events(body(2), body(3), body(4)), view);
    const { lines } = director.update(BARK_RULES.voiceLeadMs, view);
    expect(lines).toHaveLength(BARK_RULES.maxOnScreen);
    expect(new Set(lines.map((l) => l.actorId)).size).toBe(lines.length);
  });

  it('answers most changes of mind with a sound alone', () => {
    const director = createBarkDirector(() => 0);
    director.observe(events({ type: 'awareness:changed', actorId: 2, from: 'unaware', to: 'suspicious' }), view);
    const heard = director.update(BARK_RULES.voiceLeadMs, view);
    expect(heard.voices).toHaveLength(1);
    expect(heard.lines).toEqual([]);
    // The alarm cry belongs to the sound mapping: the director stays out of it.
    director.observe(events({ type: 'awareness:changed', actorId: 3, from: 'searching', to: 'startled' }), view);
    expect(director.update(BARK_RULES.voiceLeadMs, view)).toEqual({ voices: [], lines: [] });
  });

  it('forgets the run on reset', () => {
    const director = createBarkDirector(() => 0);
    director.observe(events(lamp(2)), view);
    director.reset();
    expect(director.update(BARK_RULES.voiceLeadMs, view)).toEqual({ voices: [], lines: [] });
  });
});
