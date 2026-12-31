import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { SHARED } from './run.ts';

/** A set of numbers to try, as it was written: `NIGHT.perDay=20; corn.food=6`. */
export interface Variant {
  name: string;
  changes: { path: string; value: string }[];
}

/**
 * Reads one per line, or several where a value has more than one option: `BARN=8|10; corn.food=5|6` are four. What
 * follows a # is a comment.
 */
export function readVariants(text: string): Variant[] {
  return text
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean)
    .flatMap((line) => {
      let all: Variant['changes'][] = [[]];
      for (const part of line.split(';').filter((piece) => piece.trim() !== '')) {
        const [, path, values] = /^\s*([^=\s]+)\s*=(.+)$/.exec(part) ?? [];
        if (path === undefined) throw new Error(`"${part.trim()}" no es un cambio: escribe NIGHT.perDay=20`);
        const options = values.split('|').map((value) => value.trim());
        all = all.flatMap((changes) => options.map((value) => [...changes, { path, value }]));
      }
      return all.map((changes) => ({
        name: changes.map(({ path, value }) => `${path}=${value}`).join('; '),
        changes,
      }));
    });
}

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

/** What is written, without `as const` or `satisfies`. */
const bare = (node: Node): Node =>
  /^TS(As|Satisfies)Expression$/.test(node.type) ? bare(node.expression as Node) : node;

/** Everything a file gives a name to at the top, with its value. */
function named(file: string, source: string): Map<string, Node> {
  const { program, errors } = parseSync(file, source);
  if (errors.length > 0) throw new Error(errors[0].message);
  return new Map(
    (program.body as unknown as Node[])
      .map((node) => (node.type === 'ExportNamedDeclaration' && node.declaration ? (node.declaration as Node) : node))
      .filter((node) => node.type === 'VariableDeclaration')
      .flatMap((node) => node.declarations as { id: { name: string }; init: Node | null }[])
      .flatMap(({ id, init }) => (init ? [[id.name, bare(init)] as const] : [])),
  );
}

/** What is inside a value, by its key or its place. */
function partsOf(node: Node): Map<string, Node> {
  if (node.type === 'ArrayExpression')
    return new Map((node.elements as Node[]).map((item, i) => [String(i), bare(item)]));
  if (node.type !== 'ObjectExpression') return new Map();
  return new Map(
    (node.properties as Node[])
      .filter(({ type, method }) => type === 'Property' && !method)
      .map(({ key, value }) => {
        const { name, value: text } = key as { name?: string; value?: unknown };
        return [name ?? String(text), bare(value as Node)];
      }),
  );
}

/** One value can take the place of another of the same shape: numbers, however they are written, and lists of them. */
function shapeOf(node: Node): string {
  if (node.type === 'ArrayExpression')
    return `[${(node.elements as Node[]).map((item) => shapeOf(bare(item))).join()}]`;
  if (node.type === 'Literal') return typeof node.value;
  return /^(Unary|Binary|Call|Member)Expression$|^Identifier$/.test(node.type) ? 'number' : node.type;
}

/** A copy of packages/shared with other numbers. The one of the worktree is only read. */
export class VariantMaker {
  private readonly sources = new Map<string, string>();
  private readonly dir: string;

  /** The copies go into `dir`, and whoever makes this deletes it. */
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.dir = dir;
    for (const file of globSync('src/{config.ts,content/**/*.ts}', { cwd: SHARED }).toSorted())
      this.sources.set(file, readFileSync(join(SHARED, file), 'utf8'));
  }

  /** Returns the folder. Throws when a change means nothing. */
  make({ changes }: Variant): string {
    const sources = new Map(this.sources);
    for (const { path, value } of changes) {
      const { file, node } = this.find(sources, path);
      const source = sources.get(file)!;
      const [now] = named(file, `const now = ${value};`).values();
      if (shapeOf(now) !== shapeOf(node) || /[A-Z]/.test(shapeOf(node)))
        throw new Error(`${path}: "${value}" no puede sustituir a ${source.slice(node.start, node.end)}`);
      sources.set(file, source.slice(0, node.start) + value + source.slice(node.end));
    }
    const shared = mkdtempSync(join(this.dir, 'v-'));
    for (const folder of ['src', 'test', 'package.json'])
      cpSync(join(SHARED, folder), join(shared, folder), { recursive: true });
    for (const [file, source] of sources)
      if (source !== this.sources.get(file)) writeFileSync(join(shared, file), source);
    return shared;
  }

  private find(sources: ReadonlyMap<string, string>, path: string): { file: string; node: Node } {
    const [name, ...keys] = path.replaceAll(/\[(\w+)\]/g, '.$1').split('.');
    const all = [...sources].map(([file, source]) => ({ file, names: named(file, source) }));
    const places = all.filter(({ names }) => names.has(name));
    if (places.length !== 1)
      throw new Error(
        places.length === 0
          ? `"${name}" no existe; hay ${all.flatMap(({ names }) => [...names.keys()]).join(', ')}`
          : `"${name}" está en ${places.map(({ file }) => file).join(' y ')}`,
      );
    const [{ file, names }] = places;
    let node = names.get(name)!;
    for (const key of keys) {
      const parts = partsOf(node);
      if (!parts.has(key)) throw new Error(`${path}: "${key}" no existe; hay ${[...parts.keys()].join(', ')}`);
      node = parts.get(key)!;
    }
    return { file, node };
  }
}
