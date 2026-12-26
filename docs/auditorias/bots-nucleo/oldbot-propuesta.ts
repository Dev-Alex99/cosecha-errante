/** El bot original (sin adaptar) jugando con las reglas propuestas. */
import { pathToFileURL } from 'node:url';
import { SRC } from './bots.ts';
import { ORIGINAL, PROPOSAL, apply } from './rules.ts';
const { playRun } = await import(pathToFileURL(SRC + '/../test/bot.ts').href);
for (const [k, r] of [['original', ORIGINAL], ['propuesta', PROPOSAL]] as any) { apply(r); for (const n of [1, 2, 3, 4]) { let w = 0; for (let i = 0; i < 100; i++) if (playRun(n, (100000 + i) * 7919 + 1).won) w++; console.log(k, n, w + ' %'); } }
