/**
 * Sim event → sound, as data. `resolveCues` is pure, so the table is testable without WebAudio.
 * A rule names where the sound comes from; a sound without a place plays in the middle of the head.
 */
import type { SimEvent, SimEventOf } from '../sim/contracts/events';
import { PLAYER_ID, type EntityId, type Vec2 } from '../sim/contracts/types';
import type { Awareness, WorldView } from '../sim/contracts/view';
import type { SoundId } from './sounds';
import type { Reach } from './spatial';

export interface Cue {
  sound: SoundId;
  at: Readonly<Vec2> | null;
  reach?: Readonly<Reach>;
}

/** The staff is heard through walls as far as a guard hears a step (14 m) and a little beyond. */
const STAFF_REACH: Reach = { farM: 22, fall: 1 };
/** Hammer and bells carry across a room. */
const ROOM_REACH: Reach = { farM: 40, fall: 1 };
const BELLS = ['bell-low', 'bell-mid', 'bell-high'] as const;

type Kind = SimEvent['type'];
type Rule<K extends Kind> = (event: SimEventOf<K>, view: WorldView) => Cue | Cue[] | null;

const here = (sound: SoundId): Cue => ({ sound, at: null });
const there = (sound: SoundId, at: Readonly<Vec2> | null | undefined): Cue => ({ sound, at: at ?? null });
const posOf = (view: WorldView, id: EntityId): Readonly<Vec2> | null =>
  id === PLAYER_ID ? view.player.pos : (view.actors.find((a) => a.id === id)?.pos ?? null);
const isBoss = (view: WorldView, id: EntityId) => view.actors.some((a) => a.id === id && a.isBoss);
const defOf = (view: WorldView, id: EntityId) => view.actors.find((a) => a.id === id)?.defId;
const wide = (sound: SoundId, at: Readonly<Vec2>): Cue => ({ sound, at, reach: ROOM_REACH });
/** Each hanging bell of a room keeps its own pitch. */
const bellSound = (view: WorldView, bellId: string): SoundId =>
  BELLS[Math.max(0, (view.level.bells ?? []).findIndex((b) => b.id === bellId)) % BELLS.length]!;

/** By attack id; boss ids are matched by the words in them. Projectiles sound on `arrow:fired`. */
export function attackSound(attackId: string): SoundId | null {
  if (/^dagger/.test(attackId)) return 'swing';
  if (attackId === 'crossbow-shot') return 'bow-draw'; // the aim is the warning
  if (/sweep|whip|blind/.test(attackId)) return 'boss-sweep';
  if (/slam|thrust/.test(attackId)) return 'boss-slam';
  if (/oil|ember|scan|fire/.test(attackId)) return 'boss-fire';
  if (/strike|chop/.test(attackId)) return 'swing-heavy';
  if (/swallow/.test(attackId)) return 'boss-sweep'; // the cloth coming across
  if (/puppets/.test(attackId)) return 'puppet';
  // Takedown, thrown lantern, charge, wave, toll and swap: their own events carry the sound.
  // Listening makes none: the hush is the warning.
  return null;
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
  'staff:strike': (e) => ({ sound: 'staff', at: e.pos, reach: STAFF_REACH }),
  footstep: (e, view) => {
    if (e.actorId !== PLAYER_ID) {
      const def = defOf(view, e.actorId);
      if (def === 'zirhli') return there('armour-step', e.pos);
      return def === 'cirak' ? [there('guard-step', e.pos), there('handbell-step', e.pos)] : there('guard-step', e.pos);
    }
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
    // Every other change of mind is voiced by the bark director.
    return ALERT.has(e.to) && !ALERT.has(e.from) ? there('alert', posOf(view, e.actorId)) : null;
  },
  // The apprentice does not shout: his bell is the alarm.
  'alarm:shout': (e, view) => (defOf(view, e.actorId) === 'cirak' ? null : there('shout', e.pos)),
  'handbell:rung': (e) => ({ sound: 'handbell', at: e.pos, reach: STAFF_REACH }),
  'lamp:absorbed': (e) => there(e.byId === PLAYER_ID ? 'absorb' : 'snuff', e.pos),
  'lamp:relit': (e) => there('relight', e.pos),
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
  'room:exit': () => here('door'),
  'boss:phase': () => here('boss-phase'),
  'shortcut:opened': (e) => there('shutter', e.pos),
  'staff:missed': (e, view) => there('voice-ask', posOf(view, e.actorId)),
  // Someone comes in by a door.
  'guard:summoned': (e) => ({ sound: 'door', at: e.pos, reach: STAFF_REACH }),
  'lamp:cut': (e) => there('lamp-cut', e.pos),
  'screen:torn': (e) => there('screen-torn', e.pos),
  'armour:deflect': (e) => there('deflect', e.pos),
  // A swallowed hand lamp already sounds through `ability:absorbed`.
  'handlamp:lit': (e) => there('relight', e.pos),
  'curfew:bell': (e) => here(e.final ? 'curfew-final' : 'curfew'),
  // What came out of a conduit knocks in its mouth.
  sound: (e) => (e.via ? there('pipe', e.pos) : null),
  'hammer:raise': (e) => wide('hammer-raise', e.pos),
  'hammer:strike': (e) => wide('hammer', e.pos),
  'hammer:broken': (e) => wide('hammer-broken', e.pos),
  'bell:rung': (e, view) => wide(bellSound(view, e.bellId), e.pos),
  'bell:dull': (e) => there('bell-dull', e.pos),
  'bell:cracked': (e) => there('bell-crack', e.pos),
  'bell:mended': (e) => there('bell-mend', e.pos),
  'bell:toll': () => here('toll'),
  'wave:started': (e) => there('wave', e.pos),
  'charge:aimed': (e) => wide('armour-ready', e.from),
  'zemheri:chill': (e) => (e.on ? here('zemheri-chill') : null),
  'zemheri:entered': (e) => wide('zemheri-near', e.pos),
  'zemheri:banished': (e) => there('zemheri-gone', e.pos),
  'shade:dissolved': (e) => there('shade-out', e.pos),
  'shade:reformed': (e) => there('shade-in', e.pos),
  'shadow:attack': (e) => {
    const sound = attackSound(e.attackId);
    return sound ? there(sound, e.pos) : null;
  },
  'shadow:struck': (e) => there('tangle', e.pos),
  'curtain:ripple': (e) => wide('billow', e.pos),
  'hayali:swapped': (e) => there('dash', e.to),
  // Only the lamps are heard: the kneeling is breath and cloth (index.ts), the swallow a silence.
  'boss:finale': (e) => (e.stage === 'lamp-out' ? here('lamp-out') : null),
  // Silent on purpose: `noise` is what guards hear (the deed itself already sounded), `xp:gained`
  // always arrives with its deed, a blow from the dark or a bell's answer arrives as `hit`; level ups,
  // secrets and death are staged moments (moments.ts).
};

export function resolveCues(events: readonly SimEvent[], view: WorldView): Cue[] {
  return events.flatMap((event) => {
    const rule = RULES[event.type] as Rule<typeof event.type> | undefined;
    return rule?.(event, view) ?? [];
  });
}
