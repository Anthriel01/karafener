import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { BARKS, type BarkContext } from '../src/content/barks';
import { entryOf, isStringKey, keysUnder, localeFor, setLocale, stringKeys, t, type StringKey } from '../src/content/strings';
import en from '../src/content/strings/en';
import { SEAL_IDS } from '../src/sim/progression';
import { englishSource, exportRows, readRows } from '../tools/stringsFormat';

const texts = stringKeys().map((key) => ({ key, text: entryOf(key)[0], context: entryOf(key)[1], max: entryOf(key)[2] }));

describe('source strings', () => {
  it('fit their place and keep to the writing rules', () => {
    expect(texts.filter((s) => !s.text.trim() || !s.context.trim())).toEqual([]);
    expect(texts.filter((s) => s.text.length > s.max)).toEqual([]);
    expect(texts.filter((s) => /[!—]/.test(s.text))).toEqual([]);
  });

  it('cover every card, room, boss, hint key and seal in the content', () => {
    const wanted = [
      ...content.upgrades.all().flatMap((c) => [`card.${c.id}.name`, `card.${c.id}.text`]),
      ...content.levels.all().flatMap((l) => (l.id === 'test-yard' ? [] : [`level.${l.id}.name`])),
      ...content.bosses.all().map((b) => `actor.${b.id}`),
      ...content.levels.all().flatMap((l) => (l.hints ?? []).flatMap((h) => [`hint.${h.key}`, `key.${h.key}`])),
      ...SEAL_IDS.map((id) => `seal.${id}`),
    ];
    expect(wanted.filter((key) => !isStringKey(key))).toEqual([]);
  });

  it('keeps barks to four words', () => {
    const barks = texts.filter((s) => s.key.startsWith('bark.'));
    expect(barks.filter((s) => s.text.split(/\s+/).length > 4)).toEqual([]);
    for (const [context, def] of Object.entries(BARKS)) {
      // Words exist exactly for the contexts that show them, and at least two so none repeats.
      expect(keysUnder(`bark.${context as BarkContext}`).length >= 2, context).toBe(def.words);
    }
  });
});

describe('locale layer', () => {
  it('picks Turkish for Turkish browsers and English otherwise', () => {
    expect([localeFor('tr-TR'), localeFor('TR'), localeFor('de'), localeFor(undefined)]).toEqual(['tr', 'tr', 'en', 'en']);
  });

  it('falls back to Turkish where nothing is translated', () => {
    setLocale('en');
    expect(t('death.title')).toBe(en['death.title'] ?? 'Öldün');
    setLocale('tr');
    expect(t('death.title')).toBe('Öldün');
  });

  it('lists every key in the English file', () => {
    expect(Object.keys(en).sort()).toEqual([...stringKeys()].sort());
  });

  it('exports every string in a form the import accepts back', () => {
    const rows = exportRows();
    expect(rows.map((r) => r.key)).toEqual(stringKeys());
    const delivered = JSON.stringify(rows.map((r) => ({ ...r, en: r.tr })));
    const read = readRows(delivered, isStringKey, (key) => entryOf(key as StringKey));
    expect(read.errors).toEqual([]);
    expect(read.texts.size).toBe(rows.length);
  });

  it('imports the same format and rejects what would break a screen', () => {
    const known = (key: string) => key === 'a';
    const entry = () => ['Seviye {n}', 'context', 8] as const;
    const read = (rows: object[]) => readRows(JSON.stringify(rows), known, entry);
    expect([...read([{ key: 'a', en: 'Level {n}' }]).texts]).toEqual([['a', 'Level {n}']]);
    expect(read([{ key: 'a' }]).texts.size).toBe(0);
    expect(read([{ key: 'b', en: 'x' }]).errors).toHaveLength(1);
    expect(read([{ key: 'a', en: 'Level' }]).errors).toHaveLength(1);
    expect(read([{ key: 'a', en: 'Long level {n}!' }]).warnings).toHaveLength(2);
    expect(englishSource([['a', 'it\'s'], ['b', null]])).toContain('"a": "it\'s",\n  "b": null,');
  });
});
