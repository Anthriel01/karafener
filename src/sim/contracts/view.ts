/** Read-only view of the simulation: the only thing render, ui, audio and bots may read. */
import type { BellView, HammerView } from './sound';
import type { ZemheriView } from './zemheri';
import type { ShadowStageView } from './stage';
import type { LevelDef } from './level';
import type { EntityId, LightBand, Rect, Vec2 } from './types';

export type Awareness = 'unaware' | 'suspicious' | 'searching' | 'startled' | 'alerted' | 'uneasy';
export type ActionPhase = 'windup' | 'active' | 'recover' | 'loop';

export interface ActionView {
  /** AttackDef id ("dagger-1") or a verb: "takedown", "draw", "absorb", "dash", "mend", "relight", "startle". */
  readonly id: string;
  /** `loop` is used by open-ended channels (draw, absorb preview, relight). */
  readonly phase: ActionPhase;
  /** Milliseconds since the action started (not since the phase started). Frozen during hitstop. */
  readonly elapsedMs: number;
  /** Phase lengths in milliseconds; a channel uses `windup` as its expected length. */
  readonly durations: Readonly<{ windup: number; active: number; recover: number }>;
}

export interface BodyView {
  readonly id: EntityId;
  readonly pos: Readonly<Vec2>;
  /** Position one tick ago, for render interpolation. */
  readonly prevPos: Readonly<Vec2>;
  /** World y of the feet in metres (0 on flat ground). */
  readonly height: number;
  /** Radians, 0 = +z, `atan2(dx, dz)`. */
  readonly facing: number;
  /** Metres per second actually travelled during the last tick (after collision). */
  readonly velocity: Readonly<Vec2>;
  /** Collision radius in metres. */
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly alive: boolean;
  readonly action: ActionView | null;
  readonly sneaking: boolean;
  /** Remaining hit freeze in ms; movement and actions pause while > 0. */
  readonly hitstopMs: number;
  /** Light band the body currently counts as for perception. */
  readonly band: LightBand;
}

export interface ActorView extends BodyView {
  readonly defId: string;
  readonly isBoss: boolean;
  readonly awareness: Awareness;
  /** 0..1 fill of the detection meter. */
  readonly suspicion: number;
  /** Where this actor last saw or heard the player. */
  readonly lastKnown: Readonly<Vec2> | null;
  /** Boss phase index; 0 for normal enemies. */
  readonly phase: number;
  /** On fire: it is its own light source. */
  readonly burning?: boolean;
  /** Behind the cloth with no light behind it: not to be drawn. */
  readonly veiled?: boolean;
  /** A shade without light: not there to see, hear or strike. */
  readonly dissolved?: boolean;
  /** Its light can be absorbed right now. */
  readonly absorbable?: boolean;
  /** A dead body that was left in shadow: nobody can find it. */
  readonly bodyHidden?: boolean;
}

export interface PlayerView extends BodyView {
  /** Last aim point received, world metres. */
  readonly aim: Readonly<Vec2>;
  readonly embers: number;
  readonly emberCap: number;
  /** True when the lantern is full enough to give the player away (darkness counts as twilight). */
  readonly lanternExposed: boolean;
  readonly stamina: number;
  readonly staminaMax: number;
  readonly mendCharges: number;
  readonly mendChargesMax: number;
  /** XP gathered towards the next level. */
  readonly xp: number;
  readonly xpToNext: number;
  readonly level: number;
  /** 0..1 arrow draw strength; 0 when not drawing. */
  readonly drawFraction: number;
  /** Remaining invulnerability in ms (shadow step). */
  readonly invulnerableMs: number;
  /** Upgrade ids owned, one entry per stack. */
  readonly upgrades: readonly string[];
  /** Card ids to choose from; non-empty means the game should show the upgrade screen. */
  readonly pendingUpgradeChoices: readonly string[];
}

export interface LampView {
  readonly id: string;
  /** LampDef id. */
  readonly type: string;
  readonly pos: Readonly<Vec2>;
  /** Light radius in metres. */
  readonly radius: number;
  readonly lit: boolean;
  /** Times this lamp can still be relit. */
  readonly wicks: number;
  readonly maxWicks: number;
  /** 0..1 while someone is relighting it. */
  readonly relightProgress: number;
  /** Hangs on a rope that a dagger or an arrow can cut. */
  readonly rope: boolean;
  /** The rope is cut: out for the rest of the try. */
  readonly cut: boolean;
}

