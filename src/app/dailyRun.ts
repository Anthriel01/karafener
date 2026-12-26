/** The result line of "Aynı Gece": what was played and how it went, with nothing that spoils it. */
import { formatDuration } from '../content/format';
import type { ShiftId } from '../content/modifiers';
import { t } from '../content/strings';
import type { SealId } from '../sim/contracts/seals';
import type { DailyState } from './daily';

export function resultLine(state: DailyState, room: string, shifts: readonly ShiftId[], seals: readonly SealId[]): string {
  return [
    `${t('game.title')} · ${t('menu.daily')} ${state.date}`,
    room,
    shifts.map((id) => t(`shift.${id}`)).join(' + '),
    formatDuration(state.playMs),
    t('daily.deaths', { n: state.deaths }),
    ...(seals.length ? [seals.map((id) => t(`seal.${id}`)).join(', ')] : []),
  ].join(' · ');
}
