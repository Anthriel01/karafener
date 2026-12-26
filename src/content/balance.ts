/** All tuning numbers (DESIGN.md). Each group file has one owner; this file only assembles them. */
import type { Balance } from '../sim/contracts/balance';
import { boss } from './balance/boss';
import { late } from './balance/late';
import { arrow, combat, dash, lantern, mend } from './balance/combat';
import { alarmLadder, lamp, light, perception } from './balance/perception';
import { player } from './balance/player';
import { presentation } from './balance/presentation';
import { progression } from './balance/progression';

export const balance: Balance = {
  player,
  light,
  lamp,
  perception,
  alarmLadder,
  combat,
  arrow,
  dash,
  mend,
  lantern,
  progression,
  boss,
  late,
  presentation,
};
