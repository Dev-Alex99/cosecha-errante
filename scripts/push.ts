// The hook before a push: refuses what nobody means to push. It only looks at what cannot be an opinion, because a hook
// that is wrong once is skipped for ever.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAIN = 'origin/main';
/** How many commits of main, back from where the branch starts, it may be undoing. */
const DEPTH = 60;
const SHOWN = 5;

/** A branch about to be pushed. */
export interface Push {
  /** The name it has here, or `HEAD` or a commit. */
  ref: string;
  commit: string;
}

type Git = (...args: string[]) => string;
const gitIn =
  (dir: string): Git =>
  (...args) =>
    execFileSync('git', args, {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    });
const lines = (text: string): string[] => text.split('\n').filter(Boolean);

/** What git tells the hook. Tags and deleted branches are left out. */
export const readPushes = (input: string): Push[] =>
  lines(input)
    .map((line) => line.split(' '))
    .filter(([, commit, remote]) => remote.startsWith('refs/heads/') && !/^0+$/.test(commit))
    .map(([ref, commit]) => ({ ref, commit }));

/** During a rebase, the branch is still where it was before, and HEAD is half-way. */
function rebasing(git: Git, { ref, commit }: Push): string[] {
  const open = ['rebase-merge', 'rebase-apply']
    .map((name) => git('rev-parse', '--path-format=absolute', '--git-path', name).trim())
    .find((path) => existsSync(path));
  if (open === undefined) return [];
  const name = existsSync(`${open}/head-name`) ? readFileSync(`${open}/head-name`, 'utf8').trim() : '';
  if (ref !== name && commit !== git('rev-parse', 'HEAD').trim()) return [];
  return ['a rebase is open here: finish it (git rebase --continue) or drop it (git rebase --abort)'];
}

function provisional(git: Git, { commit }: Push): string[] {
  const found = lines(git('log', '--format=%h %s', commit, `^${MAIN}`)).filter((line) =>
    /^\S+ (wip\d*\b|(fixup|squash|amend)! )/i.test(line),
  );
  return found.length === 0 ? [] : [`provisional commits, to squash or rename:\n${list(found)}`];
}

const list = (items: string[]): string =>
  [
    ...items.slice(0, SHOWN).map((item) => `    ${item}`),
    ...(items.length > SHOWN ? [`    and ${items.length - SHOWN} more`] : []),
  ].join('\n');

/** What `--raw` says of each file: its content before and after, or null when there was no file. */
function changes(raw: string): { path: string; before: string | null; after: string | null }[] {
  const id = (text: string): string | null => (/^0+$/.test(text) ? null : text);
  return lines(raw)
    .filter((line) => line.startsWith(':'))
    .map((line) => {
      const [about, path] = line.split('\t');
      const [, , before, after] = about.split(' ');
      return { path, before: id(before), after: id(after) };
    });
}

/**
 * Whether the branch leaves the last commits of main as if they had never been: of what they changed, some files are back
 * to what they were and none is as main has it. That is what is left by moving a branch over a newer main without its
 * files, as `git reset --soft` does when another agent's `fetch` has just moved it.
 */
function undoing(git: Git, { commit }: Push): string[] {
  const base = git('merge-base', MAIN, commit).trim();
  if (/\brevert/i.test(git('log', '--format=%B', commit, `^${base}`))) return [];
  const raw = ['--raw', '--no-abbrev', '--no-renames'];
  const here = new Map(changes(git('diff', ...raw, base, commit)).map(({ path, after }) => [path, after]));
  if (here.size === 0) return [];
  /** Each file main changed since the commit the loop is at. */
  const files = new Map<string, { was: string | null; is: string | null }>();
  let found: string[] = [];
  const history = git('log', '--first-parent', '-m', `-${DEPTH}`, '--format=%x00%h %s', ...raw, base);
  for (const [i, entry] of history.split('\0').slice(1).entries()) {
    for (const { path, before, after } of changes(entry))
      files.set(path, { was: before, is: files.has(path) ? files.get(path)!.is : after });
    const changed = [...files].filter(([, { was, is }]) => was !== is);
    if (changed.some(([path]) => !here.has(path))) continue;
    // Deleting what main has just added is ordinary work.
    const back = changed.filter(([path, { was, is }]) => was !== null && is !== null && here.get(path) === was);
    if (back.length > 0)
      found = [
        `it undoes the last ${i + 1} commits of ${MAIN}: these files are as they were before\n` +
          `${list(back.map(([path]) => path))}\n` +
          `  Put your commits on it with git rebase. If it is on purpose, say "revert" in the commit message`,
      ];
  }
  return found;
}

/** Why it must not be pushed from that worktree. */
export function problems(push: Push, dir = '.'): string[] {
  const git = gitIn(dir);
  const open = rebasing(git, push);
  try {
    git('rev-parse', '--verify', '--quiet', MAIN);
  } catch {
    return open;
  }
  return [...open, ...provisional(git, push), ...undoing(git, push)];
}

/** A failure of this file must not stop anybody's work. */
function check(): string[] {
  try {
    return readPushes(readFileSync(0, 'utf8')).flatMap((push) =>
      problems(push).map((problem) => `${push.ref.replace('refs/heads/', '')}: ${problem}`),
    );
  } catch (error) {
    console.error(`the push was not checked: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = check();
  for (const problem of found) console.error(problem);
  if (found.length > 0) {
    console.error('PUSH REJECTED: nothing was pushed. The reason is above.');
    process.exitCode = 1;
  }
}
