import { globSync, readFileSync, readdirSync } from 'node:fs';

/** The only place tests live. Vitest runs exactly these; check-files.mjs rejects tests anywhere else. */
export const TEST_FILES = ['packages/*/test/**/*.test.ts', 'scripts/**/*.test.ts'];

/**
 * Those that open the game in a browser, with sharedBrowser (scripts/ver/shared.ts), in the order they run (order.ts). The
 * longest first. `luz` paints the most: in CI it takes the whole processor, and `live` waits for the real clock.
 */
export const BROWSER_TESTS = ['live', 'medir', 'sound', 'contra', 'live-menu', 'luz', 'ver', 'late-drawings'].map(
  (name) => `scripts/${name}.test.ts`,
);

/**
 * The files of scripts/live/, by the test that runs them: all of those of one wait for the real clock at the same time.
 * `live-menu` has what happens from opening the page until a game starts. The longest first, or one of them would be left
 * alone at the end.
 */
export const LIVE_PARTS = {
  live: [
    'screen',
    'session',
    'moments',
    'packs',
    'code',
    'lost-code',
    'menus',
    'epilogue',
    'choices',
    'village',
    'gamepad',
    'touch',
    'touch-room',
    'dawn',
    'leaving',
    'reign',
    'ending',
  ],
  'live-menu': ['entrance', 'entering', 'first-screen', 'arriving', 'room', 'seeds', 'pages'],
};

const SKIPPED = new Set(['node_modules', 'dist', 'docs/auditorias']);

/**
 * Every file of the repository, as paths relative to the current directory. Hidden folders are left out.
 *
 * @param {string} [dir]
 * @returns {string[]}
 */
export function listFiles(dir = '') {
  return readdirSync(dir || '.', { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}${entry.name}`;
    if (SKIPPED.has(entry.name) || SKIPPED.has(path)) return [];
    if (entry.isDirectory()) return entry.name.startsWith('.') ? [] : listFiles(`${path}/`);
    return [path];
  });
}

/** @param {string} path */
export const isCode = (path) => /\.[cm]?[jt]sx?$/.test(path);

/**
 * Each folder of packages/ with all the others it uses, as their package.json say. Lint keeps it true, so what changes in
 * any other cannot reach it.
 *
 * @returns {Map<string, Set<string>>}
 */
export function packageUses() {
  const direct = new Map(
    globSync('packages/*/package.json').map((path) => {
      const { dependencies, devDependencies } = JSON.parse(readFileSync(path, 'utf8'));
      const names = Object.keys({ ...dependencies, ...devDependencies });
      return [path.split('/')[1], names.filter((name) => name.startsWith('@ce/')).map((name) => name.slice(4))];
    }),
  );
  return new Map(
    [...direct.keys()].map((name) => {
      const all = new Set(direct.get(name));
      // A set also goes through what is added meanwhile.
      for (const used of all) for (const next of direct.get(used) ?? []) all.add(next);
      return [name, all];
    }),
  );
}
