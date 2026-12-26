/** What the lab can play: fake sim actions with the real phase lengths. */
import { BEAST_SWIPE } from '../anim/armMoves';
import { content } from '../../content';
import type { AttackShape } from '../../sim/contracts/content';
import type { StaffStance } from '../anim/staffHold';

export interface Move {
  /** Ground speed, m/s, and travel direction relative to facing, degrees. */
  speed?: number;
  angle?: number;
  sneaking?: boolean;
  /** Action id with its phase lengths; repeats after a pause. */
  action?: { id: string; windup: number; active: number; recover: number; shape?: AttackShape['kind'] };
  shot?: string;
  draw?: boolean;
  guard?: boolean;
  dead?: boolean;
  /** Staff bearers: what the staff is doing (default: derived from the move). */
  stance?: StaffStance;
}

const timing = (id: string, shape: AttackShape['kind'] = 'arc') => {
  if (!content.attacks.has(id)) return { id, windup: 600, active: 90, recover: 600, shape };
  const a = content.attacks.get(id);
  return { id, windup: a.windupMs, active: a.activeMs, recover: a.recoverMs, shape: a.shape.kind };
};
const verb = (id: string, ms: number) => ({ id, windup: ms, active: 0, recover: 0 });
/** Flinch-like sim actions only have a recovery. */
const react = (id: string, ms: number) => ({ id, windup: 0, active: 0, recover: ms });
const boss = (name: string) => ({ action: timing(`kandilci-${name}`) });
const attack = (id: string) => ({ action: timing(id) });
const cast = (prefix: string, names: readonly string[]): Record<string, Move> =>
  Object.fromEntries(names.map((name) => [name, attack(`${prefix}-${name}`)]));
/** What every walking enemy can show. */
const common = (patrol: number, chase: number): Record<string, Move> => ({
  idle: {},
  walk: { speed: patrol },
  run: { speed: chase },
  stagger: { action: react('stagger', 800) },
  death: { dead: true },
});

const victim: Move = { action: verb('takedown-victim', 130), dead: true };

export const MOVES: Record<string, Record<string, Move>> = {
  hero: {
    idle: {},
    walk: { speed: 1.6 },
    run: { speed: 4.2 },
    runBack: { speed: 4.2, angle: 180 },
    strafe: { speed: 4.2, angle: 90 },
    sneak: { speed: 1.9, sneaking: true },
    crouchIdle: { sneaking: true },
    'dagger-1': { action: timing('dagger-1') },
    'dagger-2': { action: timing('dagger-2') },
    'dagger-3': { action: timing('dagger-3') },
    takedown: { action: timing('takedown') },
    'takedown-zirhli': { action: timing('takedown') },
    'takedown-cirak': { action: timing('takedown') },
    draw: { draw: true },
    drawWalk: { draw: true, speed: 1.9 },
    dash: { action: { id: 'dash', windup: 200, active: 0, recover: 0 }, speed: 12 },
    mend: { action: verb('mend', 1200) },
    absorb: { action: verb('absorb', 900) },
    hurt: { action: react('hurt', 220) },
    death: { dead: true },
  },
  guard: {
    idle: {},
    walk: { speed: 1.4 },
    run: { speed: 3.6 },
    'guard-strike': { action: timing('guard-strike') },
    guardUp: { guard: true },
    suspicious: { stance: 'still' },
    searching: { speed: 2.4, stance: 'ready' },
    block: { action: react('block', 200) },
    stagger: { action: react('stagger', 800) },
    relight: { action: verb('relight', 4000) },
    startle: { action: verb('startle', 400) },
    shout: { shot: 'shout' },
    hurt: { action: react('hurt', 200) },
    'takedown-victim': { action: verb('takedown-victim', 130), dead: true },
    deathB: { dead: true },
    death: { dead: true },
  },
  arbaletci: {
    idle: {},
    walk: { speed: 1.4 },
    run: { speed: 3.6 },
    'crossbow-shot': { action: timing('crossbow-shot') },
    stagger: { action: react('stagger', 800) },
    hurt: { action: react('hurt', 200) },
    'takedown-victim': { action: verb('takedown-victim', 130), dead: true },
    deathB: { dead: true },
    death: { dead: true },
  },
  kandilci: {
    idle: {},
    walk: { speed: 1.6 },
    run: { speed: 3 },
    sweep: boss('sweep'),
    thrust: boss('thrust'),
    'whip-lead': boss('whip-lead'),
    whip: boss('whip'),
    oil: boss('oil'),
    lantern: boss('lantern'),
    ember: boss('ember'),
    scan: boss('scan'),
    blind: boss('blind'),
    stagger: { action: react('stagger', 3000) },
    relight: { action: verb('relight', 1500) },
    ignite: { shot: 'ignite' },
    death: { dead: true },
  },
  fenerci: { ...common(1.3, 3.4), 'weak-strike': attack('weak-strike'), relight: { action: verb('relight', 2000) } },
  zirhli: { ...common(1.1, 3), 'heavy-chop': attack('heavy-chop'), 'takedown-victim': victim },
  cirak: { ...common(1.3, 3.4), 'takedown-victim': victim, ring: { action: verb('ring', 2000) }, 'weak-strike': attack('weak-strike') },
  golge: { ...common(1.2, 3.2), 'guard-strike': attack('guard-strike') },
  karakoncolos: { idle: {}, walk: { speed: 1.2 }, run: { speed: 2.4 }, swipe: { action: { id: 'swipe', ...BEAST_SWIPE } } },
  canci: {
    ...common(1.4, 3),
    ...cast('canci', ['sweep', 'slam', 'wave', 'listen', 'charge', 'strike', 'toll']),
    stagger: { action: react('stagger', 3000) },
  },
  hayali: {
    ...common(1.4, 3.2),
    ...cast('hayali', ['thrust', 'sweep', 'puppets', 'swallow', 'swap']),
    stagger: { action: react('stagger', 3000) },
  },
  'calinmis-golge': { idle: {}, run: { speed: 4.2 }, 'dagger-1': attack('dagger-1'), 'dagger-3': attack('dagger-3') },
};
