/**
 * Every tuning number of the game, grouped by owner. Values live in `content/balance/`.
 * To add a number: extend the group interface here (your file) and set it in the matching content file.
 */
import type { BossBalance } from './boss';
import type { LateBalance } from './late';
import type { ArrowBalance, CombatBalance, DashBalance, LanternBalance, MendBalance } from './combat';
import type { AlarmLadderBalance, LampBalance, LightBalance, PerceptionBalance } from './perception';
import type { PlayerBalance } from './player';
import type { PresentationBalance } from './presentation';
import type { ProgressionBalance } from './progression';

export type * from './boss';
export type * from './late';
export type * from './combat';
export type * from './perception';
export type * from './player';
export type * from './presentation';
export type * from './progression';

export interface Balance {
  player: PlayerBalance;
  light: LightBalance;
  lamp: LampBalance;
  perception: PerceptionBalance;
  alarmLadder: AlarmLadderBalance;
  combat: CombatBalance;
  arrow: ArrowBalance;
  dash: DashBalance;
  mend: MendBalance;
  lantern: LanternBalance;
  progression: ProgressionBalance;
  boss: BossBalance;
  late: LateBalance;
  presentation: PresentationBalance;
}
