/** Dev/test registry only. The campaign importer must never receive these guard stand-ins. */
import { Registry } from '../../core/registry';
import type { ContentIndex, EnemyDef } from '../../sim/contracts/content';
import type { LevelDef } from '../../sim/contracts/level';
import ramp from './tuz-rampa';
import beds from './tuz-setler';
import store from './tuz-ambar';

export const saltRooms: LevelDef[] = [ramp, beds, store];

export function previewContent(base: ContentIndex): ContentIndex {
  const levels = new Registry<LevelDef>('preview level');
  const enemies = new Registry<EnemyDef>('preview enemy');
  for (const level of [...base.levels.all(), ...saltRooms]) levels.register(level);
  for (const enemy of base.enemies.all()) enemies.register(enemy);
  for (const [id, radius] of [['fenerci', 0.4], ['zirhli', 0.55]] as const) {
    if (!enemies.has(id)) enemies.register({ ...enemies.get('bekci'), id, radius });
  }
  return { ...base, levels, enemies, actorDef: id => enemies.has(id) ? enemies.get(id) : base.actorDef(id) };
}
