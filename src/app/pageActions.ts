/** What the buttons of the side pages do: the looks, the hideout's ledger, "Aynı Gece". */
import type { AudioEngine } from '../audio';
import type { CosmeticSlot } from '../content/cosmetics';
import type { ShiftId } from '../content/modifiers';
import type { Ui } from '../ui';
import type { createMenus } from './menus';
import type { createScreenMachine } from './screenMachine';
import type { Session } from './session';

export interface PageDeps {
  audio: AudioEngine;
  ui: Ui;
  session: Session;
  menus: ReturnType<typeof createMenus>;
  screens: ReturnType<typeof createScreenMachine>;
  persist(): void;
  begin(levelId: string): void;
  dress(): void;
  copy?(text: string): void;
}

export function createPageActions({ audio, ui, session, menus, screens, persist, begin, dress, copy }: PageDeps) {
  /** Changes made on the ledger redraw it. */
  const onLedger = (change: () => boolean | void) => {
    if (screens.current !== 'hideout') return false;
    if (change() === false) return false;
    ui.show(menus.ledger());
    return true;
  };

  return {
    openPages(): void {
      menus.open(null);
      screens.go('hideout');
    },
    openHideout(): void {
      persist();
      menus.open(session.sim.view.player.pos);
      screens.go('hideout');
    },
    wear(slot: CosmeticSlot, id: string | null): void {
      if (onLedger(() => menus.wear(slot, id))) dress();
    },
    openChest(): void {
      if (onLedger(() => menus.openChest())) audio.play('secret');
    },
    shift: (id: ShiftId, on: boolean) => void onLedger(() => menus.shift(id, on)),
    daily(): void {
      if (screens.current === 'title') screens.go('daily');
    },
    startDaily(): void {
      if (screens.current !== 'daily') return;
      const pick = menus.startDaily();
      if (!pick) return;
      session.daily = pick;
      begin(pick.levelId);
    },
    copyDaily(): void {
      const line = menus.dailyLine();
      if (line) copy?.(line);
    },
  };
}
