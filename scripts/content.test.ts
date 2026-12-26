import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// A new id without all its pieces must not compile. Here with the real files, on a copy with one more id.
const ROOT = resolve(import.meta.dirname, '..');
const LAB = join(ROOT, '.verify/content-test');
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
afterAll(() => rmSync(LAB, { recursive: true, force: true }));

type Change = [file: string, from: string, to: string];

/** The files that do not compile with those changes. */
function broken(...changes: Change[]): string[] {
  for (const [file, from, to] of changes) {
    const original = readFileSync(join(ROOT, file), 'utf8');
    if (!original.includes(from)) throw new Error(`${file} no longer contains "${from}": update this test`);
    writeFileSync(join(LAB, file), original.replace(from, to));
  }
  const tsc = join(ROOT, 'node_modules/.bin/tsc');
  const { stdout } = spawnSync(tsc, ['-p', 'packages/client', '--pretty', 'false'], { cwd: LAB, encoding: 'utf8' });
  for (const [file] of changes) cpSync(join(ROOT, file), join(LAB, file));
  return [...new Set([...stdout.matchAll(/^packages\/(\S+?)\(/gm)].map(([, file]) => file))].toSorted();
}

const LOOKS = 'client/src/looks.ts';
const REGISTRY = 'shared/src/content/index.ts';

describe('an id does not compile', () => {
  it.each([
    [
      'a crop without its file, its awakened plant or its sprite',
      'Pumpkin: 2 }',
      'Pumpkin: 2, Onion: 3 }',
      ['client/src/hud.ts', 'client/src/view.ts', 'shared/src/content/ids.ts', REGISTRY],
    ],
    ['a parasite without its file or its sprite', 'Locust: 2 }', 'Locust: 2, Slug: 6 }', [LOOKS, REGISTRY]],
    ['a boss without its file or its sprite', 'Boss = {}', 'Boss = { Mole: 18 }', [LOOKS, REGISTRY]],
    ['a shot without its file or its look', 'EnemyKernel: 4 }', 'EnemyKernel: 4, Ring: 5 }', [LOOKS, REGISTRY]],
    [
      'an awakened plant without its crop, its file or its sprite',
      'Pumpkin: 5 }',
      'Pumpkin: 5, Onion: 11 }',
      [LOOKS, 'shared/src/content/ids.ts', REGISTRY],
    ],
  ])('%s', (_, from, to, files) => {
    expect(broken([IDS, from, to])).toEqual(files);
  });

  it('two pieces with the same id, as when two branches take the same one', () => {
    const line = '  [Parasite.Locust]: locust,\n';
    expect(
      broken(
        [IDS, 'Locust: 2 }', 'Locust: 2, Slug: 2 }'],
        [`packages/${REGISTRY}`, line, `${line}  [Parasite.Slug]: tick,\n`],
      ),
    ).toEqual([REGISTRY]);
  });

  it('a piece in the place of another family', () => {
    expect(broken([`packages/${REGISTRY}`, '[Parasite.Tick]: tick', '[Parasite.Tick]: awakenedCorn'])).toEqual([
      REGISTRY,
    ]);
  });

  it('nothing else: the content as it is compiles', () => {
    expect(broken()).toEqual([]);
  });
});
