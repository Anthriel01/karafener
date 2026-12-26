/** This run's copy of everything that goes back into the profile. */
import { clone, type Vec2 } from '../../core/math';
import { defineStateKey } from '../../core/stateBag';
import type { EchoRecord, PlayerProfile } from '../contracts/profile';
import type { SimWorld } from '../contracts/world';

export interface Record {
  claimed: Set<string>;
  secrets: Set<string>;
  echoes: EchoRecord[];
  checkpoint: PlayerProfile['checkpoint'];
  deaths: number;
  completed: boolean;
  seals: PlayerProfile['seals'];
  bossBest: PlayerProfile['bossBest'];
  /** Checkpoints rested at during this run. */
  visited: Set<string>;
  lastSafeDark: { pos: Vec2; tick: number } | null;
  exited: boolean;
}

const recordKey = defineStateKey('progression', () => ({ record: null as Record | null }));

export function recordOf(world: SimWorld): Record {
  const holder = world.state.get(recordKey);
  holder.record ??= load(world);
  return holder.record;
}

function load(world: SimWorld): Record {
  const { profile, level } = world;
  const resting = profile.checkpoint?.levelId === level.id ? profile.checkpoint.checkpointId : null;
  return {
    claimed: new Set(profile.claimedXp),
    secrets: new Set(profile.secrets),
    echoes: profile.echoes.map((e) => ({ ...e, pos: clone(e.pos) })),
    checkpoint: profile.checkpoint,
    deaths: profile.deaths,
    completed: profile.completed,
    seals: structuredClone(profile.seals),
    bossBest: { ...profile.bossBest },
    visited: new Set(resting === null ? [] : [resting]),
    lastSafeDark: null,
    exited: false,
  };
}
