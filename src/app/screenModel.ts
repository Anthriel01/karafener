/** Which model each screen gets, from what the game holds at that moment. */
import type { ContentIndex } from '../sim/contracts/content';
import type { WorldView } from '../sim/contracts/view';
import { createProfile } from '../sim/progression';
import type { InputDevice, ScreenModel } from '../ui';
import type { createMenus } from './menus';
import { bossName, cardModels, roomName, sealLedger } from './models';
import { HIDEOUT } from './route';
import type { ScreenState } from './screenMachine';
import type { Session } from './session';

export interface ModelContext {
  content: ContentIndex;
  startLevelId: string;
  session: Session;
  menus: ReturnType<typeof createMenus>;
  view: WorldView;
  device: InputDevice;
  zone: { art: string; name: string };
  /** The ending on screen is the true one: a new night can follow. */
  trueEnd: boolean;
  /** The ending's picture still stands alone. */
  picture?: boolean;
}

export function screenModel(screen: ScreenState, context: ModelContext): ScreenModel {
  const { content, session, view, menus } = context;
  const run = session.save.run;
  switch (screen) {
    case 'title': {
      const met = run?.beaten.includes('kandilci') || session.save.collection.owned.includes('cloak-yosun');
      return {
        screen,
        canContinue: session.canContinue,
        // Only said when true: most titles have neither.
        ...(run?.profile.completed ? { finished: true } : {}),
        ...(met ? { daily: true } : {}),
      };
    }
    case 'bossCard': {
      const id = view.actors.find((a) => a.isBoss && a.alive)?.defId ?? '';
      return { screen, id, name: bossName(content, id) };
    }
    case 'zone':
      return { screen, ...context.zone };
    case 'daily':
      return menus.dailyModel();
    case 'hideout':
      return menus.ledger();
    case 'paused':
      return {
        screen,
        roomName: roomName(content, session.levelId),
        cards: cardModels(content, view.player.upgrades),
        seals: session.sim.roomSeals(),
        device: context.device,
        hideout: session.levelId === HIDEOUT && !session.daily,
      };
    case 'settings':
      return { screen, settings: session.save.settings };
    case 'upgrade':
      return { screen, cards: cardModels(content, view.player.pendingUpgradeChoices) };
    case 'ending': {
      const stats = run?.stats;
      const { collection } = session.save;
      return {
        screen,
        newNight: context.trueEnd,
        ...(context.picture ? { picture: true } : {}),
        stats: {
          playMs: stats?.playMs ?? 0,
          deaths: stats?.deaths ?? 0,
          lampsSnuffed: stats?.lampsSnuffed ?? 0,
          takedowns: stats?.takedowns ?? 0,
          alarms: stats?.alarms ?? 0,
          level: view.player.level,
        },
        rooms: sealLedger(content, context.startLevelId, run?.profile ?? createProfile(), collection.shiftMarks),
      };
    }
    default:
      return { screen } as ScreenModel;
  }
}
