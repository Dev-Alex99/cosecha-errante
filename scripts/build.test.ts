import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build, type Plugin } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { codeParts } from './build/parts.ts';
import { ONLY_HEX, onlyWebGL, without } from './build/pixi.ts';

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

  it('come without the loader of Vite, and whoever takes only something of one still gets it', async () => {
    await make('loader', {}, [codeParts()]);
    const folder = join(WORK, 'loader/dist/assets');
    const code = readdirSync(folder)
      .map((name) => readFileSync(join(folder, name), 'utf8'))
      .join('');
    expect(code).toMatch(/import\([^)]*\)\.then/);
    expect(code).not.toContain('preloadError');
  });

  it('stop the build if one has its styles in a file, which nobody would bring', async () => {
    const files = {
      'src/parts/boss.ts': `import '../boss.css'; export { fight } from '../queen.ts';`,
      'src/boss.css': 'b { top: 0 }',
    };
    await expect(make('styles', files, [codeParts()])).rejects.toThrow(/Nobody would bring .*boss.*\.css/);
  });

  describe('of what is only for one of them', () => {
    const only = [codeParts({ boss: /rules\// })];
    const rules = { 'src/rules/bite.ts': `export const bite = () => console.log('bite');` };

    it('stop the build if a new file arrives with the start, though no part names it', async () => {
      const main = `import { bite } from './rules/bite.ts'; void import('./parts/boss.ts').then(bite);`;
      await expect(make('early', { ...rules, 'src/main.ts': main }, only)).rejects.toThrow(
        /src\/rules\/bite\.ts is only for the part "boss".*used by src\/main\.ts/,
      );
    });

    it('stop it too if it arrives with what is needed to play', async () => {
      const files = {
        ...rules,
        'src/main.ts': `void import('./parts/play.ts').then(() => import('./parts/boss.ts'));`,
        'src/parts/play.ts': `import { bite } from '../rules/bite.ts'; bite();`,
      };
      await expect(make('waits', files, only)).rejects.toThrow(/used by src\/parts\/play\.ts/);
    });

    it('do not if it arrives with its part', async () => {
      const queen = `import { bite } from './rules/bite.ts'; export const fight = bite;`;
      const page = await make('late', { ...rules, 'src/queen.ts': queen }, only);
      expect(page).toMatch(/<meta name="part:boss"/);
    });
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

it('a list of Pixi can go without some of its names, and is left as it was if one of them is not there', () => {
  const list = `import { Mask } from './Mask.mjs';\nimport { MaskPipe } from './MaskPipe.mjs';\nconst all = [\n  MaskPipe,\n  Mask\n];\nadd(Mask);`;
  expect(without('Mask')(list).replace(/\s+/g, ' ').trim()).toBe(
    `import { MaskPipe } from './MaskPipe.mjs'; const all = [ MaskPipe, ]; add();`,
  );
  expect(without('Mask', 'Gone')(list)).toBe(list);
});

it('a file of Pixi that is left out and no longer exists stops the build', async () => {
  await expect(make('pixi', {}, [onlyWebGL({ 'gone.mjs': '' })])).rejects.toThrow(/Pixi no longer has gone\.mjs/);
});

it('Pixi reads the colours of this game without the library for all the others', async () => {
  const { colord } = await import(`data:text/javascript,${encodeURIComponent(ONLY_HEX)}`);
  expect(colord('#ff8000').rgba).toEqual({ r: 255, g: 128, b: 0, a: 1 });
  expect(colord('#F80').rgba).toEqual({ r: 255, g: 136, b: 0, a: 1 });
  expect(colord('#ff800000').rgba.a).toBe(0);
  // Pixi says then which one it does not know.
  expect(['red', 'rgb(1, 2, 3)', '#ff80'.slice(0, 3), '#ff800'].map((name) => colord(name).isValid())).toEqual([
    false,
    false,
    false,
    false,
  ]);
});
