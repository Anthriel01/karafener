/**
 * Sim event → sound, as data. `resolveCues` is pure, so the table is testable without WebAudio.
 * A rule names where the sound comes from; a sound without a place plays in the middle of the head.
 */
import type { SimEvent, SimEventOf } from '../sim/contracts/events';
import { PLAYER_ID, type EntityId, type Vec2 } from '../sim/contracts/types';
import type { Awareness, WorldView } from '../sim/contracts/view';
import type { SoundId } from './sounds';

export interface Cue {
  sound: SoundId;
  at: Readonly<Vec2> | null;
}

type Kind = SimEvent['type'];
type Rule<K extends Kind> = (event: SimEventOf<K>, view: WorldView) => Cue | Cue[] | null;

const here = (sound: SoundId): Cue => ({ sound, at: null });
const there = (sound: SoundId, at: Readonly<Vec2> | null | undefined): Cue => ({ sound, at: at ?? null });
const posOf = (view: WorldView, id: EntityId): Readonly<Vec2> | null =>
  id === PLAYER_ID ? view.player.pos : (view.actors.find((a) => a.id === id)?.pos ?? null);
const isBoss = (view: WorldView, id: EntityId) => view.actors.some((a) => a.id === id && a.isBoss);

/** By attack id; boss ids are matched by the words in them. Projectiles sound on `arrow:fired`. */
export function attackSound(attackId: string): SoundId | null {
  if (/^dagger/.test(attackId)) return 'swing';
  if (attackId === 'crossbow-shot') return 'bow-draw'; // the aim is the warning
  if (/sweep|whip|blind/.test(attackId)) return 'boss-sweep';
  if (/slam|thrust/.test(attackId)) return 'boss-slam';
  if (/oil|ember|scan|fire/.test(attackId)) return 'boss-fire';
  if (/strike/.test(attackId)) return 'swing-heavy';
  return null; // takedown and thrown lantern: their own events carry the sound
}

/** Floor under a point, from the level's floor asset names. */
export function surfaceAt(view: WorldView, p: Readonly<Vec2>): 'stone' | 'wood' {
  let surface: 'stone' | 'wood' = 'stone';
  for (const floor of view.level.floors) {
    const { x, z, w, d } = floor.rect;
    // Later floors lie on top.
    if (p.x >= x && p.x <= x + w && p.z >= z && p.z <= z + d) {
      surface = /wood|plank|deck|pier/i.test(floor.asset) ? 'wood' : 'stone';
    }
  }
  return surface;
}

const ALERT: ReadonlySet<Awareness> = new Set<Awareness>(['startled', 'alerted']);

export const RULES: { [K in Kind]?: Rule<K> } = {
  footstep: (e, view) => {
    if (e.actorId !== PLAYER_ID) return there('guard-step', e.pos);
    if (e.sneaking) return here('step-soft');
    return here(surfaceAt(view, e.pos) === 'wood' ? 'step-wood' : 'step-stone');
  },
  'attack:started': (e, view) => {
    const sound = attackSound(e.attackId);
    return sound ? there(sound, posOf(view, e.actorId)) : null;
  },
  hit: (e, view) => {
    if (e.targetId === PLAYER_ID) return e.heavy ? [here('player-hurt'), here('hit-heavy')] : here('player-hurt');
    const cues = [there(e.heavy ? 'hit-heavy' : 'hit', e.pos)];
    if (!isBoss(view, e.targetId)) cues.push(there('hurt', e.pos));
    return cues;
  },
  blocked: (e) => there('block', e.pos),
  takedown: (e) => there('takedown', e.pos),
  death: (e) => there('die', e.pos),
  'arrow:fired': (e) => {
    if (e.defId === 'kandilci-lantern') return there('boss-throw', e.pos);
    return there(e.ownerId === PLAYER_ID ? 'bow-shoot' : 'crossbow-shoot', e.pos);
  },
  'arrow:landed': (e) => {
    if (e.defId === 'kandilci-lantern') return there('boss-fire', e.pos);
    return there(/bolt/.test(e.defId) ? 'crossbow-hit' : 'arrow-land', e.pos);
  },
  'awareness:changed': (e, view) => {
    if (ALERT.has(e.to) && !ALERT.has(e.from)) return there('alert', posOf(view, e.actorId));
    if (e.to === 'searching' && !ALERT.has(e.from)) return there('murmur', posOf(view, e.actorId));
    return null;
  },
  'alarm:shout': (e) => there('shout', e.pos),
  'lamp:absorbed': (e) => there(e.byId === PLAYER_ID ? 'absorb' : 'snuff', e.pos),
  'lamp:relit': (e) => there('relight', e.pos),
  'lamp:noticed': (e, view) => there('murmur', posOf(view, e.actorId)),
  // Lamps, echoes and burning bodies have events of their own; only a pool is left.
  'ability:absorbed': (e) => (e.kind === 'pool' ? there('snuff', e.pos) : null),
  'echo:claimed': (e) => there('echo', e.pos),
  'actor:extinguished': (e) => there('extinguish', e.pos),
  'hazard:placed': (e) => there('hazard-warn', e.pos),
  'hazard:ignited': (e) => there('boss-fire', e.pos),
  'boss:mechanic': (e, view) => {
    // The other mechanics are heard through what they do: phase, relight, hazard and attack events.
    if (e.stage !== 'start') return null;
    if (e.mechanicId === 'lose-sight-flail') return there('boss-lost', posOf(view, e.actorId));
    if (e.mechanicId === 'self-ignite') return there('boss-fire', posOf(view, e.actorId));
    return null;
  },
  'armor:broken': (e, view) => there('block', posOf(view, e.actorId)),
  dash: (e) => there('dash', e.from),
  'mend:started': () => here('mend'),
  'mend:done': () => here('mend-done'),
  'checkpoint:reached': () => here('checkpoint'),
  'level:up': () => here('level-up'),
  'room:exit': () => here('door'),
  'boss:phase': () => here('boss-phase'),
  'secret:found': () => here('ui-open'),
  'player:died': () => here('death'),
  // Silent on purpose: `noise` is what guards hear (the deed itself already sounded), and
  // `xp:gained` always arrives with the deed that earned it.
};

export function resolveCues(events: readonly SimEvent[], view: WorldView): Cue[] {
  return events.flatMap((event) => {
    const rule = RULES[event.type] as Rule<typeof event.type> | undefined;
    return rule?.(event, view) ?? [];
  });
}
