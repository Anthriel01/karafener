/**
 * Owner: engineer A. The light grid: one cached layer per lamp (recombined only when a lamp changes)
 * plus moving pools refreshed at `movingLightHz`. `soot` or negative pools subtract light.
 */
import type { Balance } from '../contracts/balance';
import type { LevelDef } from '../contracts/level';
import type { LightService } from '../contracts/services';
import type { System } from '../contracts/system';
import { TICK_RATE, type LightBand } from '../contracts/types';
import type { LightPoolState } from '../contracts/state';
import type { SimWorld } from '../contracts/world';
import { computeLayer, type Layer } from './lamps';
import { LightField } from './LightField';

export function createLightService(level: LevelDef, balance: Balance): LightService {
  const field = new LightField(level.size, balance.light);
  const core = balance.light.falloffCore;
  const poolPeriod = Math.max(1, Math.round(TICK_RATE / balance.light.movingLightHz));
  const lampLayers = new Map<string, Layer>();
  const poolLayers = new Map<number, { key: string; layer: Layer }>();
  /** Sum of all lit lamps, unclamped. */
  const lampSum = new Float32Array(field.intensity.length);
  const scratch = new Float32Array(field.intensity.length);
  const soot = new Float32Array(field.intensity.length);
  let litKey = '';
  let poolIds = '';
  let litIds = new Set<string>();

  const lampLayer = (world: SimWorld, id: string): Layer | undefined => {
    let layer = lampLayers.get(id);
    if (layer) return layer;
    const lamp = world.lamp(id);
    if (!lamp) return undefined;
    layer = computeLayer(level, field, lamp.pos, lamp.radius, lamp.def.intensity, core);
    lampLayers.set(id, layer);
    return layer;
  };

  const add = (into: Float32Array, layer: Layer) => {
    for (let i = 0; i < layer.cells.length; i++) {
      const cell = layer.cells[i] as number;
      into[cell] = (into[cell] as number) + (layer.values[i] as number);
    }
  };

  const poolLayer = (pool: LightPoolState): Layer => {
    const key = `${pool.pos.x},${pool.pos.z},${pool.radius},${pool.intensity}`;
    let entry = poolLayers.get(pool.id);
    if (entry?.key !== key) {
      entry = { key, layer: computeLayer(level, field, pool.pos, pool.radius, Math.abs(pool.intensity), core) };
      poolLayers.set(pool.id, entry);
    }
    return entry.layer;
  };

  const compose = (world: SimWorld) => {
    scratch.set(lampSum);
    soot.fill(0);
    for (const pool of world.lightPools) {
      add(pool.source === 'soot' || pool.intensity < 0 ? soot : scratch, poolLayer(pool));
    }
    let changed = false;
    const out = field.intensity;
    for (let i = 0; i < out.length; i++) {
      const value = Math.fround(Math.max(0, Math.min(1, scratch[i] as number) - (soot[i] as number)));
      if (value !== out[i]) {
        out[i] = value;
        changed = true;
      }
    }
    if (changed) field.touch();
  };

  return {
    field,
    reset() {
      lampLayers.clear();
      poolLayers.clear();
      // Neither matches any real set, so the next refresh recomposes everything.
      litKey = poolIds = '?';
    },
    refresh(world) {
      let lit = '';
      for (const lamp of world.lamps) if (lamp.lit) lit += `${lamp.id};`;
      let ids = '';
      for (const pool of world.lightPools) ids += `${pool.id};`;
      const lampsChanged = lit !== litKey;
      // A pool appearing or vanishing shows at once; movement is picked up at the pool rate.
      const poolsChanged = ids !== poolIds;
      // The cadence is the tick's own phase: a counter kept here would be state the hash never sees.
      const poolsDue = ids !== '' && world.tick % poolPeriod === 0;
      if (!lampsChanged && !poolsChanged && !poolsDue) return;

      if (lampsChanged) {
        litKey = lit;
        litIds = new Set(world.lamps.filter((l) => l.lit).map((l) => l.id));
        lampSum.fill(0);
        for (const lamp of world.lamps) {
          const layer = lampLayer(world, lamp.id);
          if (lamp.lit && layer) add(lampSum, layer);
        }
      }
      if (poolsChanged) {
        for (const id of poolLayers.keys()) if (!world.lightPools.some((p) => p.id === id)) poolLayers.delete(id);
        poolIds = ids;
      }
      compose(world);
    },
    footprint(lampId) {
      const layer = lampLayers.get(lampId);
      if (!layer || !litIds.has(lampId)) return [];
      const cells: number[] = [];
      for (let i = 0; i < layer.cells.length; i++) {
        if ((layer.values[i] as number) >= balance.light.twilightThreshold) cells.push(layer.cells[i] as number);
      }
      return cells;
    },
  };
}

export function createLightSystem(): System {
  return {
    id: 'light',
    update(world) {
      world.services.light.refresh(world);
      const player = world.player;
      player.lanternExposed = player.embers >= player.stats.lanternRevealThreshold;
      player.band = Math.max(world.light.bandAt(player.pos), player.bandFloor, player.lanternExposed ? 1 : 0) as LightBand;
      for (const actor of world.actors) actor.band = world.light.bandAt(actor.pos);
    },
  };
}
