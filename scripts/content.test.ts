import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encodeCommand } from '../packages/shared/src/index.ts';
import type * as Protocol from '../packages/shared/src/protocol.ts';

// A new id without all its pieces must not compile. Here with the real files, on a copy with one more id.
const ROOT = resolve(import.meta.dirname, '..');
const LAB = join(ROOT, '.verify/content-test');
const VERSIONS = join(ROOT, '.verify/content-versions');
const IDS = 'packages/shared/src/content/ids.ts';

beforeAll(() => {
  rmSync(LAB, { recursive: true, force: true });
  for (const path of ['tsconfig.base.json', 'packages/shared/tsconfig.json', 'packages/shared/src'])
    cpSync(join(ROOT, path), join(LAB, path), { recursive: true });
  cpSync(join(ROOT, 'packages/client/src'), join(LAB, 'packages/client/src'), { recursive: true });
  symlinkSync(join(ROOT, 'packages/client/node_modules'), join(LAB, 'packages/client/node_modules'));
  const config = JSON.parse(readFileSync(join(ROOT, 'packages/client/tsconfig.json'), 'utf8')) as {
    compilerOptions: object;
  };
  // The copy of shared, not the one in node_modules.
  Object.assign(config.compilerOptions, { paths: { '@ce/shared': ['../shared/src/index.ts'] } });
  writeFileSync(join(LAB, 'packages/client/tsconfig.json'), JSON.stringify({ ...config, include: ['src'] }));
});
afterAll(() => {
  for (const dir of [LAB, VERSIONS]) rmSync(dir, { recursive: true, force: true });
});

type Change = [file: string, from: string, to: string];

/** The files that do not compile with those changes. */
function broken(...changes: Change[]): string[] {
  for (const [file, from, to] of changes) {
    const original = readFileSync(join(LAB, file), 'utf8');
    if (!original.includes(from)) throw new Error(`${file} no longer contains "${from}": update this test`);
    writeFileSync(join(LAB, file), original.replace(from, to));
  }
  const tsc = join(ROOT, 'node_modules/.bin/tsc');
  const { stdout } = spawnSync(tsc, ['-p', 'packages/client', '--pretty', 'false'], { cwd: LAB, encoding: 'utf8' });
  for (const [file] of changes) cpSync(join(ROOT, file), join(LAB, file));
  return [...new Set([...stdout.matchAll(/^packages\/(\S+?)\(/gm)].map(([, file]) => file))].toSorted();
}

const CHILI = 'packages/shared/src/content/enemies/awakened-chili.ts';
const LOOKS = 'client/src/looks.ts';
const REGISTRY = 'shared/src/content/index.ts';

/** The protocol of a copy of shared with those changes. */
async function protocolWith(name: string, ...changes: Change[]): Promise<typeof Protocol> {
  const copy = join(VERSIONS, name);
  cpSync(join(ROOT, 'packages/shared/src'), join(copy, 'packages/shared/src'), { recursive: true });
  for (const [file, from, to] of changes) {
    const text = readFileSync(join(copy, file), 'utf8');
    if (!text.includes(from)) throw new Error(`${file} no longer contains "${from}": update this test`);
    writeFileSync(join(copy, file), text.replace(from, to));
  }
  return (await import(pathToFileURL(join(copy, 'packages/shared/src/protocol.ts')).href)) as typeof Protocol;
}

describe('a tab that was open before a deploy', () => {
  const JOIN = { t: 'join', name: 'Ana', code: 'ABCD' } as const;
  const registry = `packages/${REGISTRY}`;

  it.each<[string, ...Change[]]>([
    ['crop', [IDS, 'Crop = {', 'Crop = { New: 99,'], [registry, '[Crop.Corn]: corn,', '[Crop.Corn]: corn, 99: corn,']],
    [
      'parasite',
      [IDS, 'Parasite = {', 'Parasite = { New: 99,'],
      [registry, '[Parasite.Tick]: tick,', '[Parasite.Tick]: tick, 99: tick,'],
    ],
    ['awakened plant', [IDS, 'Awakened = {', 'Awakened = { New: 99,']],
    ['boss', [IDS, 'Boss = {', 'Boss = { New: 99,']],
    ['shot', [IDS, 'Shot = {', 'Shot = { New: 99,']],
    ['upgrade', [IDS, 'Upgrade = {', 'Upgrade = { New: 99,']],
    ['state of an enemy', [CHILI, 'walk: {},', 'walk: {}, New: {},']],
  ])('is told to reload if the server has a new %s, without raising any number', async (name, ...changes) => {
    const server = await protocolWith(name, ...changes);
    expect(server.parseCommand(encodeCommand(JOIN))).toBe('outdated');
    expect(server.parseCommand(server.encodeCommand(JOIN))).toEqual(JOIN);
  });

  it('still gets in if the content is the same', async () => {
    const server = await protocolWith('same');
    expect(server.parseCommand(encodeCommand(JOIN))).toEqual(JOIN);
  });
});

describe('an id does not compile', () => {
  it.each([
    [
      'a crop without its file, its awakened plant or its sprite',
      'Crop = {',
      'Crop = { New: 99,',
      ['client/src/hud.ts', 'client/src/view.ts', 'shared/src/content/ids.ts', REGISTRY],
    ],
    ['a parasite without its file or its sprite', 'Parasite = {', 'Parasite = { New: 99,', [LOOKS, REGISTRY]],
    ['a boss without its file or its sprite', 'Boss = {', 'Boss = { New: 99,', [LOOKS, REGISTRY]],
    ['a shot without its file or its look', 'Shot = {', 'Shot = { New: 99,', [LOOKS, REGISTRY]],
    ['an upgrade without its file', 'Upgrade = {', 'Upgrade = { New: 99,', [REGISTRY]],
    [
      'an awakened plant without its crop, its file or its sprite',
      'Awakened = {',
      'Awakened = { New: 99,',
      [LOOKS, 'shared/src/content/ids.ts', REGISTRY],
    ],
  ])('%s', (_, from, to, files) => {
    expect(broken([IDS, from, to])).toEqual(files);
  });

  it('two pieces with the same id, as when two branches take the same one', () => {
    const line = '  [Parasite.Tick]: tick,\n';
    expect(
      broken(
        [IDS, 'Parasite = {', 'Parasite = { New: 0,'],
        [`packages/${REGISTRY}`, line, `${line}  [Parasite.New]: tick,\n`],
      ),
    ).toEqual([REGISTRY]);
  });

  it('a piece in the place of another family', () => {
    expect(broken([`packages/${REGISTRY}`, '[Parasite.Tick]: tick', '[Parasite.Tick]: awakenedCorn'])).toEqual([
      REGISTRY,
    ]);
  });

  it('a state of an enemy without its look', () => {
    expect(broken([CHILI, "'walk' |", "'walk' | 'New' |"], [CHILI, 'walk: {},', 'walk: {}, New: {},'])).toEqual([
      LOOKS,
    ]);
  });

  it('nothing else: the content as it is compiles', () => {
    expect(broken()).toEqual([]);
  });
});
