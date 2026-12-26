/**
 * Translation round trip.
 *   npm run strings:export          → docs/ceviri/metinler.json  [{ key, tr, context, maxChars }]
 *   npm run strings:import [file]   → src/content/strings/en.ts
 * The import file (default docs/ceviri/metinler.en.json) is the exported one with an "en" field added
 * to each entry. Entries without "en" stay untranslated and show in Turkish.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import en from '../src/content/strings/en';
import { entryOf, isStringKey, stringKeys, type StringKey } from '../src/content/strings/table';
import { englishSource, exportRows, readRows } from './stringsFormat';

const root = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const EXPORT = resolve(root, 'docs/ceviri/metinler.json');
const IMPORT = resolve(root, 'docs/ceviri/metinler.en.json');
const TARGET = resolve(root, 'src/content/strings/en.ts');

const [command, file] = process.argv.slice(2);

if (command === 'export') {
  mkdirSync(dirname(EXPORT), { recursive: true });
  writeFileSync(EXPORT, `${JSON.stringify(exportRows(), null, 2)}\n`);
  console.log(`${stringKeys().length} strings → ${EXPORT}`);
} else if (command === 'import') {
  const source = file ? resolve(file) : IMPORT;
  if (!existsSync(source)) throw new Error(`no such file: ${source}`);
  const read = readRows(readFileSync(source, 'utf8'), isStringKey, (key) => entryOf(key as StringKey));
  for (const warning of read.warnings) console.warn(`warning: ${warning}`);
  if (read.errors.length) {
    for (const error of read.errors) console.error(`error: ${error}`);
    process.exit(1);
  }
  // Keys the file does not mention keep what they had.
  const merged = stringKeys().map((key) => [key, read.texts.get(key) ?? en[key] ?? null] as const);
  writeFileSync(TARGET, englishSource(merged));
  console.log(`${merged.filter(([, text]) => text !== null).length}/${merged.length} translated → ${TARGET}`);
} else {
  console.log('usage: strings.ts export | import [file]');
  process.exit(1);
}
