import { readdirSync } from 'node:fs';

/** The only place tests live. Vitest runs exactly these; check-files.mjs rejects tests anywhere else. */
export const TEST_FILES = ['packages/*/test/**/*.test.ts', 'scripts/**/*.test.ts'];

/** Those that open the game in a browser, with sharedBrowser (scripts/ver/shared.ts). The longest first. */
export const BROWSER_TESTS = ['session', 'luz', 'medir', 'ver', 'contra', 'sound'].map(
  (name) => `scripts/${name}.test.ts`,
);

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
