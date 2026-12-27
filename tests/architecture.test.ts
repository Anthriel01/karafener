/** Enforces the dependency direction and the purity of the sim (docs/ARCHITECTURE.md, "Katmanlar"). */
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '../src');
const LAYERS: Record<string, number> = { core: 0, sim: 1, content: 2, render: 3, audio: 3, ui: 3, input: 3, app: 4 };
/** Parts of sim every feature folder may use; feature folders never import each other. */
const SIM_SHARED = new Set(['contracts', 'world']);
/** Files directly in sim/ compose the features. */
const PURE = new Set(['core', 'sim']);
const BANNED_GLOBALS = new Set(['document', 'window', 'performance', 'Date', 'localStorage', 'globalThis']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });
}

const specifierOf = (node: ts.Node): string | null => {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
    return (node.moduleSpecifier as ts.StringLiteral).text;
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return (node.argument.literal as ts.StringLiteral).text;
  }
  if (ts.isCallExpression(node)) {
    const callee = node.expression.getText();
    const first = node.arguments[0];
    const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword || callee === 'import.meta.glob';
    if (isImport && first && ts.isStringLiteralLike(first)) return first.text;
  }
  return null;
};

function isNameOnly(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isMethodSignature(parent)) &&
    parent.name === node
  );
}

/** `file` is a path relative to src/, with forward slashes. */
export function violations(file: string, code: string): string[] {
  const out: string[] = [];
  const parts = file.split('/');
  const layer = parts[0] as string;
  const feature = layer === 'sim' && parts.length > 2 ? (parts[1] as string) : null;
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);

  const checkImport = (spec: string) => {
    if (!spec.startsWith('.')) {
      if (PURE.has(layer) || layer === 'content') out.push(`${file}: no packages allowed here ("${spec}")`);
      else if (spec.split('/')[0] === 'three' && layer !== 'render') out.push(`${file}: only render may import three`);
      return;
    }
    const target = posix.join(posix.dirname(file), spec).split('/');
    const to = target[0] as string;
    const toLayer = LAYERS[to];
    if (toLayer === undefined) out.push(`${file}: import leaves the layers ("${spec}")`);
    else if (to !== layer && toLayer >= (LAYERS[layer] ?? -1)) out.push(`${file}: ${layer} must not import ${to}`);
    if (feature && !SIM_SHARED.has(feature) && to === 'sim') {
      const other = target[1] as string;
      if (other !== feature && !SIM_SHARED.has(other)) {
        out.push(`${file}: sim/${feature} must not import sim/${other}; use a contract`);
      }
    }
  };

  const visit = (node: ts.Node) => {
    const spec = specifierOf(node);
    if (spec !== null) checkImport(spec);
    if (PURE.has(layer)) {
      if (ts.isIdentifier(node) && BANNED_GLOBALS.has(node.text) && !isNameOnly(node)) {
        out.push(`${file}: "${node.text}" is banned in core and sim`);
      }
      if (ts.isPropertyAccessExpression(node) && node.getText() === 'Math.random') {
        out.push(`${file}: Math.random is banned in core and sim`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

// Parsing every file in src takes longer than the default five seconds on a loaded machine.
describe('architecture', { timeout: 20_000 }, () => {
  it('has only known top-level folders', () => {
    expect(readdirSync(SRC).filter((name) => !(name in LAYERS))).toEqual([]);
  });

  it('respects layer direction and sim purity', () => {
    const files = sourceFiles(SRC);
    expect(files.length).toBeGreaterThan(30);
    const found = files.flatMap((path) =>
      violations(relative(SRC, path).replaceAll('\\', '/'), readFileSync(path, 'utf8')),
    );
    expect(found).toEqual([]);
  });

  it('detects violations', () => {
    const bad: [string, string][] = [
      ['core/a.ts', "import { x } from '../sim/contracts';"],
      ['sim/combat/a.ts', "import { x } from '../../content';"],
      ['sim/combat/a.ts', "import { x } from '../light';"],
      ['sim/a.ts', "import * as THREE from 'three';"],
      ['sim/a.ts', 'const r = Math.random();'],
      ['sim/a.ts', 'const t = Date.now() + performance.now();'],
      ['core/a.ts', 'window.alert(document.title);'],
      ['render/a.ts', "import { x } from '../ui';"],
      ['ui/a.ts', "const m = await import('../app/main');"],
      ['content/a.ts', "const m = import.meta.glob('../render/*.ts');"],
    ];
    for (const [file, code] of bad) expect(violations(file, code), code).not.toEqual([]);
    expect(violations('sim/a.ts', 'const o = { window: 1 }; const n = o.window; // Math.random')).toEqual([]);
  });
});
