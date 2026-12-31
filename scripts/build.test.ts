import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build, type Plugin } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { codeParts } from './build/parts.ts';
import { onlyWebGL } from './build/pixi.ts';

const WORK = resolve(import.meta.dirname, '../.verify/build-test');
afterAll(() => rmSync(WORK, { recursive: true, force: true }));

/** Builds a page with those files, over the ones of a small game with one part, and returns it. */
async function make(name: string, files: Record<string, string>, plugins: Plugin[]): Promise<string> {
  const root = join(WORK, name);
  const all: Record<string, string> = {
    'index.html': '<head></head><script type="module" src="/src/main.ts"></script>',
    'src/main.ts': `import { shared } from './shared.ts'; void import('./parts/boss.ts').then((one) => one.fight(shared));`,
    'src/shared.ts': `export const shared = [Math.random()];`,
    'src/parts/boss.ts': `export { fight } from '../queen.ts';`,
    'src/queen.ts': `import { shared } from './shared.ts'; export const fight = (one: unknown) => console.log(one === shared);`,
    ...files,
  };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  await build({ root, configFile: false, base: './', logLevel: 'silent', plugins });
  return readFileSync(join(root, 'dist/index.html'), 'utf8');
}

describe('the parts of the code', () => {
  it('are written in the page, each one with its file, and without what is already there', async () => {
    const page = await make('whole', {}, [codeParts()]);
    const [, files] = /<meta name="part:boss" content="([^"]*)"/.exec(page)!;
    expect(files).toMatch(/^\.\/assets\/boss-[^ ]+\.js$/);
    expect(readFileSync(join(WORK, 'whole/dist', files), 'utf8')).toContain('console.log');
  });

  it('bring what they share with another part', async () => {
    const two = {
      'src/main.ts': `for (const load of [() => import('./parts/boss.ts'), () => import('./parts/town.ts')]) void load();`,
      'src/parts/town.ts': `export { live } from '../town.ts';`,
      'src/town.ts': `import { shared } from './shared.ts'; export const live = () => console.log(shared);`,
    };
    const page = await make('two', two, [codeParts()]);
    const listed = [...page.matchAll(/<meta name="part:\w+" content="([^"]*)"/g)].map(([, files]) => files.split(' '));
    expect(listed.map(({ length }) => length)).toEqual([2, 2]);
    expect(listed[0][1]).toBe(listed[1][1]);
  });

  it('stop the build if something of them goes back to the start, and say because of whom', async () => {
    const leak = { 'src/shared.ts': `import { fight } from './queen.ts'; export const shared = [fight];` };
    await expect(make('leak', leak, [codeParts()])).rejects.toThrow(
      /src\/queen\.ts belongs to the part "boss".*because of src\/shared\.ts/,
    );
  });
});

it('of a file of Pixi only one thing can be left out, and the build stops if it is not there', async () => {
  const files = {
    'src/main.ts': `import './pixi.js/lib/init.mjs';`,
    'src/pixi.js/lib/init.mjs': `console.log('canvas');\nconsole.log('mesh');`,
  };
  const without = (what: string) => onlyWebGL({ 'init.mjs': (code) => code.replace(what, '') });
  const page = await make('less', files, [without(`console.log('canvas');`)]);
  const [, file] = /src="([^"]*)"/.exec(page)!;
  const code = readFileSync(join(WORK, 'less/dist', file), 'utf8');
  expect(code).toContain('mesh');
  expect(code).not.toContain('canvas');
  await expect(make('same', files, [without('gpu')])).rejects.toThrow(/Pixi has changed init\.mjs/);
});

it('a file of Pixi that is left out and no longer exists stops the build', async () => {
  await expect(make('pixi', {}, [onlyWebGL({ 'gone.mjs': '' })])).rejects.toThrow(/Pixi no longer has gone\.mjs/);
});
