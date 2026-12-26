import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, extract, findCommit, isBehind } from '../repetir/versions.ts';

export interface Base {
  commit: string;
  ref: string;
  /** Its packages/shared, with the bots it had. */
  shared: string;
}

export function extractBots(ref: string): Base {
  const commit = findCommit(ref);
  const shared = extract(commit);
  if (!existsSync(join(shared, 'test/strategies.ts')))
    throw new Error(`${ref} es anterior a los bots de estrategia y no se puede comparar`);
  return { commit, ref, shared };
}

/** What makes the difference between two versions mean something other than the change of this worktree. */
export function warnings({ commit, ref }: Base): string[] {
  const { status } = spawnSync('git', ['diff', '--quiet', commit, '--', 'packages/shared/test'], { cwd: ROOT });
  return [
    ...(isBehind(commit) ? [`a esta rama le faltan cambios de ${ref}; una diferencia puede venir de ellos`] : []),
    ...(status === 0 ? [] : [`los bots o sus pruebas también cambiaron desde ${ref}: no todo viene de las reglas`]),
  ];
}
