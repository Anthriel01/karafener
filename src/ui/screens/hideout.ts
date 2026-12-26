/**
 * The guild ledger the thief keeps (V1-V3 §3): names found, looks, seals and shift conditions.
 * Inside the hideout all four pages are there; from the menus only the looks.
 */
import { COSMETIC_SLOTS, type CosmeticSlot } from '../../content/cosmetics';
import { t } from '../../content/strings';
import { art, button, el } from '../dom';
import { stampRow } from '../stamps';
import type { LedgerTab, LookModel, UiCallbacks } from '../types';
import type { ModelOf, Screen } from './types';

type Model = ModelOf<'hideout'>;

/** The page last read, kept while the ledger is redrawn after a change. */
let openTab: LedgerTab = 'names';

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

function swatch(className: string, label: string, color: number | null, sub = ''): HTMLButtonElement {
  const chip = el('i', 'chip');
  if (color !== null) chip.style.background = hex(color);
  const node = button(`look ${className}`, '', () => {});
  node.append(chip, el('span', 'look-name', label));
  if (sub) node.append(el('span', 'quiet', sub));
  return node;
}

function looksPage(model: Model, callbacks: UiCallbacks): HTMLElement {
  const row = (slot: CosmeticSlot) => {
    const looks = model.looks.filter((l) => l.slot === slot);
    const bare = !looks.some((l) => l.worn);
    const plain = swatch(bare ? 'worn' : '', t('look.default'), null);
    plain.addEventListener('click', () => callbacks.onWear(slot, null));
    const item = (look: LookModel) => {
      const state = look.worn ? 'worn' : look.owned ? '' : 'locked';
      const fresh = model.drawn === look.id ? ' drawn' : '';
      const node = swatch(state + fresh, t(`look.${look.id}` as 'look.default'), look.color, look.owned ? '' : look.deed);
      if (look.owned) node.addEventListener('click', () => callbacks.onWear(slot, look.id));
      else node.setAttribute('aria-disabled', 'true');
      return node;
    };
    return el('div', 'look-row', el('h3', 'subheading', t(`slot.${slot}`)), el('div', 'look-list', plain, ...looks.map(item)));
  };
  const chest =
    model.chests > 0 && model.pool > 0
      ? el(
          'div',
          'chest',
          button('item', t('look.chest', { n: model.chests }), () => callbacks.onOpenChest()),
          el('span', 'quiet', t('look.odds', { n: model.pool })),
        )
      : null;
  return el('div', 'looks', ...(chest ? [chest] : []), ...COSMETIC_SLOTS.map(row));
}

function namesPage(model: Model): HTMLElement {
  return el('ul', 'name-wall', ...model.names.map((name) => el('li', name ? 'found' : '', name ?? '')));
}

function sealsPage(model: Model): HTMLElement {
  return el(
    'div',
    'room-seals',
    ...model.rooms.map((room) =>
      el(
        'div',
        'room-seal',
        el('p', '', room.name, el('span', 'quiet marks', (room.marks ?? []).map((id) => t(`shift.${id}`)).join(', '))),
        stampRow(room.offered, room.earned),
      ),
    ),
  );
}

function shiftsPage(model: Model, callbacks: UiCallbacks): HTMLElement {
  return el(
    'div',
    'ledger shifts',
    el('h3', 'subheading', t('shift.title')),
    ...model.shifts.map(({ id, on }) => {
      const flip = button('value toggle', t(on ? 'settings.on' : 'settings.off'), () => callbacks.onShift(id, !on));
      flip.setAttribute('aria-label', t(`shift.${id}`));
      flip.setAttribute('aria-pressed', String(on));
      return el(
        'div',
        `row${on ? ' on' : ''}`,
        el('span', 'label', t(`shift.${id}`), el('span', 'quiet', t(`shift.${id}.text`))),
        flip,
      );
    }),
  );
}

export function hideoutScreen(model: Model, callbacks: UiCallbacks): Screen {
  openTab = model.tab ?? openTab;
  if (!model.tabs.includes(openTab)) openTab = model.tabs[0]!;
  const body = el('div', 'ledger-body');
  const tabs = el('nav', 'menu inline tabs');
  const draw = () => {
    const pages: Record<LedgerTab, () => HTMLElement> = {
      names: () => namesPage(model),
      looks: () => looksPage(model, callbacks),
      seals: () => sealsPage(model),
      shifts: () => shiftsPage(model, callbacks),
    };
    body.replaceChildren(pages[openTab]());
    body.dataset['page'] = openTab;
    [...tabs.children].forEach((node, i) => node.classList.toggle('current', model.tabs[i] === openTab));
  };
  if (model.tabs.length > 1) {
    tabs.append(
      ...model.tabs.map((tab) =>
        button('item', t(`ledger.${tab}`), () => {
          openTab = tab;
          draw();
        }),
      ),
    );
  }
  draw();
  const element = el(
    'section',
    'screen screen-ledger',
    art('backdrop', 'art/hideout.jpg'),
    el(
      'div',
      'page',
      el('h2', 'heading', t(model.tabs.length > 1 ? 'zone.siginak' : 'menu.pages')),
      tabs,
      body,
      el('nav', 'menu inline', button('item', t('menu.back'), () => callbacks.onBack())),
    ),
  );
  return { element };
}
