// The part of `pnpm lint` that oxlint cannot do: a bare disable comment would also switch off the rule against it,
// and a misplaced test is a file that never runs.
import { globSync, readFileSync } from 'node:fs';
import { TEST_FILES, isCode, listFiles, packageUses } from './files.mjs';

const DIRECTIVE = /(?:ox|es)lint-disable(?:-next-line|-line)?\b(.*)/g;
const RULES_AND_REASON = /^\s+[\w@/-]+(?:\s*,\s*[\w@/-]+)*\s+--\s+\p{L}.*/u;

const running = new Set(globSync(TEST_FILES));
const uses = packageUses();
const problems = [];

for (const path of listFiles().filter(isCode)) {
  if (/([._-](test|spec)\.\w+$)|(^|\/)__tests__\//.test(path) && !running.has(path))
    problems.push(`${path}: error: Vitest does not run this test. Tests live in ${TEST_FILES.join(' or ')}.`);

  const [, owner, folder] = /^packages\/([^/]+)\/([^/]+)\//.exec(path) ?? [];
  readFileSync(path, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (folder === 'test')
        for (const [, name] of line.matchAll(/(?:@ce|packages|\.\.)\/(\w+)/g))
          if (name !== owner && uses.has(name) && !uses.get(owner)?.has(name))
            problems.push(
              `${path}:${i + 1}: error: ${owner} does not use ${name}, so \`pnpm verify\` would leave this test out when ${name} changes. If it needs both, it goes in scripts/.`,
            );
      for (const [, rest] of line.matchAll(DIRECTIVE))
        if (!RULES_AND_REASON.test(rest))
          problems.push(`${path}:${i + 1}: error: name the rule and the reason: <directive> <rule> -- <reason>.`);
    });
}

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exit(1);
