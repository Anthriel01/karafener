/** The pure half of tools/strings.ts, so the format is testable. */
import type { Entry } from '../src/content/strings/entry';
import { entryOf, stringKeys } from '../src/content/strings/table';

export interface Row {
  key: string;
  tr: string;
  context: string;
  maxChars: number;
  en?: string;
}

export const exportRows = (): Row[] =>
  stringKeys().map((key) => {
    const [tr, context, maxChars] = entryOf(key);
    return { key, tr, context, maxChars };
  });

const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(' ');

export interface ReadResult {
  texts: Map<string, string>;
  errors: string[];
  warnings: string[];
}

export function readRows(json: string, known: (key: string) => boolean, entry: (key: string) => Entry): ReadResult {
  const result: ReadResult = { texts: new Map(), errors: [], warnings: [] };
  const rows = JSON.parse(json) as unknown;
  if (!Array.isArray(rows)) {
    result.errors.push('the file must be a JSON array');
    return result;
  }
  for (const row of rows as Partial<Row>[]) {
    const key = row.key ?? '';
    if (!known(key)) {
      result.errors.push(`unknown key "${key}"`);
      continue;
    }
    const text = row.en?.trim();
    if (!text) continue;
    const [tr, , maxChars] = entry(key);
    if (placeholders(text) !== placeholders(tr)) result.errors.push(`${key}: placeholders differ from "${tr}"`);
    else {
      if (text.length > maxChars) result.warnings.push(`${key}: ${text.length} characters, ${maxChars} fit`);
      if (/[!—]/.test(text)) result.warnings.push(`${key}: exclamation mark or em dash`);
      result.texts.set(key, text);
    }
  }
  return result;
}

/** The generated language file. It lists every key, so a key added to the source breaks typecheck. */
export function englishSource(texts: readonly (readonly [string, string | null])[]): string {
  const lines = texts.map(([key, text]) => `  ${JSON.stringify(key)}: ${JSON.stringify(text)},`);
  return [
    '/** Written by `npm run strings:import`; do not edit by hand. `null` shows the Turkish text. */',
    "import type { Translation } from './table';",
    '',
    'const en: Translation = {',
    ...lines,
    '};',
    'export default en;',
    '',
  ].join('\n');
}
