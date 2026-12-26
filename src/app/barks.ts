/**
 * Decides who makes a sound and who says something. No DOM and no audio: it returns voices to play
 * and lines to show, so the choice is testable.
 */
import { BARK_RULES, BARKS, type BarkContext, type BarkDef, type BarkVoice } from '../content/barks';
import { keysUnder, type StringKey } from '../content/strings';
import { distance } from '../core/math';
import type { SimEvent } from '../sim/contracts/events';
import { PLAYER_ID, type EntityId } from '../sim/contracts/types';
import type { ActorView, Awareness, WorldView } from '../sim/contracts/view';

export interface BarkVoiceCue {
  voice: Exclude<BarkVoice, 'none'>;
  actorId: EntityId;
}

export interface BarkLine {
  actorId: EntityId;
  context: BarkContext;
  key: StringKey;
}

interface Live extends BarkLine {
  priority: number;
  ageMs: number;
}

const fighting = (a: Awareness) => a === 'alerted' || a === 'startled';

export function createBarkDirector(random: () => number = Math.random) {
  let live: Live[] = [];
  let voices: BarkVoiceCue[] = [];
  let gapMs = 0;
  let idleMs = 0;
  const sameMs = new Map<BarkContext, number>();
  const voiceMs = new Map<EntityId, { ms: number; priority: number }>();
  const lastKey = new Map<BarkContext, StringKey>();
  const snuffs = new Map<string, number>();
  let missing: { pos: { x: number; z: number }; ms: number }[] = [];

  /** Never the same line twice in a row. */
  function pick(context: BarkContext): StringKey | undefined {
    const all = keysUnder(`bark.${context}`);
    const choices = all.length > 1 ? all.filter((k) => k !== lastKey.get(context)) : all;
    const key = choices[Math.floor(random() * choices.length)];
    if (key) lastKey.set(context, key);
    return key;
  }

  function say(context: BarkContext, actorId: EntityId): void {
    const def: BarkDef = BARKS[context];
    const mine = live.find((l) => l.actorId === actorId);
    if (mine && mine.priority > def.priority) return;

    const spoke = voiceMs.get(actorId);
    if (def.voice !== 'none' && (!spoke || def.priority > spoke.priority)) {
      voices.push({ voice: def.voice, actorId });
      voiceMs.set(actorId, { ms: BARK_RULES.actorVoiceMs, priority: def.priority });
    }
    // Events have moved on: old words do not stay over a new state of mind.
    if (mine && def.priority > mine.priority) live = live.filter((l) => l !== mine);
    if (!def.words) return;
    const urgent = def.priority >= BARK_RULES.urgent;
    if (!urgent && (gapMs > 0 || (sameMs.get(context) ?? 0) > 0)) return;

    let others = live.filter((l) => l.actorId !== actorId);
    if (others.length >= BARK_RULES.maxOnScreen) {
      const lowest = others.reduce((a, b) => (b.priority < a.priority ? b : a));
      if (lowest.priority >= def.priority) return;
      others = others.filter((l) => l !== lowest);
    }
    const key = pick(context);
    if (!key) return;
    live = [...others, { actorId, context, key, priority: def.priority, ageMs: 0 }];
    gapMs = BARK_RULES.gapMs;
    sameMs.set(context, BARK_RULES.sameMs);
  }

  function observe(events: readonly SimEvent[], view: WorldView): void {
    const actor = (id: EntityId): ActorView | undefined => view.actors.find((a) => a.id === id && a.alive);
    const watchman = (id: EntityId) => {
      const a = actor(id);
      return a && !a.isBoss ? a : undefined;
    };
    // A shout from someone who is not alarmed is a found body.
    const finders = new Set(
      events.flatMap((e) => (e.type === 'alarm:shout' && actor(e.actorId)?.awareness !== 'alerted' ? [e.actorId] : [])),
    );
    const bolt = events.some((e) => e.type === 'arrow:landed' && e.defId === 'ember-arrow');
    const step = events.some((e) => e.type === 'footstep' && e.actorId === PLAYER_ID && !e.sneaking);
    const heard = (id: EntityId): BarkContext | null => {
      if (bolt) return 'heardBolt';
      const sound = view.detection?.actorId === id && view.detection.cause === 'sound';
      return step || sound ? 'heardStep' : null;
    };

    for (const e of events) {
      switch (e.type) {
        case 'awareness:changed': {
          if (!watchman(e.actorId)) break;
          if (fighting(e.to)) {
            if (!fighting(e.from)) say('spotted', e.actorId);
          } else if (e.to === 'searching') {
            if (e.from === 'alerted') say('lost', e.actorId);
            else if (!finders.has(e.actorId)) say(heard(e.actorId) ?? 'glimpse', e.actorId);
          } else if (e.to === 'suspicious') say(heard(e.actorId) ?? 'glimpse', e.actorId);
          else if (e.to === 'uneasy' && e.from === 'searching') say('uneasy', e.actorId);
          break;
        }
        case 'lamp:absorbed':
          snuffs.set(e.lampId, (snuffs.get(e.lampId) ?? 0) + 1);
          break;
        case 'lamp:noticed':
          if (watchman(e.actorId)) say((snuffs.get(e.lampId) ?? 0) > 1 ? 'lampAgain' : 'lampOut', e.actorId);
          break;
        case 'lamp:relit':
          if (e.byId !== null && watchman(e.byId)) say('relit', e.byId);
          break;
        case 'attack:started':
          if (e.attackId === 'crossbow-shot') say('aim', e.actorId);
          break;
        case 'suspicion:near-miss':
          if (watchman(e.actorId)) say('nearMiss', e.actorId);
          break;
        case 'boss:phase':
          say(e.phase > 1 ? 'phaseThree' : 'phaseTwo', e.actorId);
          break;
        case 'boss:mechanic':
          if (e.mechanicId === 'lose-sight-flail' && e.stage === 'start') say('bossLost', e.actorId);
          break;
        case 'death':
          if (!view.actors.some((a) => a.id === e.actorId && a.isBoss)) missing.push({ pos: e.pos, ms: 0 });
          break;
      }
    }
    for (const id of finders) if (watchman(id)) say('body', id);
  }

  /** Time passes: old lines go, patrols mutter, a missing colleague is noticed. */
  function idle(dtMs: number, view: WorldView): void {
    idleMs += dtMs;
    if (idleMs >= BARK_RULES.idleMs) {
      idleMs = 0;
      const uneasy = view.actors.find((a) => a.alive && !a.isBoss && a.awareness === 'uneasy');
      if (uneasy) say('uneasy', uneasy.id);
    }
    for (const entry of missing) entry.ms += dtMs;
    missing = missing.filter((entry) => {
      if (entry.ms < BARK_RULES.partnerAfterMs) return true;
      const near = view.actors.find(
        (a) => a.alive && !a.isBoss && a.awareness === 'unaware' && distance(a.pos, entry.pos) <= BARK_RULES.partnerRangeM,
      );
      if (near) say('partner', near.id);
      return false;
    });
  }

  return {
    observe,
    /** Returns the voices to play now and the lines whose words are due. */
    update(dtMs: number, view: WorldView): { voices: BarkVoiceCue[]; lines: BarkLine[] } {
      gapMs = Math.max(0, gapMs - dtMs);
      for (const [context, ms] of sameMs) sameMs.set(context, Math.max(0, ms - dtMs));
      for (const [id, v] of voiceMs) {
        if (v.ms <= dtMs) voiceMs.delete(id);
        else v.ms -= dtMs;
      }
      idle(dtMs, view);
      for (const line of live) line.ageMs += dtMs;
      const end = BARK_RULES.voiceLeadMs + BARK_RULES.showMs;
      live = live.filter((l) => l.ageMs < end && view.actors.some((a) => a.id === l.actorId && a.alive));
      const due = voices;
      voices = [];
      return {
        voices: due,
        lines: live
          .filter((l) => l.ageMs >= BARK_RULES.voiceLeadMs)
          .map(({ actorId, context, key }) => ({ actorId, context, key })),
      };
    },
    /** A new run: forget everything except the last line of each kind. */
    reset() {
      live = [];
      voices = [];
      missing = [];
      gapMs = idleMs = 0;
      sameMs.clear();
      voiceMs.clear();
      snuffs.clear();
    },
  };
}

export type BarkDirector = ReturnType<typeof createBarkDirector>;
