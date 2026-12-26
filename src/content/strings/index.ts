/**
 * The locale layer: every player-facing string goes through `t`. Turkish (tr/) is the source; other
 * languages fall back to it key by key. Flat keys, so `npm run strings:export` can hand them out.
 */
import en from './en';
import { entryOf, isStringKey, stringKeys, type StringKey, type Translation } from './table';

export type { StringKey, Translation } from './table';
export { entryOf, isStringKey, stringKeys } from './table';

export const LOCALES = ['tr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
/** Each language in its own words; never translated. */
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { tr: 'Türkçe', en: 'English' };

export const localeFor = (language: string | undefined): Locale =>
  language?.toLowerCase().startsWith('tr') ? 'tr' : 'en';

const translations: Partial<Record<Locale, Translation>> = { en };
let current: Locale = 'tr';

export const getLocale = (): Locale => current;
export function setLocale(locale: Locale): void {
  current = locale;
}

export function t(key: StringKey, params?: Readonly<Record<string, string | number>>): string {
  const text = translations[current]?.[key] ?? entryOf(key)[0];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(params[name] ?? whole));
}

/** For keys built from content ids; `undefined` when there is no such string. */
export const tMaybe = (key: string): string | undefined => (isStringKey(key) ? t(key) : undefined);

/** All keys `prefix.<something>`, in source order. */
export const keysUnder = (prefix: string): StringKey[] => stringKeys().filter((k) => k.startsWith(`${prefix}.`));