export interface ProjectileView {
  readonly id: EntityId;
  /** ProjectileDef id. */
  readonly defId: string;
  readonly ownerId: EntityId;
  readonly pos: Readonly<Vec2>;
  readonly prevPos: Readonly<Vec2>;
  /** World y in metres. */
  readonly height: number;
  readonly facing: number;
  readonly stuck: boolean;
}

/** `soot` pools subtract light (shadow-step stain). */
export type LightPoolSource = 'arrow' | 'handlamp' | 'effect' | 'soot';

/** Temporary or moving light that is not a lamp. */
export interface LightPoolView {
  readonly id: EntityId;
  readonly pos: Readonly<Vec2>;
  readonly radius: number;
  /** 0..1 at the centre. */
  readonly intensity: number;
  readonly ttlMs: number;
  readonly totalMs: number;
  readonly source: LightPoolSource;
}

/** "Death shadow" left near where the player died; absorbing it grants the listed resources. */
export interface EchoView {
  readonly id: string;
  readonly pos: Readonly<Vec2>;
  readonly embers: number;
  readonly mendCharges: number;
}

/** What releasing the absorb key would do right now. */
export interface AbsorbPreview {
  /** What would be absorbed; `lampId` is the lamp id, else `pool:<id>`, the echo id or `actor:<id>`. */
  readonly kind: 'lamp' | 'pool' | 'echo' | 'actor';
  readonly lampId: string;
  readonly lampPos: Readonly<Vec2>;
  readonly inRange: boolean;
  readonly hasLineOfSight: boolean;
  readonly emberGain: number;
  /** LightField cell indices currently lit by this lamp (the area that would darken). */
  readonly cells: readonly number[];
  /** Actors that would be sent to investigate. */
  readonly responders: readonly EntityId[];
  /** Which step of the alarm ladder this snuff would be (1-based). */
  readonly alarmStep: number;
}

/** `shadow`: the player's outline on a curtain gave them away. */
export type DetectionCause = 'light' | 'distance' | 'sound' | 'contact' | 'shadow';

/** The single most suspicious enemy, for the "why did they see me" line. */
export interface DetectionView {
  readonly actorId: EntityId;
  /** 0..1 */
  readonly value: number;
  readonly cause: DetectionCause;
}

/** Light grid shared by perception (truth) and render (picture). */
export interface LightFieldView {
  /** Edge length of one cell in metres. */
  readonly cellSize: number;
  /** Number of cells along x. */
  readonly width: number;
  /** Number of cells along z. */
  readonly height: number;
  /** World position of the min corner of cell 0. */
  readonly origin: Readonly<Vec2>;
  /** Row-major `[z * width + x]`, 0..1. */
  readonly intensity: Float32Array;
  /** Bumped whenever `intensity` changes, so consumers can skip re-uploads. */
  readonly version: number;
  /** Band at a world point; points outside the grid are dark. */
  bandAt(p: Readonly<Vec2>): LightBand;
}

export interface ScreenView {
  readonly id: string;
  /** `perde` cloth (a dagger tears it), `kafes` lattice. */
  readonly kind: 'perde' | 'kafes';
  readonly rect: Readonly<Rect>;
  readonly tearable?: boolean;
  /** Cut open: no longer stops anything. */
  readonly torn: boolean;
}

/** The night bell of a room under the lantern law. */
export interface CurfewView {
  readonly bellAtMs: number;
  readonly msToBell: number;
  /** The final stroke has sounded: every light is suspect. */
  readonly rung: boolean;
  /** Right now the player is taken for a lamplighter beyond arm's reach. */
  readonly passing: boolean;
}

export interface WorldView {
  /** `null` where there is no lantern law. */
  readonly curfew: CurfewView | null;
  readonly screens: readonly ScreenView[];
  readonly tick: number;
  readonly level: LevelDef;
  readonly player: PlayerView;
  /** Enemies and bosses. */
  readonly actors: readonly ActorView[];
  readonly lamps: readonly LampView[];
  readonly projectiles: readonly ProjectileView[];
  readonly lightPools: readonly LightPoolView[];
  readonly echoes: readonly EchoView[];
  readonly light: LightFieldView;
  readonly absorbPreview: AbsorbPreview | null;
  readonly detection: DetectionView | null;
  /** v2: forge hammers and hanging bells (empty in other rooms). */
  readonly hammers?: readonly HammerView[];
  readonly bells?: readonly BellView[];
  /** v2: the price of long darkness. */
  readonly zemheri?: ZemheriView;
  /** Hayalî's stage: the curtain, the lamp behind it and the stolen shadow. */
  readonly shadowStage?: ShadowStageView;
}
