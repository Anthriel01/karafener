import { t, type StringKey } from '../../content/strings';
import { button, el } from '../dom';
import type { UiCallbacks } from '../types';
import type { Screen } from './types';

/** Titles, names and licences are data, not text to translate. */
const groups = (): [StringKey, string[]][] => [
  [
    'credits.music',
    [
      'deliberate concealment, northivanastan (CC0)',
      `I know your secret, Alexandr Zhelanov (CC-BY 3.0, ${t('credits.shortened')})`,
      'soundcloud.com/alexandr-zhelanov · creativecommons.org/licenses/by/3.0',
      'Boss Battle Theme, Cleyton Kauffman (CC0)',
      'Epic Boss Battle, Juhani Junkala (CC0)',
      'Moongate, Tsorthan Grove (CC0)',
    ],
  ],
  [
    'credits.sound',
    [
      'Kenney: Impact Sounds, RPG Audio (CC0)',
      'rubberduck: 80 CC0 RPG SFX (CC0)',
      'artisticdude: Swishes (CC0)',
      'HaelDB: Male Grunt/Yelling Sounds (CC0)',
      'AntumDeluge: Fire Crackling (CC0)',
      'Freesound (CC0): Vrymaa, DeqstersLab, Ali_6868, kgeshev, SamuelGremaud,',
      'MrFossy, _MokeyMokey, ValentinPetiteau, Elenalostale',
    ],
  ],
  [
    'credits.models',
    [
      'Kay Lousberg, KayKit: Adventurers, Character Animations, Dungeon Remastered, Halloween Bits (CC0)',
      'Kenney: Fantasy Town, Castle, Graveyard, Pirate Kit (CC0)',
      'Quaternius: Fantasy Props, Medieval Village MegaKit (CC0)',
      'Poly Haven: Cobblestone Floor 04 (CC0)',
    ],
  ],
  ['credits.fonts', ['Grenze, Grenze Gotisch, Omnibus-Type (SIL OFL 1.1)']],
  ['credits.art', [t('credits.artLine')]],
];

export function creditsScreen(callbacks: UiCallbacks): Screen {
  const element = el(
    'section',
    'screen screen-credits',
    el(
      'div',
      'page',
      ...groups().map(([heading, lines]) =>
        el('div', 'credit-group', el('h3', 'subheading', t(heading)), ...lines.map((line) => el('p', '', line))),
      ),
      el('nav', 'menu inline', button('item', t('menu.back'), () => callbacks.onBack())),
    ),
  );
  return { element };
}
