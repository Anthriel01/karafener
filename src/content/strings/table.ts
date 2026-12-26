/** The whole Turkish source: the list of every player-facing string and its key. */
import actors from './tr/actors';
import barks from './tr/barks';
import cards from './tr/cards';
import hints from './tr/hints';
import levels from './tr/levels';
import ui from './tr/ui';
import type { Entry } from './entry';

export const table = { ...ui, ...cards, ...actors, ...levels, ...hints, ...barks };

export type StringKey = keyof typeof table;

/** A language file: every key, `null` where the translator has not delivered yet. */
export type Translation = Readonly<Record<StringKey, string | null>>;

export const entryOf = (key: StringKey): Entry => table[key];
export const stringKeys = (): StringKey[] => Object.keys(table) as StringKey[];
export const isStringKey = (key: string): key is StringKey => Object.hasOwn(table, key);
