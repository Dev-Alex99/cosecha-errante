// The last part of `pnpm build`: the test access of `pnpm ver` must not reach the players.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const HOOK = '__ce';
const dist = process.argv[2] ?? 'packages/client/dist';

const files = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((path) => /\.(js|html)$/.test(path));
if (!files.some((path) => path.endsWith('.js'))) {
  console.error(`${dist}: error: there is no build to check.`);
  process.exit(1);
}
const leaks = files.filter((path) => readFileSync(join(dist, path), 'utf8').includes(HOOK));
for (const path of leaks)
  console.error(`${join(dist, path)}: error: it contains ${HOOK}, the test access of \`pnpm ver\`. See main.ts.`);
if (leaks.length > 0) process.exit(1);
