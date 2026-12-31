// The games that a file asks for, in a process that has the turn and gives it back at its end: see batches.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import { playAll, type Settings } from './run.ts';

const [asked, played] = process.argv.slice(2);
writeFileSync(played, JSON.stringify(await playAll(JSON.parse(readFileSync(asked, 'utf8')) as Settings)));
