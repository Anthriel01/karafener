/** Existing viewer and route tests now use the campaign registry directly. */
import type { ContentIndex } from '../../sim/contracts/content';
import type { LevelDef } from '../../sim/contracts/level';
import ramp from '../levels/tuz-rampa';
import beds from '../levels/tuz-setler';
import store from '../levels/tuz-ambar';

export const saltRooms: LevelDef[] = [ramp, beds, store];
export const previewContent = (base: ContentIndex) => base;
