/** Shapes of the data under `src/content/`. Durations in ms, distances in metres, angles in degrees. */
import type { Lookup } from '../../core/registry';
import type { Balance } from './balance';
import type { NoiseKind } from './events';
import type { LevelDef } from './level';
import type { PlayerStats } from './profile';
import type { LightPoolSource } from './view';

export type AttackShape =
  | { kind: 'arc'; range: number; angleDeg: number }
  | { kind: 'circle'; radius: number; offset?: number }
  | { kind: 'line'; length: number; width: number }
  | { kind: 'projectile'; projectile: string };

export interface AttackDef {
  id: string;
  windupMs: number;
  activeMs: number;
  recoverMs: number;
  damage: number;
  hitstopMs: number;
  shape: AttackShape;
  /** Metres travelled forward during the attack. */
  lunge?: number;
  cooldownMs: number;
  minRange?: number;
  maxRange: number;
  parryable?: boolean;
  /** The player's correct answer; used by bots and hints. */
  answer?: string;
  /** A shadow step may cut this attack's recovery. */
  dashCancel?: boolean;
  /** Attack that starts as soon as this one ends. */
  followUp?: string;
  /** A boss mechanic resolves the hit (and the facing); combat only runs the timeline. */
  handledBy?: string;
  /** Aimed attacks track their target until this long before the windup ends. */
  aimLockMs?: number;
}

export interface VisionDef {
  /** Focus cone: can raise a full alarm. */
  focusDeg: number;
  focusRange: number;
  /** Peripheral cone: only raises suspicion. */
  peripheralDeg: number;
  peripheralRange: number;
}

export interface BehaviourRef {
  /** Id of a behaviour in `sim/ai/behaviours/`. */
  id: string;
  cfg?: unknown;
}

export interface MechanicRef {
  /** Id of a mechanic in `sim/bosses/mechanics/`. */
  id: string;
  cfg?: unknown;
}

export interface EnemyDef {
  id: string;
  hp: number;
  radius: number;
  /** m/s */
  speeds: { patrol: number; investigate: number; chase: number };
  vision: VisionDef;
  attacks: string[];
  /** In priority order. */
  behaviours: BehaviourRef[];
  animset: string;
  /** Render asset key. */
  model: string;
  blocksFrontWhenLit?: boolean;
  /** Keeps time with an iron-shod staff while calm, and listens for the others'. */
  staff?: boolean;
  /** Blades and bolts from inside this front arc only do this fraction, in any light. */
  armour?: { frontMultiplier: number; arcDeg: number };
  /** A takedown needs darkness and its back, both. */
  takedownNeedsDarkBack?: boolean;
  /** How fast it turns while alerted, degrees per second; default from balance. */
  turnAlertDeg?: number;
  /** Its step is loud enough for the player to hear from this far, m. */
  stepHeardM?: number;
  /** Carries its own light. Swallowed, it flinches and goes to light up again at a burning lamp. */
  /** Hand bell: rung `ringMs` after he starts searching; everyone within `radius` answers. */
  handbell?: { ringMs: number; radius: number };
  /** Solid only in light; `reformMs` of light puts it back together. */
  shadow?: { reformMs: number };
  handlamp?: { radius: number; flinchMs: number; relightMs: number };
  /** Ordinary hits neither flinch nor interrupt it (explicit staggers still do). */
  unflinching?: boolean;
  noTakedown?: boolean;
  /** Damage taken from player projectiles is multiplied by this. */
  projectileDamageMultiplier?: number;
  /** XP paid once for neutralising or slipping past this enemy. */
  xp: number;
}

export interface BossPhaseDef {
  /** Phase starts when hp/maxHp drops to this fraction (the first phase uses 1). */
  atHpFraction: number;
  attacks: string[];
  mechanics: MechanicRef[];
}

export interface BossDef extends EnemyDef {
  /** Player-facing name (from content/strings). */
  name: string;
  phases: BossPhaseDef[];
  /** Damage taken is multiplied by this while the boss stands in lit light. */
  litDamageMultiplier: number;
  /** Pause after an attack before the next one is chosen, ms. */
  attackGapMs?: number;
  /** A blind boss: it finds the player by what reaches these, not by sight. Metres by kind of sound;
   *  a creeping player only within `sneakM`. */
  ears?: { sneakM: number; reach: Partial<Record<NoiseKind, number>> };
  /** `litDamageMultiplier` is its armour and holds in every light band. */
  armorAlways?: boolean;
  /** The player's blows cannot take its last point of health: a mechanic ends it. */
  undying?: boolean;
}

export interface LampDef {
  id: string;
  radius: number;
  /** 0..1 at the centre. */
  intensity: number;
  wicks: number;
  relightMs: number;
  /** Embers gained by absorbing this lamp; default: PlayerStats.emberPerLamp. */
  embers?: number;
  model: string;
}

export interface ProjectileDef {
  id: string;
  /** m/s */
  speed: number;
  radius: number;
  maxRange: number;
  /** How long it stays where it landed. */
  stickMs: number;
  model: string;
  /** Light left behind; player arrows override radius/duration from PlayerStats. */
  light?: { radius: number; intensity: number; ttlMs: number; source?: LightPoolSource };
  /** Lands on its target point and damages everything this close, m. */
  splashRadius?: number;
}

export interface AnimClipDef {
  /** Clip name inside the GLB. */
  clip: string;
  /** 0..1 position in the clip of the contact frame (aligned to the start of `active`). */
  contact: number;
  fadeMs: number;
  layer: 'full' | 'upper';
  loop: boolean;
  /** For locomotion clips: ground speed (m/s) the clip naturally covers. */
  strideSpeed?: number;
}

export interface AnimSetDef {
  id: string;
  /** Keyed by action id (see ActionView.id) plus "idle", "walk", "run", "sneak", "hurt", "death". */
  actions: Record<string, AnimClipDef>;
}

export interface UpgradeDef {
  id: string;
  name: string;
  text: string;
  maxStacks: number;
  requires?: string[];
  /** Offered only once this level has been reached. */
  fromLevelId?: string;
  apply(stats: PlayerStats): void;
}

export interface ContentIndex {
  balance: Balance;
  /** Level a new game starts in. */
  startLevelId: string;
  enemies: Lookup<EnemyDef>;
  bosses: Lookup<BossDef>;
  attacks: Lookup<AttackDef>;
  upgrades: Lookup<UpgradeDef>;
  lamps: Lookup<LampDef>;
  levels: Lookup<LevelDef>;
  projectiles: Lookup<ProjectileDef>;
  animsets: Lookup<AnimSetDef>;
  /** Resolves a spawn's `def` against enemies, then bosses. */
  actorDef(id: string): EnemyDef | BossDef;
}
