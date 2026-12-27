import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { linkModules } from '../romper/copy.ts';

export const ROOT = resolve(import.meta.dirname, '../..');
export const OUT = join(ROOT, '.verify/repetir');

type RecordingModule = typeof import('../../packages/shared/src/recording.ts');
type HashModule = typeof import('../../packages/shared/src/hash.ts');
type GamesModule = typeof import('../../packages/shared/test/games.ts');

/** The simulation of one version of the code, as its own modules: two versions run in the same process. */
export interface Version {
  Replay: RecordingModule['Replay'];
  StateHash: HashModule['StateHash'];
  readState: HashModule['readState'];
  GAMES: GamesModule['GAMES'];
  recordGame: GamesModule['recordGame'];
}

/** Loads a copy of packages/shared. These three paths are what a version must keep to be comparable. */
export async function loadVersion(shared: string): Promise<Version> {
  const load = (path: string): Promise<unknown> => import(pathToFileURL(join(shared, path)).href);
  const { Replay } = (await load('src/recording.ts')) as RecordingModule;
  const { StateHash, readState } = (await load('src/hash.ts')) as HashModule;
  const { GAMES, recordGame } = (await load('test/games.ts')) as GamesModule;
  return { Replay, StateHash, readState, GAMES, recordGame };
}

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function findCommit(ref: string): string {
  try {
    return git('rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`);
  } catch {
    throw new Error(`"${ref}" no es un commit de este repositorio (¿falta git fetch?)`);
  }
}

/** Whether HEAD has everything the commit has. If not, a difference may come from the other side. */
export function isBehind(commit: string): boolean {
  try {
    git('merge-base', '--is-ancestor', commit, 'HEAD');
    return false;
  } catch {
    return true;
  }
}

/** Writes some folders of a commit in another place, without touching this worktree. */
function unpack(commit: string, to: string, ...paths: string[]): void {
  mkdirSync(to, { recursive: true });
  const tar = join(to, 'commit.tar');
  git('archive', '--output', tar, commit, ...paths);
  execFileSync('tar', ['-xf', tar, '-C', to]);
  rmSync(tar);
}

/**
 * The whole game of a commit, with its tools, ready to build and play. Its dependencies are the ones installed here:
 * what a different version of them changes is not seen.
 */
export function unpackGame(commit: string, to: string): void {
  unpack(commit, to, 'packages', 'scripts', 'package.json', 'tsconfig.base.json');
  linkModules(ROOT, to);
}

/** Whether a commit asks for other dependencies than this worktree. */
export function hasOtherModules(commit: string): boolean {
  try {
    git('diff', '--quiet', commit, '--', 'pnpm-lock.yaml');
    return false;
  } catch {
    return true;
  }
}

/** Takes packages/shared out of a commit, without touching this worktree. Returns the folder; it is kept for later. */
export function extract(commit: string): string {
  const dir = join(OUT, commit);
  if (!existsSync(dir)) {
    const partial = `${dir}.${process.pid}`;
    try {
      unpack(commit, partial, 'packages/shared', 'tsconfig.base.json');
      // At once, so that nobody finds half a version.
      if (!existsSync(dir)) renameSync(partial, dir);
    } finally {
      rmSync(partial, { recursive: true, force: true });
    }
  }
  const shared = join(dir, 'packages/shared');
  if (!existsSync(join(shared, 'src/recording.ts')))
    throw new Error(`el commit ${commit.slice(0, 7)} es anterior a las grabaciones y no se puede comparar`);
  return shared;
}
